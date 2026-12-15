"use client";

import React from "react";
import Link from "next/link";
import type { RodRecord, ScoreMode } from "@/types";
import {
  AvailabilityBadge,
  ConfidenceBadge,
  EvidenceBadge,
  WishBadge,
} from "./badges";
import { formatMetricValue } from "./MetricTile";
import { computeOutcomeTreeHourlyNet } from "@/lib/economy";

const MODES: Array<{ id: ScoreMode; label: string }> = [
  { id: "MANUAL_PC", label: "Manual PC" },
  { id: "MANUAL_MOBILE", label: "Manual Mobile" },
  { id: "AFK_PC", label: "AFK PC" },
  { id: "AFK_MOBILE", label: "AFK Mobile" },
  { id: "BOSS", label: "Boss Hunt" },
];

function numericVal(v: unknown): number | null {
  if (v === "inf") return Number.POSITIVE_INFINITY;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

function DeltaPill({
  current,
  baseline,
  unit = "",
}: {
  current: number | null;
  baseline: number | null;
  unit?: string;
}) {
  if (current === null || baseline === null) return null;
  if (!Number.isFinite(current) && !Number.isFinite(baseline)) {
    return (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-parchment px-1.5 py-0.5 font-mono text-xs text-slate">
        = 0
      </span>
    );
  }
  if (!Number.isFinite(current)) {
    return (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded border border-sea-glass/60 bg-sea-glass/15 px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
        ▲ +∞
      </span>
    );
  }
  if (!Number.isFinite(baseline)) {
    return (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded border border-coral/60 bg-coral/10 px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
        ▼ -∞
      </span>
    );
  }
  const diff = Number((current - baseline).toFixed(3));
  if (diff === 0) {
    return (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-parchment px-1.5 py-0.5 font-mono text-xs text-slate">
        = 0
      </span>
    );
  }
  const positive = diff > 0;
  return (
    <span
      className={`ml-1.5 inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-xs metric-tabular ${
        positive
          ? "border-sea-glass/60 bg-sea-glass/15 text-ocean-ink"
          : "border-coral/70 bg-coral/15 text-ocean-ink"
      }`}
    >
      <span aria-hidden="true">{positive ? "▲" : "▼"}</span>
      <span>
        {positive ? "+" : ""}
        {diff.toLocaleString("en-US")}
        {unit}
      </span>
    </span>
  );
}

function estimateRodBaseEconomy(rod: RodRecord): {
  netPerHour: number | null;
  multPerCycle: number | null;
} {
  const validMuts = rod.mutations.filter(
    (m) =>
      typeof m.probability === "number" && typeof m.multiplier === "number"
  );
  if (
    typeof rod.stats_snapshot.lure_speed.value !== "number" &&
    rod.stats_snapshot.lure_speed.value !== "inf"
  ) {
    return { netPerHour: null, multPerCycle: null };
  }
  const res = computeOutcomeTreeHourlyNet({
    baseFishValue: 10_000,
    baseWeightMultiplier: 1.0,
    mutations: validMuts.map((m, idx) => ({
      name: m.mutation_name,
      probability: m.probability as number,
      multiplier: m.multiplier as number,
      priority: typeof m.priority === "number" ? m.priority : idx + 1,
    })),
    pShiny: 0.01,
    pSparkling: 0.01,
    baitCostPerCast: 1_000,
    cycleTimeSeconds: 6.8,
  });
  return {
    netPerHour: Math.round(res.netCurrencyPerHour),
    multPerCycle: Number(res.expectedMutationMultiplier.toFixed(2)),
  };
}

function getModePrimaryScore(rod: RodRecord, mode: ScoreMode): number | null {
  const snap = rod.scores_by_mode[mode];
  const pc = rod.scores_by_mode.MANUAL_PC;
  if (mode === "BOSS") {
    return snap?.boss_hunt ?? pc?.boss_hunt ?? null;
  }
  if (mode === "AFK_PC" || mode === "AFK_MOBILE") {
    return snap?.afk_macro ?? null;
  }
  return snap?.omi ?? null;
}

export function CompareTable({
  rods,
  mode,
  onModeChange,
  baselineId,
  onBaselineChange,
  onRemoveRod,
}: {
  rods: RodRecord[];
  mode: ScoreMode;
  onModeChange: (m: ScoreMode) => void;
  baselineId: string;
  onBaselineChange: (id: string) => void;
  onRemoveRod?: (id: string) => void;
}) {
  const baselineRod = rods.find((r) => r.rod_id === baselineId) ?? rods[0];
  const economies = new Map(rods.map((r) => [r.rod_id, estimateRodBaseEconomy(r)]));
  const baseEcon = baselineRod ? economies.get(baselineRod.rod_id) : null;

  interface CompareRow {
    group: string;
    label: string;
    renderCell: (rod: RodRecord, isBase: boolean) => React.ReactNode;
  }

  const rows: CompareRow[] = [
    // 1. Acquisition Feasibility
    {
      group: "1. Acquisition Feasibility",
      label: "Availability State",
      renderCell: (r) => <AvailabilityBadge state={r.availability_state} />,
    },
    {
      group: "1. Acquisition Feasibility",
      label: "Method & Location",
      renderCell: (r) => {
        const a = r.acquisitions[0];
        return a ? (
          <span className="text-sm">
            <strong className="font-semibold">{a.method}</strong> · {a.location}{" "}
            <span className="text-slate">({a.npc})</span>
          </span>
        ) : (
          <span className="font-mono text-xs text-slate">UNKNOWN</span>
        );
      },
    },
    {
      group: "1. Acquisition Feasibility",
      label: "Cost & Level Gate",
      renderCell: (r) => {
        const a = r.acquisitions[0];
        if (!a) return "UNKNOWN";
        const costStr =
          typeof a.cost === "number"
            ? `${a.cost.toLocaleString("en-US")} ${a.currency}`
            : String(a.cost);
        const lvlStr =
          typeof a.level_gate === "number" ? `Lv ${a.level_gate}` : String(a.level_gate);
        return (
          <span className="metric-tabular font-mono text-sm">
            {costStr} · {lvlStr}
          </span>
        );
      },
    },
    {
      group: "1. Acquisition Feasibility",
      label: "Santa's Wish 2026",
      renderCell: (r) => <WishBadge eligibility={r.wish_eligibility} />,
    },
    // 2. Role Scores
    {
      group: "2. Role Scores & Separate WishValue",
      label: `Selected Mode (${MODES.find((m) => m.id === mode)?.label})`,
      renderCell: (r, isBase) => {
        const val = getModePrimaryScore(r, mode);
        const bVal = baselineRod ? getModePrimaryScore(baselineRod, mode) : null;
        return val !== null ? (
          <span className="metric-tabular font-mono text-sm font-bold">
            {val.toFixed(2)}
            {!isBase && <DeltaPill current={val} baseline={bVal} />}
          </span>
        ) : (
          <span className="font-mono text-xs text-slate">Insufficient evidence</span>
        );
      },
    },
    {
      group: "2. Role Scores & Separate WishValue",
      label: "Boss Hunt / Progress-Locked",
      renderCell: (r, isBase) => {
        const v = r.scores_by_mode.MANUAL_PC?.boss_hunt ?? null;
        const bv = baselineRod?.scores_by_mode.MANUAL_PC?.boss_hunt ?? null;
        return v !== null ? (
          <span className="metric-tabular font-mono text-sm">
            {v.toFixed(1)}
            {!isBase && <DeltaPill current={v} baseline={bv} />}
          </span>
        ) : (
          <span className="font-mono text-xs text-slate">Insufficient evidence</span>
        );
      },
    },
    {
      group: "2. Role Scores & Separate WishValue",
      label: "Money Farm / Event Farm",
      renderCell: (r) => {
        const mf = r.scores_by_mode.MANUAL_PC?.money_farm ?? null;
        const ef = r.scores_by_mode.MANUAL_PC?.event_farm ?? null;
        return (
          <span className="metric-tabular font-mono text-sm">
            {mf !== null ? mf.toFixed(1) : "—"} / {ef !== null ? ef.toFixed(1) : "—"}
          </span>
        );
      },
    },
    {
      group: "2. Role Scores & Separate WishValue",
      label: "XP / Progression (Separate)",
      renderCell: (r) => {
        const xp = r.scores_by_mode.MANUAL_PC?.xp_progression ?? null;
        return xp !== null ? (
          <span className="metric-tabular font-mono text-sm">{xp.toFixed(1)}</span>
        ) : (
          <span className="font-mono text-xs text-slate">Insufficient evidence</span>
        );
      },
    },
    {
      group: "2. Role Scores & Separate WishValue",
      label: "WishValue (Independent 0–10)",
      renderCell: (r, isBase) => {
        const w =
          r.wish_eligibility === "CONFIRMED_BLACKLISTED"
            ? 0
            : typeof r.wish_value_score?.value === "number"
            ? r.wish_value_score.value
            : null;
        const bw =
          baselineRod?.wish_eligibility === "CONFIRMED_BLACKLISTED"
            ? 0
            : typeof baselineRod?.wish_value_score?.value === "number"
            ? baselineRod.wish_value_score.value
            : null;
        return w !== null ? (
          <span className="metric-tabular font-mono text-sm font-semibold">
            {w.toFixed(1)}
            {!isBase && <DeltaPill current={w} baseline={bw} />}
          </span>
        ) : (
          <span className="font-mono text-xs text-slate">Insufficient evidence</span>
        );
      },
    },
    // 3. Raw Stats
    {
      group: "3. Verified Base Stats",
      label: "Lure Speed",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(
            r.stats_snapshot.lure_speed.value,
            r.stats_snapshot.lure_speed.unit
          )}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.lure_speed.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.lure_speed.value)}
              unit="%"
            />
          )}
        </span>
      ),
    },
    {
      group: "3. Verified Base Stats",
      label: "Luck",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(r.stats_snapshot.luck.value, r.stats_snapshot.luck.unit)}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.luck.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.luck.value)}
              unit="%"
            />
          )}
        </span>
      ),
    },
    {
      group: "3. Verified Base Stats",
      label: "Control",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(
            r.stats_snapshot.control.value,
            r.stats_snapshot.control.unit
          )}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.control.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.control.value)}
            />
          )}
        </span>
      ),
    },
    {
      group: "3. Verified Base Stats",
      label: "Resilience",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(
            r.stats_snapshot.resilience.value,
            r.stats_snapshot.resilience.unit
          )}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.resilience.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.resilience.value)}
              unit="%"
            />
          )}
        </span>
      ),
    },
    {
      group: "3. Verified Base Stats",
      label: "Max Weight",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(
            r.stats_snapshot.max_weight.value,
            r.stats_snapshot.max_weight.unit
          )}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.max_weight.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.max_weight.value)}
            />
          )}
        </span>
      ),
    },
    // 4. Mechanics
    {
      group: "4. Mechanics, Mutations & Caps",
      label: "Progress & Passive Claims",
      renderCell: (r) =>
        r.mechanic_claims.length > 0 ? (
          <ul className="space-y-1 text-xs">
            {r.mechanic_claims.map((m) => (
              <li key={m.id}>
                <span className="rounded bg-parchment px-1.5 py-0.5 font-mono font-semibold">
                  {m.category}
                </span>{" "}
                {m.summary}
              </li>
            ))}
          </ul>
        ) : (
          <span className="font-mono text-xs text-slate">No verified claims</span>
        ),
    },
    {
      group: "4. Mechanics, Mutations & Caps",
      label: "Innate Mutations & Hard Caps",
      renderCell: (r) => (
        <div className="space-y-1 text-xs">
          {r.mutations.length > 0 ? (
            <p>
              {r.mutations
                .map(
                  (m) =>
                    `${m.mutation_name} (${
                      typeof m.multiplier === "number" ? `${m.multiplier}×` : m.multiplier
                    })`
                )
                .join(", ")}
            </p>
          ) : (
            <p className="font-mono text-slate">None / UNKNOWN</p>
          )}
          {r.stats_snapshot.caps?.notes && (
            <p className="rounded border border-coral/60 bg-coral/10 px-2 py-1 font-mono text-ocean-ink">
              ⚠ {r.stats_snapshot.caps.notes}
            </p>
          )}
        </div>
      ),
    },
    // 5. Economic Model
    {
      group: "5. Base Outcome-Tree Model (10k C$ fish, 6.8s cycle)",
      label: "Est. Base Net C$/h (Unenchanted)",
      renderCell: (r, isBase) => {
        const ec = economies.get(r.rod_id);
        if (!ec || ec.netPerHour === null) {
          return (
            <span className="font-mono text-xs text-slate">
              Insufficient evidence
            </span>
          );
        }
        return (
          <div className="metric-tabular font-mono text-sm">
            <span className="font-semibold">
              {ec.netPerHour.toLocaleString("en-US")} C$/h
            </span>{" "}
            <span className="text-xs text-slate">({ec.multPerCycle}× mut EV)</span>
            {!isBase && (
              <DeltaPill
                current={ec.netPerHour}
                baseline={baseEcon?.netPerHour ?? null}
              />
            )}
          </div>
        );
      },
    },
    // 6. Evidence Quality
    {
      group: "6. Evidence & Verification Quality",
      label: "Evidence Status & Grade",
      renderCell: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <EvidenceBadge status={r.stats_snapshot.luck.evidence_status} />
          <ConfidenceBadge grade={r.stats_snapshot.luck.confidence_grade} />
        </div>
      ),
    },
  ];

  const groups = Array.from(new Set(rows.map((r) => r.group)));

  return (
    <div className="space-y-4">
      {/* 5-Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate/20 bg-foam p-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate">
          Evaluation Mode:
        </span>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Comparison evaluation mode">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(m.id)}
                className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors duration-hover ease-harbor ${
                  active
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet Matrix (>=601px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate/25 bg-foam shadow-sm sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate/25 bg-abyss text-foam">
              <th className="sticky left-0 z-10 min-w-[190px] bg-abyss px-4 py-3 font-mono text-xs uppercase tracking-wider text-sea-glass">
                Telemetry Dimension
              </th>
              {rods.map((rod) => {
                const isBase = rod.rod_id === baselineRod?.rod_id;
                return (
                  <th
                    key={rod.rod_id}
                    className="min-w-[220px] px-4 py-3 align-top"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/rods/${rod.rod_id}`}
                        className="font-display text-base font-bold text-foam hover:text-sea-glass"
                      >
                        {rod.canonical_name}
                      </Link>
                      {onRemoveRod && rods.length > 2 && (
                        <button
                          type="button"
                          onClick={() => onRemoveRod(rod.rod_id)}
                          className="min-h-[32px] min-w-[32px] rounded border border-foam/25 px-1.5 text-xs text-foam hover:border-coral hover:text-coral"
                          aria-label={`Remove ${rod.canonical_name}`}
                        >
                          ×
                        </button>
                      )}
                    </div>
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => onBaselineChange(rod.rod_id)}
                        aria-pressed={isBase}
                        className={`min-h-[36px] rounded px-2.5 py-1 font-mono text-xs font-medium ${
                          isBase
                            ? "bg-sea-glass text-abyss font-bold"
                            : "border border-foam/30 text-foam hover:border-sea-glass"
                        }`}
                      >
                        {isBase ? "★ Pinned Baseline" : "Pin as Baseline"}
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((grp) => (
              <React.Fragment key={grp}>
                <tr className="border-y border-slate/20 bg-parchment">
                  <td
                    colSpan={rods.length + 1}
                    className="px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-slate"
                  >
                    {grp}
                  </td>
                </tr>
                {rows
                  .filter((r) => r.group === grp)
                  .map((row, idx) => (
                    <tr
                      key={row.label}
                      className={`border-b border-slate/15 ${
                        idx % 2 === 0 ? "bg-foam" : "bg-parchment/50"
                      }`}
                    >
                      <th className="sticky left-0 z-10 bg-inherit px-4 py-3 font-medium text-slate">
                        {row.label}
                      </th>
                      {rods.map((rod) => (
                        <td key={rod.rod_id} className="px-4 py-3 align-top text-ocean-ink">
                          {row.renderCell(rod, rod.rod_id === baselineRod?.rod_id)}
                        </td>
                      ))}
                    </tr>
                  ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Compare Cards (<=600px, zero horizontal overflow) */}
      <div className="space-y-4 sm:hidden">
        <div className="rounded-xl border border-slate/25 bg-foam p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate">
            Pinned Baseline Rod
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {rods.map((rod) => {
              const isBase = rod.rod_id === baselineRod?.rod_id;
              return (
                <button
                  key={rod.rod_id}
                  type="button"
                  onClick={() => onBaselineChange(rod.rod_id)}
                  className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold ${
                    isBase
                      ? "bg-harbor-teal text-foam"
                      : "border border-slate/30 bg-parchment text-ocean-ink"
                  }`}
                >
                  {isBase ? "★ " : ""}
                  {rod.canonical_name}
                </button>
              );
            })}
          </div>
        </div>

        {groups.map((grp) => (
          <section
            key={grp}
            className="rounded-xl border border-slate/20 bg-foam p-4"
          >
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate">
              {grp}
            </h3>
            <div className="mt-3 space-y-4">
              {rows
                .filter((r) => r.group === grp)
                .map((row) => (
                  <div
                    key={row.label}
                    className="rounded-lg border border-slate/15 bg-parchment p-3"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate">
                      {row.label}
                    </p>
                    <div className="mt-2 space-y-2">
                      {rods.map((rod) => (
                        <div
                          key={rod.rod_id}
                          className="flex flex-col gap-1 border-t border-slate/10 pt-2 first:border-t-0 first:pt-0"
                        >
                          <span className="text-xs font-bold text-ocean-ink">
                            {rod.canonical_name}
                            {rod.rod_id === baselineRod?.rod_id ? " (Baseline)" : ""}
                          </span>
                          <div className="min-w-0 break-words">
                            {row.renderCell(rod, rod.rod_id === baselineRod?.rod_id)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
