import {
  validatePassword,
  validateUsername,
  type GuestAccountData,
  type GuestAccountPublic,
} from "@/lib/account-validation";

const ACCOUNTS_KEY = "ffj_local_accounts_v1";
const SESSION_KEY = "ffj_local_session_v1";
const INACTIVE_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

interface StoredLocalAccount {
  id: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  accountData: GuestAccountData;
  createdAt: string;
  lastActiveAt: string;
}

export type LocalAuthOutcome =
  | { ok: true; account: GuestAccountPublic }
  | { ok: false; errorVi: string; errorEn: string };

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readAccounts(): StoredLocalAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - INACTIVE_EXPIRY_MS;
    const active = parsed.filter(
      (a: StoredLocalAccount) =>
        a &&
        typeof a.username === "string" &&
        new Date(a.lastActiveAt).getTime() >= cutoff
    );
    if (active.length !== parsed.length) {
      window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredLocalAccount[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function toPublic(a: StoredLocalAccount): GuestAccountPublic {
  return {
    id: a.id,
    username: a.username,
    createdAt: a.createdAt,
    lastActiveAt: a.lastActiveAt,
    expiresAt: new Date(
      new Date(a.lastActiveAt).getTime() + INACTIVE_EXPIRY_MS
    ).toISOString(),
    accountData: a.accountData ?? {},
  };
}

export function getLocalSessionAccount(): GuestAccountPublic | null {
  if (typeof window === "undefined") return null;
  const sessionUser = window.localStorage.getItem(SESSION_KEY);
  if (!sessionUser) return null;
  const accounts = readAccounts();
  const found = accounts.find((a) => a.usernameLower === sessionUser);
  if (!found) {
    window.localStorage.removeItem(SESSION_KEY);
    return null;
  }
  return toPublic(found);
}

export async function registerLocalAccount(
  username: string,
  password: string,
  initialData: GuestAccountData = {}
): Promise<LocalAuthOutcome> {
  const uCheck = validateUsername(username);
  if (!uCheck.valid) {
    return {
      ok: false,
      errorVi: uCheck.errorVi ?? "Tên tài khoản không hợp lệ.",
      errorEn: uCheck.errorEn ?? "Invalid username.",
    };
  }
  const pCheck = validatePassword(password);
  if (!pCheck.valid) {
    return {
      ok: false,
      errorVi: pCheck.errorVi ?? "Mật khẩu không hợp lệ.",
      errorEn: pCheck.errorEn ?? "Invalid password.",
    };
  }

  const trimmed = username.trim();
  const lower = trimmed.toLowerCase();
  const accounts = readAccounts();

  if (accounts.some((a) => a.usernameLower === lower)) {
    return {
      ok: false,
      errorVi: "Tên tài khoản đã tồn tại. Vui lòng chọn tên khác.",
      errorEn: "Username already exists. Please choose another name.",
    };
  }

  const now = new Date().toISOString();
  const nextId = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const passwordHash = await hashPassword(password, lower);

  const created: StoredLocalAccount = {
    id: nextId,
    username: trimmed,
    usernameLower: lower,
    passwordHash,
    accountData: initialData,
    createdAt: now,
    lastActiveAt: now,
  };

  writeAccounts([...accounts, created]);
  window.localStorage.setItem(SESSION_KEY, lower);
  return { ok: true, account: toPublic(created) };
}

export async function loginLocalAccount(
  username: string,
  password: string
): Promise<LocalAuthOutcome> {
  const lower = username.trim().toLowerCase();
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.usernameLower === lower);
  if (idx === -1) {
    return {
      ok: false,
      errorVi: "Sai tên tài khoản hoặc mật khẩu.",
      errorEn: "Invalid username or password.",
    };
  }

  const passwordHash = await hashPassword(password, lower);
  if (accounts[idx].passwordHash !== passwordHash) {
    return {
      ok: false,
      errorVi: "Sai tên tài khoản hoặc mật khẩu.",
      errorEn: "Invalid username or password.",
    };
  }

  accounts[idx] = {
    ...accounts[idx],
    lastActiveAt: new Date().toISOString(),
  };
  writeAccounts(accounts);
  window.localStorage.setItem(SESSION_KEY, lower);
  return { ok: true, account: toPublic(accounts[idx]) };
}

export function logoutLocalAccount(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

export function syncLocalAccountData(
  accountData: GuestAccountData
): LocalAuthOutcome {
  if (typeof window === "undefined") {
    return {
      ok: false,
      errorVi: "Không thể lưu trên môi trường này.",
      errorEn: "Cannot save in this environment.",
    };
  }
  const sessionUser = window.localStorage.getItem(SESSION_KEY);
  if (!sessionUser) {
    return {
      ok: false,
      errorVi: "Bạn chưa đăng nhập.",
      errorEn: "Not signed in.",
    };
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.usernameLower === sessionUser);
  if (idx === -1) {
    return {
      ok: false,
      errorVi: "Tài khoản không tồn tại.",
      errorEn: "Account not found.",
    };
  }
  accounts[idx] = {
    ...accounts[idx],
    accountData,
    lastActiveAt: new Date().toISOString(),
  };
  writeAccounts(accounts);
  return { ok: true, account: toPublic(accounts[idx]) };
}

export function deleteLocalAccount(): boolean {
  if (typeof window === "undefined") return false;
  const sessionUser = window.localStorage.getItem(SESSION_KEY);
  if (!sessionUser) return false;
  const accounts = readAccounts().filter((a) => a.usernameLower !== sessionUser);
  writeAccounts(accounts);
  window.localStorage.removeItem(SESSION_KEY);
  return true;
}
