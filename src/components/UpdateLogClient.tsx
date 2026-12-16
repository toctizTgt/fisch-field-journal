"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/hooks/useLanguage";
import { GAME_PATCH_LOG, SITE_CHANGELOG } from "@/lib/updates";

export function UpdateLogClient() {
  const { lang, t } = useLanguage();
  const [tab, setTab] = useState<"all" | "site" | "game">("all");

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
          {t("Lịch sử cập nhật & sửa lỗi Wiki", "Update History & Wiki Corrections")}
        </p>
        <h1 className="font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
          {t("Nhật ký cập nhật (Update Log)", "Update Log & Patch History")}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate">
          {t(
            "Tổng hợp các lần sửa dữ liệu đối chiếu theo Official Fisch Wiki (fischipedia.org), cải tiến giao diện web và lịch sử các bản vá mới nhất của Roblox Fisch.",
            "Chronological record of Official Fisch Wiki (fischipedia.org) fact-check fixes, UI improvements, and official Roblox Fisch game patches."
          )}
        </p>
      </header>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate/20 bg-foam p-1">
          {[
            { id: "all" as const, vi: "Tất cả", en: "All Updates" },
            { id: "site" as const, vi: "Sửa lỗi Web & Wiki", en: "Site & Wiki Fixes" },
            { id: "game" as const, vi: "Patch Game Fisch", en: "Fisch Game Patches" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                tab === item.id
                  ? "bg-harbor-teal text-foam"
                  : "text-slate hover:text-ocean-ink"
              }`}
            >
              {lang === "vi" ? item.vi : item.en}
            </button>
          ))}
        </div>

        <Link
          href="/research"
          className="text-sm font-semibold text-harbor-teal hover:underline"
        >
          {t("Xem nguồn trích dẫn & QA →", "View Citations & QA →")}
        </Link>
      </div>

      {/* Site & Wiki Audit Changelog */}
      {(tab === "all" || tab === "site") && (
        <section aria-label={t("Cập nhật web & dữ liệu Wiki", "Site & Wiki Data Updates")} className="space-y-4">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t("Cập nhật Web & Kiểm định Wiki", "Site & Official Wiki Audit Fixes")}
          </h2>

          <div className="space-y-4">
            {SITE_CHANGELOG.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-harbor-teal px-2.5 py-1 font-mono text-xs font-semibold text-foam">
                      {entry.version}
                    </span>
                    <span className="rounded-md border border-brass/45 bg-brass/15 px-2.5 py-0.5 text-xs font-semibold text-ocean-ink">
                      {entry.tag === "audit"
                        ? t("Kiểm định Wiki", "Wiki Audit")
                        : t("Tính năng", "Release")}
                    </span>
                  </div>
                  <time className="font-mono text-xs text-slate">{entry.date}</time>
                </div>

                <h3 className="mt-3 font-display text-lg font-bold text-ocean-ink">
                  {entry.title[lang]}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate">
                  {entry.summary[lang]}
                </p>

                <ul className="mt-4 space-y-2 rounded-xl border border-slate/15 bg-parchment p-4 text-sm text-ocean-ink">
                  {entry.highlights[lang].map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-harbor-teal" aria-hidden="true" />
                      <span className="leading-relaxed">{bullet}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Official Game Patches */}
      {(tab === "all" || tab === "game") && (
        <section aria-label={t("Lịch sử bản vá Roblox Fisch", "Roblox Fisch Patch Timeline")} className="space-y-4">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t("Bản vá Game Roblox Fisch (v2.12.0 → v2.14.2)", "Game Patch Notes (v2.12.0 → v2.14.2)")}
          </h2>

          <div className="space-y-3">
            {GAME_PATCH_LOG.map((patch) => (
              <article
                key={patch.version}
                className="rounded-2xl border border-slate/20 bg-foam p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-md border border-harbor-teal/40 bg-parchment px-2.5 py-0.5 font-mono text-xs font-bold text-ocean-ink">
                      {patch.version}
                    </span>
                    <h3 className="font-display text-base font-bold text-ocean-ink">
                      {patch.title[lang]}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate">{patch.releasedUtc}</span>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-ocean-ink">
                  {patch.changes[lang]}
                </p>
                <p className="mt-2 rounded-lg bg-parchment px-3 py-2 text-xs text-slate">
                  <strong className="font-semibold text-ocean-ink">
                    {t("Ảnh hưởng thực tế: ", "Gameplay Impact: ")}
                  </strong>
                  {patch.impact[lang]}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
