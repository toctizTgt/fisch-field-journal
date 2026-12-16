"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { GuestAccountData, GuestAccountPublic } from "@/lib/account-validation";
import {
  deleteLocalAccount,
  getLocalSessionAccount,
  loginLocalAccount,
  logoutLocalAccount,
  registerLocalAccount,
  syncLocalAccountData,
} from "@/lib/local-account-store";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export type BackendStatus = "checking" | "ready" | "static_only";

interface AuthResult {
  ok: boolean;
  errorVi?: string;
  errorEn?: string;
}

interface AccountContextValue {
  account: GuestAccountPublic | null;
  loading: boolean;
  backendStatus: BackendStatus;
  storageMode: "sqlite" | "postgres" | null;
  register: (username: string, password: string) => Promise<AuthResult>;
  login: (username: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  syncNow: (overrideData?: GuestAccountData) => Promise<AuthResult>;
  deleteAccount: () => Promise<AuthResult>;
}

const AccountContext = createContext<AccountContextValue>({
  account: null,
  loading: false,
  backendStatus: "checking",
  storageMode: null,
  register: async () => ({ ok: false }),
  login: async () => ({ ok: false }),
  logout: async () => {},
  syncNow: async () => ({ ok: false }),
  deleteAccount: async () => ({ ok: false }),
});

function readLocalJournalData(): GuestAccountData {
  if (typeof window === "undefined") return {};
  const data: GuestAccountData = {};
  try {
    const builds = window.localStorage.getItem("ffj_saved_builds_v2142");
    if (builds) data.savedBuilds = JSON.parse(builds);
    const quests = window.localStorage.getItem("ffj_santa_quests_v2142");
    if (quests) data.completedQuests = JSON.parse(quests);
    const owned = window.localStorage.getItem("ffj_owned_wish_rods_v2142");
    if (owned) data.ownedWishRods = JSON.parse(owned);
    const prof = window.localStorage.getItem("ffj_player_profile_v2142");
    if (prof) {
      const parsed = JSON.parse(prof);
      if (parsed?.profile) data.playerProfile = parsed.profile;
    }
    const lang = window.localStorage.getItem("ffj_lang_v1");
    if (lang === "vi" || lang === "en") data.lang = lang;
  } catch {
    // Ignore storage read errors
  }
  return data;
}

function applyAccountDataToLocal(data: GuestAccountData): void {
  if (typeof window === "undefined" || !data) return;
  try {
    if (Array.isArray(data.savedBuilds)) {
      window.localStorage.setItem(
        "ffj_saved_builds_v2142",
        JSON.stringify(data.savedBuilds)
      );
    }
    if (Array.isArray(data.completedQuests)) {
      window.localStorage.setItem(
        "ffj_santa_quests_v2142",
        JSON.stringify(data.completedQuests)
      );
    }
    if (Array.isArray(data.ownedWishRods)) {
      window.localStorage.setItem(
        "ffj_owned_wish_rods_v2142",
        JSON.stringify(data.ownedWishRods)
      );
    }
    if (data.playerProfile) {
      window.localStorage.setItem(
        "ffj_player_profile_v2142",
        JSON.stringify({ profile: data.playerProfile, enabled: true })
      );
    }
  } catch {
    // Ignore storage write errors
  }
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<GuestAccountPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [storageMode, setStorageMode] = useState<"sqlite" | "postgres" | null>(
    null
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          credentials: "include",
        });
        const contentType = res.headers.get("content-type") ?? "";
        if (!res.ok || !contentType.includes("application/json")) {
          if (active) setBackendStatus("static_only");
          return;
        }
        const json = (await res.json()) as {
          authenticated?: boolean;
          account?: GuestAccountPublic | null;
          storageMode?: "sqlite" | "postgres";
        };
        if (!active) return;
        setBackendStatus("ready");
        setStorageMode(json.storageMode ?? null);
        if (json.authenticated && json.account) {
          setAccount(json.account);
        }
      } catch {
        if (active) {
          setBackendStatus("static_only");
          const localAcc = getLocalSessionAccount();
          if (localAcc) setAccount(localAcc);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const register = useCallback(
    async (username: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username,
            password,
            initialData: readLocalJournalData(),
          }),
        });
        const ct = res.headers.get("content-type") ?? "";
        if (!ct.includes("application/json")) {
          setBackendStatus("static_only");
          const localRes = await registerLocalAccount(username, password, readLocalJournalData());
          if (!localRes.ok) return localRes;
          setAccount(localRes.account);
          return { ok: true };
        }
        const json = (await res.json()) as {
          account?: GuestAccountPublic;
          storageMode?: "sqlite" | "postgres";
          errorVi?: string;
          errorEn?: string;
          error?: string;
        };
        if (!res.ok || !json.account) {
          return {
            ok: false,
            errorVi: json.errorVi ?? json.error ?? "Không thể tạo tài khoản.",
            errorEn: json.errorEn ?? json.error ?? "Registration failed.",
          };
        }
        setAccount(json.account);
        setBackendStatus("ready");
        if (json.storageMode) setStorageMode(json.storageMode);
        return { ok: true };
      } catch {
        setBackendStatus("static_only");
        const localRes = await registerLocalAccount(username, password, readLocalJournalData());
        if (!localRes.ok) return localRes;
        setAccount(localRes.account);
        return { ok: true };
      }
    },
    []
  );

  const login = useCallback(
    async (username: string, password: string): Promise<AuthResult> => {
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const ct = res.headers.get("content-type") ?? "";
        if (!ct.includes("application/json")) {
          setBackendStatus("static_only");
          const localRes = await loginLocalAccount(username, password);
          if (!localRes.ok) return localRes;
          setAccount(localRes.account);
          applyAccountDataToLocal(localRes.account.accountData);
          return { ok: true };
        }
        const json = (await res.json()) as {
          account?: GuestAccountPublic;
          storageMode?: "sqlite" | "postgres";
          errorVi?: string;
          errorEn?: string;
          error?: string;
        };
        if (!res.ok || !json.account) {
          return {
            ok: false,
            errorVi: json.errorVi ?? json.error ?? "Đăng nhập thất bại.",
            errorEn: json.errorEn ?? json.error ?? "Login failed.",
          };
        }
        setAccount(json.account);
        setBackendStatus("ready");
        if (json.storageMode) setStorageMode(json.storageMode);
        applyAccountDataToLocal(json.account.accountData);
        return { ok: true };
      } catch {
        setBackendStatus("static_only");
        const localRes = await loginLocalAccount(username, password);
        if (!localRes.ok) return localRes;
        setAccount(localRes.account);
        applyAccountDataToLocal(localRes.account.accountData);
        return { ok: true };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors
    }
    logoutLocalAccount();
    setAccount(null);
  }, []);

  const syncNow = useCallback(
    async (overrideData?: GuestAccountData): Promise<AuthResult> => {
      if (!account) {
        return {
          ok: false,
          errorVi: "Bạn chưa đăng nhập.",
          errorEn: "Not signed in.",
        };
      }
      try {
        const payload = overrideData ?? readLocalJournalData();
        if (backendStatus === "static_only") {
          const localRes = syncLocalAccountData(payload);
          if (!localRes.ok) return localRes;
          setAccount(localRes.account);
          return { ok: true };
        }
        const res = await fetch(`${API_BASE}/api/account/data`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountData: payload }),
        });
        const json = (await res.json()) as {
          account?: GuestAccountPublic;
          errorVi?: string;
          errorEn?: string;
        };
        if (!res.ok || !json.account) {
          return {
            ok: false,
            errorVi: json.errorVi ?? "Đồng bộ thất bại.",
            errorEn: json.errorEn ?? "Sync failed.",
          };
        }
        setAccount(json.account);
        return { ok: true };
      } catch {
        const localRes = syncLocalAccountData(overrideData ?? readLocalJournalData());
        if (!localRes.ok) return localRes;
        setAccount(localRes.account);
        return { ok: true };
      }
    },
    [account, backendStatus]
  );

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (backendStatus === "static_only") {
      deleteLocalAccount();
      setAccount(null);
      return { ok: true };
    }
    try {
      const res = await fetch(`${API_BASE}/api/account`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        return {
          ok: false,
          errorVi: "Không thể xóa tài khoản.",
          errorEn: "Failed to delete account.",
        };
      }
      setAccount(null);
      return { ok: true };
    } catch {
      deleteLocalAccount();
      setAccount(null);
      return { ok: true };
    }
  }, [backendStatus]);

  // Debounced background sync when builds/quests/profile change while logged in
  useEffect(() => {
    if (!account) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onLocalChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void syncNow();
      }, 600);
    };
    window.addEventListener("ffj-local-change", onLocalChange);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("ffj-local-change", onLocalChange);
    };
  }, [account, syncNow]);

  return (
    <AccountContext.Provider
      value={{
        account,
        loading,
        backendStatus,
        storageMode,
        register,
        login,
        logout,
        syncNow,
        deleteAccount,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  return useContext(AccountContext);
}
