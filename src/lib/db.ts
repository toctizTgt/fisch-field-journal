import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool } from "pg";
import {
  validatePassword,
  validateUsername,
  type GuestAccountData,
  type GuestAccountPublic,
} from "./account-validation";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "./password-hash";

export const INACTIVITY_TTL_DAYS = 30;
export const INACTIVITY_TTL_MS = INACTIVITY_TTL_DAYS * 24 * 60 * 60 * 1000;

export class AccountError extends Error {
  status: number;
  code: string;
  messageVi: string;
  messageEn: string;

  constructor(
    status: number,
    code: string,
    messageVi: string,
    messageEn: string
  ) {
    super(messageEn);
    this.status = status;
    this.code = code;
    this.messageVi = messageVi;
    this.messageEn = messageEn;
  }
}

interface SqliteStatement {
  run: (...params: unknown[]) => { changes?: number | bigint };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
}

interface SqliteDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close?: () => void;
}

interface AccountRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  account_data: string;
  created_at: string;
  last_active_at: string;
}

interface SessionRow {
  token_hash: string;
  account_id: string;
  expires_at: string;
  created_at: string;
}

const sqliteCache = new Map<string, SqliteDb>();
let pgPool: Pool | null = null;
let pgSchemaPromise: Promise<void> | null = null;

export function getStorageMode(): "postgres" | "sqlite" {
  return process.env.DATABASE_URL ? "postgres" : "sqlite";
}

function resolveSqlitePath(dbPathOverride?: string): string {
  return (
    dbPathOverride ||
    process.env.GUEST_DB_PATH ||
    path.join(process.cwd(), "data", "runtime", "accounts.db")
  );
}

async function getSqliteDb(dbPathOverride?: string): Promise<SqliteDb> {
  const filePath = resolveSqlitePath(dbPathOverride);
  const existing = sqliteCache.get(filePath);
  if (existing) return existing;

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const getBuiltin = (
    process as unknown as { getBuiltinModule?: (id: string) => unknown }
  ).getBuiltinModule;
  const sqliteMod = (getBuiltin?.("node:sqlite") ?? null) as {
    DatabaseSync: new (path: string) => SqliteDb;
  } | null;
  if (!sqliteMod?.DatabaseSync) {
    throw new Error("Node.js built-in node:sqlite requires Node 22.5+ / 24+");
  }
  const db = new sqliteMod.DatabaseSync(filePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS guest_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_lower TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      account_data TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_guest_accounts_last_active
      ON guest_accounts(last_active_at);
    CREATE TABLE IF NOT EXISTS guest_sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (account_id) REFERENCES guest_accounts(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_guest_sessions_expires
      ON guest_sessions(expires_at);
  `);
  sqliteCache.set(filePath, db);
  return db;
}

async function getPgPool(): Promise<Pool> {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
    });
  }
  if (!pgSchemaPromise) {
    pgSchemaPromise = (async () => {
      await pgPool!.query(`
        CREATE TABLE IF NOT EXISTS guest_accounts (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          username_lower TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          account_data TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          last_active_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_guest_accounts_last_active
          ON guest_accounts(last_active_at);
        CREATE TABLE IF NOT EXISTS guest_sessions (
          token_hash TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES guest_accounts(id) ON DELETE CASCADE,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_guest_sessions_expires
          ON guest_sessions(expires_at);
      `);
    })();
  }
  await pgSchemaPromise;
  return pgPool;
}

function parseAccountData(raw: string): GuestAccountData {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as GuestAccountData;
    }
  } catch {
    // Ignore invalid JSON
  }
  return {};
}

function computeExpiryIso(lastActiveIso: string): string {
  const baseMs = Date.parse(lastActiveIso);
  return new Date(baseMs + INACTIVITY_TTL_MS).toISOString();
}

function toPublicAccount(row: AccountRow): GuestAccountPublic {
  return {
    id: row.id,
    username: row.username,
    accountData: parseAccountData(row.account_data),
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
    expiresAt: computeExpiryIso(row.last_active_at),
  };
}

function isInactiveExpired(lastActiveIso: string, now: Date): boolean {
  const lastMs = Date.parse(lastActiveIso);
  if (Number.isNaN(lastMs)) return true;
  return now.getTime() - lastMs > INACTIVITY_TTL_MS;
}

/**
 * Automatically deletes any guest accounts inactive for more than 30 days
 * (last_active_at < now - 30d) along with stale sessions.
 */
export async function purgeInactiveAccounts(
  now = new Date(),
  dbPathOverride?: string
): Promise<number> {
  const nowIso = now.toISOString();
  const cutoffIso = new Date(now.getTime() - INACTIVITY_TTL_MS).toISOString();

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    await pool.query("DELETE FROM guest_sessions WHERE expires_at < $1", [nowIso]);
    const res = await pool.query(
      "DELETE FROM guest_accounts WHERE last_active_at < $1",
      [cutoffIso]
    );
    return res.rowCount ?? 0;
  }

  const db = await getSqliteDb(dbPathOverride);
  db.prepare("DELETE FROM guest_sessions WHERE expires_at < ?").run(nowIso);
  const res = db
    .prepare("DELETE FROM guest_accounts WHERE last_active_at < ?")
    .run(cutoffIso);
  return Number(res.changes ?? 0);
}

export async function registerGuestAccount(
  rawUsername: string,
  rawPassword: string,
  initialData: GuestAccountData = {},
  now = new Date(),
  dbPathOverride?: string
): Promise<{
  account: GuestAccountPublic;
  sessionToken: string;
  expiresAt: string;
}> {
  const username = rawUsername.trim();
  const uCheck = validateUsername(username);
  if (!uCheck.valid) {
    throw new AccountError(
      400,
      uCheck.errorCode ?? "USERNAME_INVALID",
      uCheck.errorVi!,
      uCheck.errorEn!
    );
  }
  const pCheck = validatePassword(rawPassword);
  if (!pCheck.valid) {
    throw new AccountError(
      400,
      pCheck.errorCode ?? "PASSWORD_INVALID",
      pCheck.errorVi!,
      pCheck.errorEn!
    );
  }

  await purgeInactiveAccounts(now, dbPathOverride);

  const usernameLower = username.toLowerCase();
  const id = crypto.randomUUID();
  const pwHash = hashPassword(rawPassword);
  const dataStr = JSON.stringify(initialData ?? {});
  const nowIso = now.toISOString();
  const expiresIso = computeExpiryIso(nowIso);
  const sessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(sessionToken);

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    const existing = await pool.query(
      "SELECT id FROM guest_accounts WHERE username_lower = $1",
      [usernameLower]
    );
    if (existing.rows.length > 0) {
      throw new AccountError(
        409,
        "USERNAME_TAKEN",
        `Tên tài khoản "${username}" đã tồn tại. Vui lòng chọn tên khác.`,
        `Username "${username}" is already taken. Please choose another.`
      );
    }
    try {
      await pool.query(
        `INSERT INTO guest_accounts (id, username, username_lower, password_hash, account_data, created_at, last_active_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, username, usernameLower, pwHash, dataStr, nowIso, nowIso]
      );
      await pool.query(
        `INSERT INTO guest_sessions (token_hash, account_id, expires_at, created_at)
         VALUES ($1, $2, $3, $4)`,
        [tokenHash, id, expiresIso, nowIso]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/unique|duplicate/i.test(msg)) {
        throw new AccountError(
          409,
          "USERNAME_TAKEN",
          `Tên tài khoản "${username}" đã tồn tại.`,
          `Username "${username}" is already taken.`
        );
      }
      throw err;
    }
  } else {
    const db = await getSqliteDb(dbPathOverride);
    const existing = db
      .prepare("SELECT id FROM guest_accounts WHERE username_lower = ?")
      .get(usernameLower);
    if (existing) {
      throw new AccountError(
        409,
        "USERNAME_TAKEN",
        `Tên tài khoản "${username}" đã tồn tại. Vui lòng chọn tên khác.`,
        `Username "${username}" is already taken. Please choose another.`
      );
    }
    try {
      db.prepare(
        `INSERT INTO guest_accounts (id, username, username_lower, password_hash, account_data, created_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, username, usernameLower, pwHash, dataStr, nowIso, nowIso);
      db.prepare(
        `INSERT INTO guest_sessions (token_hash, account_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(tokenHash, id, expiresIso, nowIso);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/UNIQUE/i.test(msg)) {
        throw new AccountError(
          409,
          "USERNAME_TAKEN",
          `Tên tài khoản "${username}" đã tồn tại.`,
          `Username "${username}" is already taken.`
        );
      }
      throw err;
    }
  }

  return {
    account: {
      id,
      username,
      accountData: initialData ?? {},
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: expiresIso,
    },
    sessionToken,
    expiresAt: expiresIso,
  };
}

export async function loginGuestAccount(
  rawUsername: string,
  rawPassword: string,
  now = new Date(),
  dbPathOverride?: string
): Promise<{
  account: GuestAccountPublic;
  sessionToken: string;
  expiresAt: string;
}> {
  const username = rawUsername.trim();
  if (!username || !rawPassword) {
    throw new AccountError(
      400,
      "MISSING_CREDENTIALS",
      "Vui lòng nhập đầy đủ tên tài khoản và mật khẩu.",
      "Username and password are required."
    );
  }

  await purgeInactiveAccounts(now, dbPathOverride);

  const usernameLower = username.toLowerCase();
  const nowIso = now.toISOString();
  const expiresIso = computeExpiryIso(nowIso);
  const sessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(sessionToken);

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    const res = await pool.query<AccountRow>(
      "SELECT * FROM guest_accounts WHERE username_lower = $1",
      [usernameLower]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AccountError(
        401,
        "INVALID_CREDENTIALS",
        "Sai tên tài khoản hoặc mật khẩu (hoặc tài khoản đã bị xóa do quá 30 ngày không hoạt động).",
        "Invalid username or password (or account expired after 30 days of inactivity)."
      );
    }
    if (isInactiveExpired(row.last_active_at, now)) {
      await pool.query("DELETE FROM guest_accounts WHERE id = $1", [row.id]);
      throw new AccountError(
        401,
        "ACCOUNT_EXPIRED",
        "Tài khoản đã quá 30 ngày không hoạt động và đã bị xóa khỏi database.",
        "Account exceeded 30 days of inactivity and has been deleted."
      );
    }
    if (!verifyPassword(rawPassword, row.password_hash)) {
      throw new AccountError(
        401,
        "INVALID_CREDENTIALS",
        "Sai tên tài khoản hoặc mật khẩu.",
        "Invalid username or password."
      );
    }
    await pool.query(
      "UPDATE guest_accounts SET last_active_at = $1 WHERE id = $2",
      [nowIso, row.id]
    );
    await pool.query(
      `INSERT INTO guest_sessions (token_hash, account_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4)`,
      [tokenHash, row.id, expiresIso, nowIso]
    );
    return {
      account: toPublicAccount({ ...row, last_active_at: nowIso }),
      sessionToken,
      expiresAt: expiresIso,
    };
  }

  const db = await getSqliteDb(dbPathOverride);
  const row = db
    .prepare("SELECT * FROM guest_accounts WHERE username_lower = ?")
    .get(usernameLower) as AccountRow | undefined;
  if (!row) {
    throw new AccountError(
      401,
      "INVALID_CREDENTIALS",
      "Sai tên tài khoản hoặc mật khẩu (hoặc tài khoản đã bị xóa do quá 30 ngày không hoạt động).",
      "Invalid username or password (or account expired after 30 days of inactivity)."
    );
  }
  if (isInactiveExpired(row.last_active_at, now)) {
    db.prepare("DELETE FROM guest_accounts WHERE id = ?").run(row.id);
    throw new AccountError(
      401,
      "ACCOUNT_EXPIRED",
      "Tài khoản đã quá 30 ngày không hoạt động và đã bị xóa khỏi database.",
      "Account exceeded 30 days of inactivity and has been deleted."
    );
  }
  if (!verifyPassword(rawPassword, row.password_hash)) {
    throw new AccountError(
      401,
      "INVALID_CREDENTIALS",
      "Sai tên tài khoản hoặc mật khẩu.",
      "Invalid username or password."
    );
  }
  db.prepare("UPDATE guest_accounts SET last_active_at = ? WHERE id = ?").run(
    nowIso,
    row.id
  );
  db.prepare(
    `INSERT INTO guest_sessions (token_hash, account_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, row.id, expiresIso, nowIso);

  return {
    account: toPublicAccount({ ...row, last_active_at: nowIso }),
    sessionToken,
    expiresAt: expiresIso,
  };
}

export async function getSessionAccount(
  sessionToken: string | undefined,
  now = new Date(),
  dbPathOverride?: string
): Promise<GuestAccountPublic | null> {
  if (!sessionToken) return null;
  await purgeInactiveAccounts(now, dbPathOverride);

  const tokenHash = hashSessionToken(sessionToken);
  const nowIso = now.toISOString();
  const expiresIso = computeExpiryIso(nowIso);

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    const res = await pool.query<AccountRow & { session_expires_at: string }>(
      `SELECT a.*, s.expires_at AS session_expires_at
       FROM guest_sessions s
       JOIN guest_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row || isInactiveExpired(row.last_active_at, now)) {
      if (row) {
        await pool.query("DELETE FROM guest_accounts WHERE id = $1", [row.id]);
      }
      return null;
    }
    await pool.query(
      "UPDATE guest_accounts SET last_active_at = $1 WHERE id = $2",
      [nowIso, row.id]
    );
    await pool.query(
      "UPDATE guest_sessions SET expires_at = $1 WHERE token_hash = $2",
      [expiresIso, tokenHash]
    );
    return toPublicAccount({ ...row, last_active_at: nowIso });
  }

  const db = await getSqliteDb(dbPathOverride);
  const sess = db
    .prepare("SELECT * FROM guest_sessions WHERE token_hash = ?")
    .get(tokenHash) as SessionRow | undefined;
  if (!sess) return null;

  const row = db
    .prepare("SELECT * FROM guest_accounts WHERE id = ?")
    .get(sess.account_id) as AccountRow | undefined;
  if (!row || isInactiveExpired(row.last_active_at, now)) {
    if (row) {
      db.prepare("DELETE FROM guest_accounts WHERE id = ?").run(row.id);
    }
    return null;
  }

  db.prepare("UPDATE guest_accounts SET last_active_at = ? WHERE id = ?").run(
    nowIso,
    row.id
  );
  db.prepare("UPDATE guest_sessions SET expires_at = ? WHERE token_hash = ?").run(
    expiresIso,
    tokenHash
  );

  return toPublicAccount({ ...row, last_active_at: nowIso });
}

export async function updateAccountData(
  sessionToken: string | undefined,
  accountData: GuestAccountData,
  now = new Date(),
  dbPathOverride?: string
): Promise<GuestAccountPublic> {
  const current = await getSessionAccount(sessionToken, now, dbPathOverride);
  if (!current) {
    throw new AccountError(
      401,
      "UNAUTHORIZED",
      "Phiên đăng nhập đã hết hạn hoặc không hợp lệ.",
      "Session expired or invalid."
    );
  }

  const merged: GuestAccountData = {
    ...current.accountData,
    ...accountData,
  };
  const dataStr = JSON.stringify(merged);
  const nowIso = now.toISOString();

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    await pool.query(
      "UPDATE guest_accounts SET account_data = $1, last_active_at = $2 WHERE id = $3",
      [dataStr, nowIso, current.id]
    );
  } else {
    const db = await getSqliteDb(dbPathOverride);
    db.prepare(
      "UPDATE guest_accounts SET account_data = ?, last_active_at = ? WHERE id = ?"
    ).run(dataStr, nowIso, current.id);
  }

  return {
    ...current,
    accountData: merged,
    lastActiveAt: nowIso,
    expiresAt: computeExpiryIso(nowIso),
  };
}

export async function logoutSession(
  sessionToken: string | undefined,
  dbPathOverride?: string
): Promise<void> {
  if (!sessionToken) return;
  const tokenHash = hashSessionToken(sessionToken);

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    await pool.query("DELETE FROM guest_sessions WHERE token_hash = $1", [
      tokenHash,
    ]);
    return;
  }

  const db = await getSqliteDb(dbPathOverride);
  db.prepare("DELETE FROM guest_sessions WHERE token_hash = ?").run(tokenHash);
}

export async function deleteGuestAccount(
  sessionToken: string | undefined,
  dbPathOverride?: string
): Promise<boolean> {
  const current = await getSessionAccount(
    sessionToken,
    new Date(),
    dbPathOverride
  );
  if (!current) return false;

  if (getStorageMode() === "postgres" && !dbPathOverride) {
    const pool = await getPgPool();
    await pool.query("DELETE FROM guest_accounts WHERE id = $1", [current.id]);
    return true;
  }

  const db = await getSqliteDb(dbPathOverride);
  db.prepare("DELETE FROM guest_accounts WHERE id = ?").run(current.id);
  return true;
}

export function closeSqliteDbForTesting(dbPathOverride?: string): void {
  const filePath = resolveSqlitePath(dbPathOverride);
  const db = sqliteCache.get(filePath);
  if (db) {
    db.close?.();
    sqliteCache.delete(filePath);
  }
}
