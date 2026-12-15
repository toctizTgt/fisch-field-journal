"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { RankingsSnapshot, RodRecord } from "@/types";
import {
  computeOMI,
  getWishValue,
  type MoneyEventWeightPreset,
} from "@/lib/scoring";
import { AvailabilityBadge, ConfidenceBadge } from "./badges";
import { useCompareTray } from "@/hooks/useCompareTray";

type RankingTabKey =
  | "all"
  | "boss_hunt"
  | "max_net_currency"
  | "peppermints_event"
  | "afk_macro"
  | "xp_progression"
  | "anti_slop_aesthetics";

const TAB_CONFIG: Array<{
  key: Exclude<RankingTabKey, "all">;
  title: string;
  scoreLabel: string;
  secondaryLabel?: string;
  subtitle: string;
}> = [
  {
    key: "boss_hunt",
    title: "Table 1 · Top 10 Boss Hunt / Progress-Locked (-85% to -90%)",
    scoreLabel: "BossHunt",
    subtitle: "Forced Progress Speed (+FPS), lock overrides, stuns & mobile stability",
  },
  {
    key: "max_net_currency",
    title: "Table 2 · Top 10 Max Net C$/h (Non-Double-Counting Outcome-Tree)",
    scoreLabel: "MoneyFarm",
    subtitle: "Mutually exclusive priority mutations × Shiny/Sparkling × weight & side payouts",
  },
  {
    key: "peppermints_event",
    title: "Table 3 · Top 10 Fischmas 3 Event & Peppermints/h (v2.14.2)",
    scoreLabel: "EventFarm",
    subtitle: "Hollyfrost Serpent Fischmas-rod eligibility, PB2/PB3 duplication & Max Kg clearance",
  },
  {
    key: "afk_macro",
    title: "Table 4 · Top 10 AFK Macro / Low-Input (PC vs Mobile Separated)",
    scoreLabel: "AFK PC",
    secondaryLabel: "AFK Mobile",
    subtitle: "Wide catch bar stability, passive progress & zero Parry/snap failure traps",
  },
  {
    key: "xp_progression",
    title: "Table 5 · Top 10 XP & Level Progression (Separate from OMI)",
    scoreLabel: "XP/Prog",
    subtitle: "Innate XP multipliers, Clever (2.25×) synergy, Mastery cloning & unlock cost",
  },
  {
    key: "anti_slop_aesthetics",
    title: "Table 6 · Top 10 Anti-Slop Aesthetics & Santa's Wish Shortlist",
    scoreLabel: "Anti-Slop",
    secondaryLabel: "WishValue",
    subtitle: "5-pillar rubric (Silhouette 2.5, Color 2.0, UI 2.0, Audio 1.5, Anim 2.0) + independent WishValue",
  },
];

const PRESETS: MoneyEventWeightPreset[] = ["65/35", "50/50", "80/20"];

export function RankingsClient({
  rankings,
  rods,
}: {
  rankings: RankingsSnapshot;
  rods: RodRecord[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSelected, toggleRod } = useCompareTray();

  const [whyOpen, setWhyOpen] = useState(false);
  const [inspectRodId, setInspectRodId] = useState("gift_rod");

  const tabParam = (searchParams.get("tab") ?? "all") as RankingTabKey;
  const presetParam = (searchParams.get("preset") ??
    "65/35") as MoneyEventWeightPreset;
  const preset: MoneyEventWeightPreset = PRESETS.includes(presetParam)
    ? presetParam
    : "65/35";

  const updateUrl = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === "all") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const sortedSensitivity = useMemo(() => {
    const key =
      preset === "50/50"
        ? "omi_50_50"
        : preset === "80/20"
        ? "omi_80_20"
        : "omi_65_35";
    return [...rankings.omi_sensitivity_19].sort((a, b) => b[key] - a[key]);
  }, [preset, rankings.omi_sensitivity_19]);

  const visibleTables =
    tabParam === "all"
      ? TAB_CONFIG
      : TAB_CONFIG.filter((t) => t.key === tabParam);

  const inspectedRod = useMemo(
    () => rods.find((r) => r.rod_id === inspectRodId) ?? rods[0],
    [inspectRodId, rods]
  );
  const inspectedOmi = useMemo(() => {
    const pc = inspectedRod.scores_by_mode.MANUAL_PC;
    return computeOMI(
      {
        bossHunt: pc?.boss_hunt,
        moneyFarm: pc?.money_farm,
        eventFarm: pc?.event_farm,
        afkMacro: pc?.afk_macro,
        aesthetics: pc?.aesthetics,
      },
      { preset }
    );
  }, [inspectedRod, preset]);
  const inspectedWish = useMemo(
    () => getWishValue(inspectedRod),
    [inspectedRod]
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
            Role-Separated Quantitative Benchmarks · Grade B/C
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
            6 Top-10 Meta Rankings &amp; OMI Sensitivity
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate">
            Roles are strictly separated across Boss Hunt, Net C$/h, Fischmas 3
            Event, AFK PC/Mobile, XP/Progression, and Anti-Slop Aesthetics.
            Incomplete records display{" "}
            <code className="rounded bg-foam px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
              Insufficient evidence
            </code>{" "}
            without re-weighting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setWhyOpen((v) => !v)}
          aria-expanded={whyOpen}
          className="min-h-[44px] rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
        >
          {whyOpen ? "Close 'Why this score?'" : "Why this score? (Methodology)"}
        </button>
      </div>

      {/* "Why this score?" Drawer / Panel */}
      {whyOpen && (
        <section
          aria-label="Scoring methodology explanation"
          className="rounded-xl border-2 border-sea-glass bg-foam p-5 text-sm text-ocean-ink"
        >
          <h2 className="font-display text-lg font-bold">
            Overall Meta Index (OMI) &amp; Anti-Slop Rubric
          </h2>
          <p className="metric-tabular mt-2 rounded-lg border border-slate/20 bg-parchment p-3 font-mono text-xs">
            OMI = 0.32 × BossHunt + 0.30 × MoneyEvent + 0.23 × AfkMacro + 0.15 ×
            Aesthetics &nbsp;|&nbsp; MoneyEvent = w_money × MoneyFarm + w_event ×
            EventFarm
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-slate">
            <li>
              <strong className="text-ocean-ink">Zero Missing-Pillar Reweighting:</strong>{" "}
              If any of the 5 OMI inputs is missing or <code>UNKNOWN</code>, the
              engine returns <code>Insufficient evidence</code> instead of
              inflating remaining weights.
            </li>
            <li>
              <strong className="text-ocean-ink">WishValue Independence:</strong>{" "}
              Masterline Rod leads OMI (9.05) yet has{" "}
              <code>WishValue = 0.0</code> because it is{" "}
              <code>CONFIRMED_BLACKLISTED</code> in{" "}
              <code>Category:Non-wishable Rods</code>.
            </li>
            <li>
              <strong className="text-ocean-ink">Platform Divergence:</strong>{" "}
              Oppressor and Tryhard Rod lose 2.5–4.0 points on Mobile/AFK due to
              strict Parry timing and -0.13 Control caps.
            </li>
          </ul>
        </section>
      )}

      {/* Role Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate/20 bg-foam p-3">
        <button
          type="button"
          onClick={() => updateUrl({ tab: null })}
          className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tabParam === "all"
              ? "bg-harbor-teal text-foam"
              : "border border-slate/25 bg-parchment text-ocean-ink"
          }`}
        >
          All 6 Tables
        </button>
        {TAB_CONFIG.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => updateUrl({ tab: t.key })}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold ${
              tabParam === t.key
                ? "bg-harbor-teal text-foam"
                : "border border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
            }`}
          >
            {t.scoreLabel}
          </button>
        ))}
      </div>

      {/* 6 Separate Top-10 Tables */}
      <div className="space-y-8">
        {visibleTables.map((cfg) => {
          const entries = rankings.top_10_tables[cfg.key];
          return (
            <section
              key={cfg.key}
              className="rounded-2xl border border-slate/25 bg-foam p-4 shadow-sm sm:p-5"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
                  {cfg.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate">{cfg.subtitle}</p>
              </div>

              {/* Desktop Table (>=601px) */}
              <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate/20 sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-abyss text-foam">
                    <tr>
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        Rank
                      </th>
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        Rod
                      </th>
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        {cfg.scoreLabel}
                      </th>
                      {cfg.secondaryLabel && (
                        <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                          {cfg.secondaryLabel}
                        </th>
                      )}
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        Verified Mechanism Pillar
                      </th>
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        Availability / Grade
                      </th>
                      <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, idx) => {
                      const sel = isSelected(entry.rod_id);
                      return (
                        <tr
                          key={entry.rod_id}
                          className={`border-t border-slate/15 ${
                            idx % 2 === 0 ? "bg-foam" : "bg-parchment/60"
                          }`}
                        >
                          <td className="metric-tabular px-3 py-3 font-mono font-bold">
                            #{entry.rank}
                          </td>
                          <td className="px-3 py-3 font-semibold">
                            <Link
                              href={`/rods/${entry.rod_id}`}
                              className="font-display font-bold text-ocean-ink hover:text-harbor-teal"
                            >
                              {entry.canonical_name}
                            </Link>
                            {entry.mobile_stability && (
                              <span className="mt-0.5 block font-mono text-xs text-slate">
                                Mobile: {entry.mobile_stability}
                              </span>
                            )}
                          </td>
                          <td className="metric-tabular px-3 py-3 font-mono text-base font-bold text-ocean-ink">
                            {entry.primary_score.toFixed(1)}
                          </td>
                          {cfg.secondaryLabel && (
                            <td className="metric-tabular px-3 py-3 font-mono font-semibold text-ocean-ink">
                              {entry.secondary_score != null
                                ? entry.secondary_score.toFixed(1)
                                : "—"}
                            </td>
                          )}
                          <td className="max-w-md px-3 py-3 text-xs text-ocean-ink">
                            {entry.mechanism_pillar}
                            {entry.notes && (
                              <span className="ml-1.5 rounded bg-parchment px-1.5 py-0.5 font-mono text-slate">
                                {entry.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AvailabilityBadge state={entry.availability_state} />
                              <ConfidenceBadge grade={entry.confidence_grade} />
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => toggleRod(entry.rod_id)}
                              className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                sel
                                  ? "bg-harbor-teal text-foam"
                                  : "border border-harbor-teal/40 bg-parchment text-harbor-teal"
                              }`}
                            >
                              {sel ? "✓" : "+ Compare"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Ranking Cards (<=600px) */}
              <div className="mt-3 space-y-2.5 sm:hidden">
                {entries.map((entry) => (
                  <div
                    key={entry.rod_id}
                    className="rounded-xl border border-slate/20 bg-parchment p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/rods/${entry.rod_id}`}
                        className="font-display text-base font-bold text-ocean-ink"
                      >
                        #{entry.rank} {entry.canonical_name}
                      </Link>
                      <span className="metric-tabular rounded bg-foam px-2 py-0.5 font-mono text-sm font-bold text-harbor-teal">
                        {cfg.scoreLabel}: {entry.primary_score.toFixed(1)}
                      </span>
                    </div>
                    {cfg.secondaryLabel && entry.secondary_score != null && (
                      <p className="metric-tabular mt-1 font-mono text-xs text-slate">
                        {cfg.secondaryLabel}: {entry.secondary_score.toFixed(1)}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <AvailabilityBadge state={entry.availability_state} />
                      <ConfidenceBadge grade={entry.confidence_grade} />
                    </div>
                    <p className="mt-2 text-xs text-ocean-ink">
                      {entry.mechanism_pillar}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* 19-Rod OMI Sensitivity Benchmark + Interactive Weight Presets */}
      <section className="rounded-2xl border border-slate/25 bg-foam p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
              19-Rod OMI Sensitivity Matrix &amp; Separate WishValue
            </h2>
            <p className="text-xs text-slate">
              Toggle MoneyEvent weighting between Default (65/35), Event Focus
              (50/50), and Pure C$ Focus (80/20).
            </p>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="MoneyEvent weight sensitivity preset"
          >
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => updateUrl({ preset: p === "65/35" ? null : p })}
                aria-pressed={preset === p}
                className={`min-h-[44px] rounded-lg px-3.5 py-2 font-mono text-xs font-semibold metric-tabular ${
                  preset === p
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/30 bg-parchment text-ocean-ink"
                }`}
              >
                Money/Event {p}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate/20">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-abyss text-foam">
              <tr>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Rod
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Active OMI ({preset})
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  65/35 · 50/50 · 80/20
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  ±10% Band
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Separate WishValue
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Wish / Availability Note
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedSensitivity.map((row, idx) => {
                const activeVal =
                  preset === "50/50"
                    ? row.omi_50_50
                    : preset === "80/20"
                    ? row.omi_80_20
                    : row.omi_65_35;
                return (
                  <tr
                    key={row.rod_id}
                    className={`border-t border-slate/15 ${
                      idx % 2 === 0 ? "bg-foam" : "bg-parchment/60"
                    }`}
                  >
                    <td className="px-3 py-2.5 font-semibold">
                      <Link
                        href={`/rods/${row.rod_id}`}
                        className="text-ocean-ink hover:text-harbor-teal"
                      >
                        {row.canonical_name}
                      </Link>
                    </td>
                    <td className="metric-tabular px-3 py-2.5 font-mono font-bold text-harbor-teal">
                      {activeVal.toFixed(2)}
                    </td>
                    <td className="metric-tabular px-3 py-2.5 font-mono text-xs">
                      {row.omi_65_35.toFixed(2)} / {row.omi_50_50.toFixed(2)} /{" "}
                      {row.omi_80_20.toFixed(2)}
                    </td>
                    <td className="metric-tabular px-3 py-2.5 font-mono text-xs text-slate">
                      {row.sensitivity_min.toFixed(2)} –{" "}
                      {row.sensitivity_max.toFixed(2)}
                    </td>
                    <td
                      className={`metric-tabular px-3 py-2.5 font-mono font-bold ${
                        row.wish_value_score === 0 ? "text-coral" : "text-ocean-ink"
                      }`}
                    >
                      {row.wish_value_score.toFixed(1)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate">
                      {row.availability_label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Live 285-Rod OMI Verification Check (shows Insufficient evidence for incomplete records) */}
        <div className="mt-4 rounded-xl border border-slate/20 bg-parchment p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <label
                htmlFor="omi-rod-inspector"
                className="block text-xs font-bold uppercase tracking-wider text-slate"
              >
                Live OMI Pillar Gate Check (All 285 Rods — Never Fabricates Scores)
              </label>
              <select
                id="omi-rod-inspector"
                value={inspectRodId}
                onChange={(e) => setInspectRodId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full max-w-md rounded-lg border border-slate/30 bg-foam px-3 py-2 text-sm text-ocean-ink"
              >
                {rods.map((r) => (
                  <option key={r.rod_id} value={r.rod_id}>
                    {r.canonical_name} ({r.availability_state})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg border border-slate/20 bg-foam px-4 py-3 font-mono text-xs metric-tabular">
              <div>
                <span className="text-slate">OMI ({preset}): </span>
                {inspectedOmi.status === "COMPUTED" ? (
                  <strong className="text-base text-ocean-ink">
                    {inspectedOmi.omi.toFixed(2)}
                  </strong>
                ) : (
                  <strong className="text-coral">
                    {inspectedOmi.label} (missing:{" "}
                    {inspectedOmi.missingComponents.join(", ")})
                  </strong>
                )}
              </div>
              <div className="mt-1">
                <span className="text-slate">Separate WishValue: </span>
                <strong>
                  {inspectedWish.score !== null
                    ? `${inspectedWish.score.toFixed(1)} (${inspectedWish.label})`
                    : inspectedWish.label}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
