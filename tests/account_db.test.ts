import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  inspectPassword,
  validatePassword,
  validateUsername,
} from "../src/lib/account-validation";
import {
  AccountError,
  closeSqliteDbForTesting,
  deleteGuestAccount,
  getSessionAccount,
  INACTIVITY_TTL_MS,
  loginGuestAccount,
  purgeInactiveAccounts,
  registerGuestAccount,
  updateAccountData,
} from "../src/lib/db";

const createdTempDirs: string[] = [];

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ffj-guest-db-"));
  createdTempDirs.push(dir);
  return path.join(dir, "accounts.db");
}

afterEach(() => {
  while (createdTempDirs.length > 0) {
    const dir = createdTempDirs.pop()!;
    const dbPath = path.join(dir, "accounts.db");
    closeSqliteDbForTesting(dbPath);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Guest Account Validation, Database Persistence & 30-Day Purge", () => {
  it("enforces ASCII-only >=8 char passwords and blocks weird Unicode, accents, and spaces", () => {
    expect(validateUsername("angler_99").valid).toBe(true);
    expect(validateUsername("a").valid).toBe(false);
    expect(validateUsername("người_câu").valid).toBe(false);
    expect(validateUsername("has space").valid).toBe(false);

    // Valid passwords (>=8 ASCII letters, digits, standard special symbols)
    expect(validatePassword("Fisch123").valid).toBe(true);
    expect(validatePassword("Abc123!@#").valid).toBe(true);
    expect(validatePassword("!@#$%^&*").valid).toBe(true);

    // Too short (<8)
    expect(validatePassword("Abc12!@").valid).toBe(false);
    expect(validatePassword("Abc12!@").errorCode).toBe("PASSWORD_TOO_SHORT");

    // Whitespace blocked
    expect(validatePassword("Fisch 1234").valid).toBe(false);
    expect(validatePassword("Fisch 1234").errorCode).toBe("PASSWORD_WHITESPACE");

    // Unicode / diacritics / emoji / fullwidth / zero-width blocked
    expect(validatePassword("MậtKhẩu123").valid).toBe(false);
    expect(validatePassword("MậtKhẩu123").errorCode).toBe(
      "PASSWORD_UNICODE_NOT_ALLOWED"
    );
    expect(validatePassword("Pass1234🔥").valid).toBe(false);
    expect(validatePassword("ｐａｓｓｗｏｒｄ").valid).toBe(false);
    expect(validatePassword("Abcdefg\u200B1").valid).toBe(false);

    const check = inspectPassword("Fisch#2026");
    expect(check.minLength).toBe(true);
    expect(check.asciiOnly).toBe(true);
    expect(check.noSpaces).toBe(true);
    expect(check.valid).toBe(true);
  });

  it("stores guest accounts in SQLite, blocks duplicate usernames, and persists synced data", async () => {
    const dbPath = makeTempDbPath();
    const now = new Date("2026-12-16T00:00:00Z");

    const reg = await registerGuestAccount(
      "FisherPro",
      "Fisch!2026",
      { completedQuests: [1, 2, 16], lang: "vi" },
      now,
      dbPath
    );
    expect(reg.account.username).toBe("FisherPro");
    expect(reg.account.accountData.completedQuests).toEqual([1, 2, 16]);

    // Case-insensitive duplicate prevention
    await expect(
      registerGuestAccount("fisherpro", "OtherPass99!", {}, now, dbPath)
    ).rejects.toMatchObject({
      status: 409,
      code: "USERNAME_TAKEN",
    } satisfies Partial<AccountError>);

    // Wrong password rejected
    await expect(
      loginGuestAccount("FisherPro", "WrongPass99!", now, dbPath)
    ).rejects.toMatchObject({
      status: 401,
      code: "INVALID_CREDENTIALS",
    } satisfies Partial<AccountError>);

    // Valid login + sync data update
    const logged = await loginGuestAccount(
      "FisherPro",
      "Fisch!2026",
      new Date("2026-12-17T00:00:00Z"),
      dbPath
    );
    const updated = await updateAccountData(
      logged.sessionToken,
      { completedQuests: [1, 2, 15, 16, 17], playerProfile: { level: 750 } },
      new Date("2026-12-17T01:00:00Z"),
      dbPath
    );
    expect(updated.accountData.completedQuests).toEqual([1, 2, 15, 16, 17]);
    expect(updated.accountData.playerProfile?.level).toBe(750);

    // Re-read via session token
    const sessionAcct = await getSessionAccount(
      logged.sessionToken,
      new Date("2026-12-17T02:00:00Z"),
      dbPath
    );
    expect(sessionAcct?.username).toBe("FisherPro");
    expect(sessionAcct?.accountData.playerProfile?.level).toBe(750);

    // Explicit delete removes account completely
    const deleted = await deleteGuestAccount(logged.sessionToken, dbPath);
    expect(deleted).toBe(true);
    expect(await getSessionAccount(logged.sessionToken, now, dbPath)).toBeNull();
  });

  it("automatically deletes accounts inactive for >30 days while keeping active accounts", async () => {
    const dbPath = makeTempDbPath();
    const day0 = new Date("2026-12-01T00:00:00Z");

    const stale = await registerGuestAccount(
      "StaleGuest",
      "StalePass#1",
      {},
      day0,
      dbPath
    );
    const active = await registerGuestAccount(
      "ActiveGuest",
      "ActivePass#1",
      {},
      day0,
      dbPath
    );

    // On day 20, ActiveGuest refreshes activity
    const day20 = new Date(day0.getTime() + 20 * 24 * 60 * 60 * 1000);
    const activeCheck = await getSessionAccount(active.sessionToken, day20, dbPath);
    expect(activeCheck?.username).toBe("ActiveGuest");

    // Advance to day 30 + 1 second from day 0 (StaleGuest inactive >30d, ActiveGuest only 10d)
    const day30Plus1s = new Date(day0.getTime() + INACTIVITY_TTL_MS + 1000);
    const purgedCount = await purgeInactiveAccounts(day30Plus1s, dbPath);
    expect(purgedCount).toBe(1);

    // StaleGuest session is gone and login fails cleanly
    expect(
      await getSessionAccount(stale.sessionToken, day30Plus1s, dbPath)
    ).toBeNull();
    await expect(
      loginGuestAccount("StaleGuest", "StalePass#1", day30Plus1s, dbPath)
    ).rejects.toMatchObject({ status: 401 });

    // StaleGuest username can even be freshly registered again once purged!
    const reReg = await registerGuestAccount(
      "StaleGuest",
      "FreshPass#2",
      {},
      day30Plus1s,
      dbPath
    );
    expect(reReg.account.username).toBe("StaleGuest");

    // ActiveGuest stays completely intact!
    expect(
      await getSessionAccount(active.sessionToken, day30Plus1s, dbPath)
    ).not.toBeNull();
  });
});
