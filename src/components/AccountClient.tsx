"use client";

import React, { useMemo, useState } from "react";
import { useAccount } from "@/hooks/useAccount";
import { useLanguage } from "@/hooks/useLanguage";
import {
  inspectPassword,
  validatePassword,
  validateUsername,
} from "@/lib/account-validation";

export function AccountClient() {
  const {
    account,
    loading,
    backendStatus,
    storageMode,
    register,
    login,
    logout,
    syncNow,
    deleteAccount,
  } = useAccount();
  const { lang, t } = useLanguage();

  const [tab, setTab] = useState<"register" | "login">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pwChecks = useMemo(() => inspectPassword(password), [password]);
  const userCheck = useMemo(() => validateUsername(username), [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (tab === "register") {
      if (!userCheck.valid) {
        setFeedback({
          type: "error",
          text: lang === "vi" ? userCheck.errorVi! : userCheck.errorEn!,
        });
        return;
      }
      const pRes = validatePassword(password);
      if (!pRes.valid) {
        setFeedback({
          type: "error",
          text: lang === "vi" ? pRes.errorVi! : pRes.errorEn!,
        });
        return;
      }
      if (password !== confirmPw) {
        setFeedback({
          type: "error",
          text: t("Mật khẩu nhập lại không khớp.", "Passwords do not match."),
        });
        return;
      }
    }

    setSubmitting(true);
    const res =
      tab === "register"
        ? await register(username.trim(), password)
        : await login(username.trim(), password);
    setSubmitting(false);

    if (!res.ok) {
      setFeedback({
        type: "error",
        text:
          lang === "vi"
            ? res.errorVi ?? "Thao tác thất bại."
            : res.errorEn ?? "Action failed.",
      });
      return;
    }

    setPassword("");
    setConfirmPw("");
    setFeedback({
      type: "success",
      text:
        tab === "register"
          ? t(
              "Tạo tài khoản Guest thành công! Dữ liệu hiện tại đã được lưu vào Database.",
              "Guest account created! Your journal data has been saved to the database."
            )
          : t(
              "Đăng nhập thành công! Dữ liệu từ Database đã được đồng bộ.",
              "Signed in! Account data synced from the database."
            ),
    });
  };

  const handleSync = async () => {
    setSubmitting(true);
    const res = await syncNow();
    setSubmitting(false);
    setFeedback(
      res.ok
        ? {
            type: "success",
            text: t(
              "✓ Đã đồng bộ Build, Quest Santa & Hồ sơ lên Database (gia hạn 30 ngày).",
              "✓ Synced Builds, Santa Quests & Profile to DB (30-day activity timer reset)."
            ),
          }
        : {
            type: "error",
            text:
              lang === "vi"
                ? res.errorVi ?? "Đồng bộ thất bại."
                : res.errorEn ?? "Sync failed.",
          }
    );
  };

  const handleDelete = async () => {
    setSubmitting(true);
    const res = await deleteAccount();
    setSubmitting(false);
    setConfirmDelete(false);
    if (!res.ok) {
      setFeedback({
        type: "error",
        text:
          lang === "vi"
            ? res.errorVi ?? "Xóa thất bại."
            : res.errorEn ?? "Delete failed.",
      });
    } else {
      setFeedback({
        type: "success",
        text: t(
          "Đã xóa hoàn toàn tài khoản khỏi Database.",
          "Account permanently deleted from database."
        ),
      });
    }
  };

  const daysRemaining = useMemo(() => {
    if (!account) return 30;
    const ms = Date.parse(account.expiresAt) - Date.now();
    return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
  }, [account]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
          {t("Tài khoản Guest · Lưu Database", "Guest Account · Database Sync")}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
          {t("Tạo Tài Khoản & Lưu Dữ Liệu", "Guest Account & Cloud Save")}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate">
          {t(
            "Chỉ cần Tên tài khoản + Mật khẩu (không cần email). Tài khoản tự động bị xóa khỏi Database nếu không hoạt động quá 30 ngày.",
            "Only Username + Password needed (no email required). Accounts inactive for more than 30 days are automatically purged from the database."
          )}
        </p>
      </header>

      {/* Static Host Notice if deployed on GitHub Pages without external backend URL */}
      {backendStatus === "static_only" && (
        <div
          role="status"
          className="rounded-2xl border border-brass/50 bg-brass/10 p-4 text-xs leading-relaxed text-ocean-ink"
        >
          <p className="font-bold">
            {t(
              "⚠ Đang ở chế độ Web Tĩnh (GitHub Pages chưa gắn Server API)",
              "⚠ Static Hosting Mode (No Database API Server Attached)"
            )}
          </p>
          <p className="mt-1 text-slate">
            {t(
              "GitHub Pages chỉ host file HTML/JS tĩnh nên không tự chạy Database. Để dùng đầy đủ Database (SQLite mặc định hoặc PostgreSQL qua DATABASE_URL), hãy chạy `npm run dev` / `npm start` hoặc deploy lên Node/Vercel/Render và điền `NEXT_PUBLIC_API_BASE_URL`.",
              "GitHub Pages serves static files only and cannot execute server database routes. Run via `npm run dev` / `npm start`, deploy on Node/Vercel/Render, or set `NEXT_PUBLIC_API_BASE_URL`."
            )}
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`rounded-2xl border p-4 text-sm font-medium ${
            feedback.type === "error"
              ? "border-coral bg-coral/12 text-ocean-ink"
              : "border-harbor-teal/40 bg-harbor-teal/10 text-harbor-teal"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-slate/15 bg-foam p-6" />
      ) : account ? (
        /* Signed In Account Dashboard */
        <section className="space-y-5 rounded-2xl border border-slate/20 bg-foam p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate/15 pb-4">
            <div>
              <span className="text-xs font-semibold text-harbor-teal">
                {t("Đang đăng nhập", "Signed In")}
              </span>
              <h2 className="font-display text-2xl font-bold text-ocean-ink">
                {account.username}
              </h2>
            </div>
            <span className="rounded-full border border-harbor-teal/35 bg-parchment px-3 py-1 font-mono text-xs font-semibold text-ocean-ink">
              DB: {storageMode === "postgres" ? "PostgreSQL" : "SQLite"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate/15 bg-parchment p-3.5 text-xs">
              <span className="text-slate">{t("Ngày tạo", "Created")}</span>
              <p className="metric-tabular mt-1 font-mono font-semibold text-ocean-ink">
                {account.createdAt.slice(0, 10)}
              </p>
            </div>
            <div className="rounded-xl border border-slate/15 bg-parchment p-3.5 text-xs">
              <span className="text-slate">{t("Hoạt động cuối", "Last Active")}</span>
              <p className="metric-tabular mt-1 font-mono font-semibold text-ocean-ink">
                {account.lastActiveAt.slice(0, 10)}
              </p>
            </div>
            <div className="rounded-xl border border-brass/35 bg-parchment p-3.5 text-xs">
              <span className="text-slate">{t("Tự xóa nếu bỏ không", "30-Day Expiry")}</span>
              <p className="metric-tabular mt-1 font-mono font-bold text-ocean-ink">
                {t(`Còn ${daysRemaining} ngày`, `${daysRemaining} days left`)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate/15 bg-parchment p-4 text-xs text-slate">
            <p className="font-semibold text-ocean-ink">
              {t("Dữ liệu đang lưu trên Database:", "Synced Database Payload:")}
            </p>
            <p className="mt-1">
              • {t("Build đã lưu:", "Saved Builds:")}{" "}
              <strong className="text-ocean-ink">
                {Array.isArray(account.accountData.savedBuilds)
                  ? account.accountData.savedBuilds.length
                  : 0}
              </strong>
            </p>
            <p className="mt-0.5">
              • {t("Quest Santa đã xong:", "Completed Santa Quests:")}{" "}
              <strong className="text-ocean-ink">
                {Array.isArray(account.accountData.completedQuests)
                  ? account.accountData.completedQuests.length
                  : 0}
                /17
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSync}
              className="min-h-[42px] rounded-xl bg-harbor-teal px-5 py-2 text-sm font-semibold text-foam hover:bg-ocean-ink disabled:opacity-50"
            >
              {t("Đồng bộ ngay lên DB", "Sync Local Data to DB")}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={logout}
              className="min-h-[42px] rounded-xl border border-slate/25 bg-parchment px-4 py-2 text-sm font-semibold text-ocean-ink hover:border-harbor-teal"
            >
              {t("Đăng xuất", "Sign Out")}
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="ml-auto min-h-[42px] rounded-xl border border-coral/50 px-4 py-2 text-xs font-semibold text-coral hover:bg-coral/10"
              >
                {t("Xóa tài khoản", "Delete Account")}
              </button>
            ) : (
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDelete}
                  className="min-h-[40px] rounded-xl bg-coral px-3.5 py-1.5 text-xs font-bold text-foam"
                >
                  {t("Xác nhận xóa vĩnh viễn", "Confirm Delete")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[40px] rounded-xl border border-slate/25 px-3 py-1.5 text-xs font-semibold text-slate"
                >
                  {t("Hủy", "Cancel")}
                </button>
              </div>
            )}
          </div>
        </section>
      ) : (
        /* Create Guest Account / Login Card */
        <section className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm sm:p-6">
          <div className="inline-flex rounded-xl border border-slate/20 bg-parchment p-1">
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setFeedback(null);
              }}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold ${
                tab === "register"
                  ? "bg-harbor-teal text-foam"
                  : "text-slate hover:text-ocean-ink"
              }`}
            >
              {t("Tạo Acc Guest mới", "Create Guest Account")}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setFeedback(null);
              }}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold ${
                tab === "login"
                  ? "bg-harbor-teal text-foam"
                  : "text-slate hover:text-ocean-ink"
              }`}
            >
              {t("Đăng nhập", "Sign In")}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-ocean-ink">
              <span>{t("Tên tài khoản (không trùng nhau)", "Username (unique)")}</span>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t("vd: nguoicau_pro99 (3–24 ký tự)", "e.g. angler_99 (3–24 chars)")}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-sm text-ocean-ink"
              />
            </label>

            <label className="block text-xs font-semibold text-ocean-ink">
              <span>{t("Mật khẩu", "Password")}</span>
              <input
                type="password"
                required
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Từ 8 ký tự trở lên...", "At least 8 ASCII characters...")}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-sm text-ocean-ink"
              />
            </label>

            {tab === "register" && (
              <>
                <label className="block text-xs font-semibold text-ocean-ink">
                  <span>{t("Nhập lại mật khẩu", "Confirm Password")}</span>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-sm text-ocean-ink"
                  />
                </label>

                {/* Live Password Rule Feedback */}
                <ul className="space-y-1.5 rounded-xl border border-slate/15 bg-parchment p-3.5 text-xs">
                  <li className={pwChecks.minLength ? "font-semibold text-harbor-teal" : "text-slate"}>
                    {pwChecks.minLength ? "✓" : "○"}{" "}
                    {t("Từ 8 ký tự trở lên (8–128)", "8+ characters long")}
                  </li>
                  <li className={pwChecks.asciiOnly ? "font-semibold text-harbor-teal" : "text-slate"}>
                    {pwChecks.asciiOnly ? "✓" : "○"}{" "}
                    {t(
                      "Chỉ dùng chữ không dấu (A-Z, a-z), số (0-9) & ký tự đặc biệt chuẩn (!@#$%...)",
                      "Standard ASCII letters, digits & symbols only (no weird Unicode/emoji/accents)"
                    )}
                  </li>
                  <li className={pwChecks.noSpaces ? "font-semibold text-harbor-teal" : "text-slate"}>
                    {pwChecks.noSpaces ? "✓" : "○"}{" "}
                    {t("Không chứa khoảng trắng", "No spaces or whitespace")}
                  </li>
                </ul>
              </>
            )}

            <button
              type="submit"
              disabled={submitting || backendStatus === "static_only"}
              className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-harbor-teal px-5 py-2.5 text-sm font-semibold text-foam transition-colors hover:bg-ocean-ink disabled:opacity-45"
            >
              {submitting
                ? t("Đang xử lý...", "Submitting...")
                : tab === "register"
                ? t("Tạo tài khoản Guest", "Create Guest Account")
                : t("Đăng nhập", "Sign In")}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
