"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  SNAPSHOT_FREEZE_DISPLAY,
  SNAPSHOT_VERSION,
} from "@/lib/constants";
import {
  FloatingCompareTray,
  type MinimalRodDirectoryItem,
} from "./FloatingCompareTray";

const NAV_ITEMS = [
  { href: "/", label: "Home", shortLabel: "Home" },
  { href: "/rods", label: "Rod Index (285)", shortLabel: "Rods" },
  { href: "/compare", label: "Rod Compare", shortLabel: "Compare" },
  { href: "/wish-planner", label: "Santa's Wish", shortLabel: "Wish" },
  { href: "/rankings", label: "Meta Rankings", shortLabel: "Rankings" },
  { href: "/build-lab", label: "Build Lab", shortLabel: "Build Lab" },
  { href: "/research", label: "Research & QA", shortLabel: "Research" },
];

export function AppShell({
  children,
  directory,
}: {
  children: React.ReactNode;
  directory: MinimalRodDirectoryItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [globalQuery, setGlobalQuery] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = globalQuery.trim();
    if (trimmed) {
      router.push(`/rods?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/rods");
    }
    setMoreOpen(false);
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-parchment text-ocean-ink">
      {/* Desktop Fixed Left Abyss Sidebar (>=961px) */}
      <aside
        aria-label="Primary journal navigation"
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:bg-abyss lg:text-foam"
      >
        <div className="border-b border-foam/10 px-5 py-5">
          <Link href="/" className="block">
            <span className="font-mono text-xs uppercase tracking-widest text-sea-glass">
              Harbor Field Journal
            </span>
            <span className="mt-1 block font-display text-xl font-bold text-foam">
              Fisch Telemetry
            </span>
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-xs text-foam/80 metric-tabular">
            <span className="h-2 w-2 rounded-full bg-sea-glass" aria-hidden="true" />
            <span>v{SNAPSHOT_VERSION} · Fischmas 3</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[44px] items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-hover ease-harbor ${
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
          <div className="pt-3 mt-3 border-t border-foam/10">
            <Link
              href="/rods?cohort=archive"
              className="flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-xs font-mono text-foam/75 hover:bg-ocean-ink hover:text-foam"
            >
              Historical Archive (109) →
            </Link>
          </div>
        </nav>

        <div className="border-t border-foam/10 px-4 py-3 font-mono text-xs text-foam/70 metric-tabular">
          <p>Freeze: {SNAPSHOT_FREEZE_DISPLAY}</p>
          <p className="mt-0.5 text-brass">Santa&apos;s Wish: Not Yet Live</p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-60">
        {/* Top Anchor Header with Global Search */}
        <header className="sticky top-0 z-20 border-b border-slate/20 bg-abyss px-4 py-3 text-foam sm:px-6 lg:bg-foam lg:text-ocean-ink">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <Link href="/" className="font-display text-lg font-bold text-foam">
                Fisch Field Journal
              </Link>
              <span className="rounded border border-sea-glass/40 px-2 py-0.5 font-mono text-xs text-sea-glass metric-tabular">
                v{SNAPSHOT_VERSION}
              </span>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              role="search"
              aria-label="Global rod telemetry search"
              className="flex w-full min-w-0 flex-1 items-center gap-2 lg:max-w-xl"
            >
              <label htmlFor="global-rod-search" className="sr-only">
                Search rods by name, NPC, location, mutation, or stat token
              </label>
              <input
                id="global-rod-search"
                name="q"
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder='Search rod, NPC, mutation, or stat (e.g. "Control -0.37")...'
                className="min-h-[44px] w-full min-w-0 flex-1 rounded-lg border border-slate/35 bg-parchment px-3.5 py-2 text-sm text-ocean-ink placeholder:text-slate"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg bg-harbor-teal px-4 py-2 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
              >
                Search
              </button>
            </form>

            <div className="hidden items-center gap-3 font-mono text-xs text-slate metric-tabular xl:flex">
              <span>Snapshot v{SNAPSHOT_VERSION}</span>
              <span>·</span>
              <span>{SNAPSHOT_FREEZE_DISPLAY}</span>
            </div>
          </div>
        </header>

        {/* Page Canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 min-w-0 px-4 py-6 pb-32 sm:px-6 lg:px-8 lg:pb-24">
          {children}
        </main>
      </div>

      {/* Persistent Floating Compare Tray */}
      <FloatingCompareTray directory={directory} />

      {/* Mobile & Tablet Slide-Up "More" Navigation Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-abyss/60 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Additional journal sections"
        >
          <div className="rounded-t-2xl border-t-2 border-sea-glass bg-foam p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ocean-ink shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate/20">
              <span className="font-display text-base font-bold">
                More Field Sections
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate/30 px-3 text-sm font-semibold"
              >
                Close
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {NAV_ITEMS.slice(4).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex min-h-[48px] items-center justify-between rounded-lg px-4 py-3 text-sm font-semibold ${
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
                className="flex min-h-[48px] items-center justify-between rounded-lg border border-slate/20 bg-parchment px-4 py-3 text-sm font-semibold text-ocean-ink"
              >
                <span>Historical Archive (109 Retired)</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile & Tablet 4-Item + More Bottom Navigation (<961px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-foam/15 bg-abyss pb-[env(safe-area-inset-bottom)] text-foam lg:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.slice(0, 4).map((item) => {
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
              moreOpen ||
              NAV_ITEMS.slice(4).some((i) => isActive(i.href))
                ? "bg-harbor-teal font-semibold text-foam"
                : "text-foam/80 hover:text-foam"
            }`}
          >
            <span>More ▾</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
