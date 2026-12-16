"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SNAPSHOT_VERSION } from "@/lib/constants";
import { useLanguage } from "@/hooks/useLanguage";
import { useAccount } from "@/hooks/useAccount";
import { LanguageToggle } from "./LanguageToggle";
import {
  FloatingCompareTray,
  type MinimalRodDirectoryItem,
} from "./FloatingCompareTray";

export function AppShell({
  children,
  directory,
}: {
  children: React.ReactNode;
  directory: MinimalRodDirectoryItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLanguage();
  const { account } = useAccount();
  const [globalQuery, setGlobalQuery] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  const navItems = [
    { href: "/", label: t("Tổng quan", "Home"), shortLabel: t("Trang chủ", "Home") },
    { href: "/rods", label: t("Tra cứu Cần (285)", "Rod Index (285)"), shortLabel: t("Cần câu", "Rods") },
    { href: "/wish-planner", label: t("Santa's Wish (2 Slot)", "Santa's Wish (2)"), shortLabel: "Wish" },
    { href: "/build-lab", label: t("Phòng Build", "Build Lab"), shortLabel: "Build" },
    { href: "/compare", label: t("So sánh Cần", "Rod Compare"), shortLabel: t("So sánh", "Compare") },
    { href: "/rankings", label: t("Bảng xếp hạng", "Rankings"), shortLabel: t("Top 10", "Rankings") },
    { href: "/updates", label: t("Nhật ký Update", "Update Log"), shortLabel: "Update" },
    { href: "/account", label: t("Tài khoản Guest", "Guest Account"), shortLabel: t("Tài khoản", "Account") },
    { href: "/research", label: t("Nguồn & QA", "Research & QA"), shortLabel: t("Nguồn", "Sources") },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = globalQuery.trim();
    router.push(trimmed ? `/rods?q=${encodeURIComponent(trimmed)}` : "/rods");
    setMoreOpen(false);
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-parchment text-ocean-ink">
      {/* Desktop Fixed Left Sidebar */}
      <aside
        aria-label={t("Điều hướng chính", "Primary navigation")}
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:bg-abyss lg:text-foam"
      >
        <div className="border-b border-foam/10 px-5 py-5">
          <Link href="/" className="block">
            <span className="text-xs font-semibold uppercase tracking-wider text-sea-glass">
              Fisch Field Journal
            </span>
            <span className="mt-1 block font-display text-xl font-bold text-foam">
              {t("Sổ Tay Fisch", "Fisch Reference")}
            </span>
          </Link>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-foam/75">
            <span className="h-2 w-2 rounded-full bg-sea-glass" aria-hidden="true" />
            <span>v{SNAPSHOT_VERSION} · Fischmas 3</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[42px] items-center justify-between rounded-xl px-3.5 py-2 text-sm font-medium transition-colors duration-hover ease-harbor ${
                  active
                    ? "bg-harbor-teal font-semibold text-foam"
                    : "text-foam/85 hover:bg-ocean-ink hover:text-foam"
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-sea-glass" aria-hidden="true" />
                )}
              </Link>
            );
          })}
          <div className="mt-3 border-t border-foam/10 pt-3">
            <Link
              href="/rods?cohort=archive"
              className="flex min-h-[40px] items-center rounded-xl px-3.5 py-2 text-xs font-medium text-foam/75 hover:bg-ocean-ink hover:text-foam"
            >
              {t("Kho cần cũ (109)", "Retired Archive (109)")} →
            </Link>
          </div>
        </nav>

        <div className="space-y-2 border-t border-foam/10 px-4 py-3 text-xs text-foam/75">
          <div className="flex items-center justify-between gap-2">
            <span>{t("Ngôn ngữ", "Language")}</span>
            <LanguageToggle compact />
          </div>
          <p className="text-[11px] text-foam/60">
            {t("Chuẩn hóa theo Official Fisch Wiki", "Verified via Official Fisch Wiki")}
          </p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
        {/* Clean Sticky Header */}
        <header className="sticky top-0 z-20 border-b border-slate/15 bg-abyss px-4 py-3 text-foam sm:px-6 lg:bg-foam lg:text-ocean-ink">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex w-full items-center justify-between gap-2 lg:hidden">
              <Link href="/" className="font-display text-base font-bold text-foam">
                Fisch Journal · v{SNAPSHOT_VERSION}
              </Link>
              <div className="flex items-center gap-2">
                <Link
                  href="/account"
                  className="rounded-lg border border-sea-glass/40 bg-ocean-ink px-2.5 py-1 text-xs font-semibold text-foam"
                >
                  {account ? account.username : t("Tạo Acc", "Account")}
                </Link>
                <LanguageToggle compact />
              </div>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              role="search"
              aria-label={t("Tìm kiếm nhanh cần câu", "Search fishing rods")}
              className="flex w-full min-w-0 flex-1 items-center gap-2 lg:max-w-xl"
            >
              <label htmlFor="global-rod-search" className="sr-only">
                {t("Tìm kiếm cần câu", "Search fishing rods")}
              </label>
              <input
                id="global-rod-search"
                name="q"
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t(
                  "Tìm tên cần, NPC, map hoặc chỉ số (vd: Control -0.37)...",
                  'Search rod, NPC, mutation, or stat (e.g. "Control -0.37")...'
                )}
                className="min-h-[42px] w-full min-w-0 flex-1 rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-sm text-ocean-ink placeholder:text-slate"
              />
              <button
                type="submit"
                className="inline-flex min-h-[42px] shrink-0 items-center rounded-xl bg-harbor-teal px-4 py-2 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
              >
                {t("Tìm", "Search")}
              </button>
            </form>

            <div className="hidden items-center gap-2.5 lg:flex">
              <Link
                href="/account"
                className="rounded-lg border border-harbor-teal/35 bg-parchment px-3 py-1.5 text-xs font-semibold text-harbor-teal hover:bg-harbor-teal hover:text-foam"
              >
                {account
                  ? `👤 ${account.username}`
                  : t("Tạo Acc / Đăng nhập", "Guest Account")}
              </Link>
              <Link
                href="/updates"
                className="rounded-lg border border-slate/25 bg-parchment px-3 py-1.5 text-xs font-semibold text-ocean-ink hover:border-harbor-teal"
              >
                {t("Update Log", "Update Log")}
              </Link>
              <LanguageToggle />
            </div>
          </div>
        </header>

        {/* Page Canvas */}
        <main className="mx-auto w-full max-w-6xl flex-1 min-w-0 px-4 py-6 pb-32 sm:px-6 lg:px-8 lg:pb-20">
          {children}
        </main>
      </div>

      {/* Persistent Floating Compare Tray */}
      <FloatingCompareTray directory={directory} />

      {/* Mobile Slide-Up "More" Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-abyss/60 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t("Chức năng khác", "More sections")}
        >
          <div className="rounded-t-2xl border-t-2 border-sea-glass bg-foam p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ocean-ink shadow-xl">
            <div className="flex items-center justify-between border-b border-slate/15 pb-3">
              <span className="font-display text-base font-bold">
                {t("Chức năng khác", "More Sections")}
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-[40px] rounded-lg border border-slate/25 px-3 text-sm font-semibold"
              >
                {t("Đóng", "Close")}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {navItems.slice(4).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex min-h-[46px] items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold ${
                    isActive(item.href)
                      ? "bg-harbor-teal text-foam"
                      : "border border-slate/20 bg-parchment text-ocean-ink"
                  }`}
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
              <Link
                href="/rods?cohort=archive"
                onClick={() => setMoreOpen(false)}
                className="flex min-h-[46px] items-center justify-between rounded-xl border border-slate/20 bg-parchment px-4 py-2.5 text-sm font-semibold text-ocean-ink"
              >
                <span>{t("Kho cần cũ (109)", "Retired Archive (109)")}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label={t("Thanh điều hướng dưới", "Mobile bottom navigation")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-foam/15 bg-abyss pb-[env(safe-area-inset-bottom)] text-foam lg:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.slice(0, 4).map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={`flex min-h-[52px] flex-col items-center justify-center px-1 py-1.5 text-xs font-medium ${
                  active
                    ? "bg-harbor-teal font-semibold text-foam"
                    : "text-foam/80 hover:text-foam"
                }`}
              >
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className={`flex min-h-[52px] flex-col items-center justify-center px-1 py-1.5 text-xs font-medium ${
              moreOpen || navItems.slice(4).some((i) => isActive(i.href))
                ? "bg-harbor-teal font-semibold text-foam"
                : "text-foam/80 hover:text-foam"
            }`}
          >
            <span>{t("Thêm ▾", "More ▾")}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
