"use client";

import React from "react";
import Link from "next/link";
import type { RodRecord, ScoreMode } from "@/types";
import { useLanguage } from "@/hooks/useLanguage";
import { MODE_LABELS } from "@/lib/i18n";
import { AvailabilityBadge, EvidenceBadge, WishBadge } from "./badges";
import { formatMetricValue } from "./MetricTile";
import { computeOutcomeTreeHourlyNet } from "@/lib/economy";

const MODES: ScoreMode[] = [
  "MANUAL_PC",
  "MANUAL_MOBILE",
  "AFK_PC",
  "AFK_MOBILE",
  "BOSS",
];

function numericVal(v: unknown): number | null {
  if (v === "inf") return Number.POSITIVE_INFINITY;
  if (typeof v === "number") {
    if (v <= -900000) return Number.NEGATIVE_INFINITY;
    if (Number.isFinite(v)) return v;
  }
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
        {current > 0 ? "▲ +∞" : "▼ -∞"}
      </span>
    );
  }
  if (!Number.isFinite(baseline)) {
    return (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded border border-coral/60 bg-coral/10 px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
        {baseline > 0 ? "▼ -∞" : "▲ +∞"}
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
    (m) => typeof m.probability === "number" && typeof m.multiplier === "number"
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
  const { lang, t } = useLanguage();
  const baselineRod = rods.find((r) => r.rod_id === baselineId) ?? rods[0];
  const economies = new Map(rods.map((r) => [r.rod_id, estimateRodBaseEconomy(r)]));
  const baseEcon = baselineRod ? economies.get(baselineRod.rod_id) : null;

  interface CompareRow {
    group: string;
    label: string;
    renderCell: (rod: RodRecord, isBase: boolean) => React.ReactNode;
  }

  const grpStats = t("1. Chỉ số gốc (So sánh chênh lệch)", "1. Verified Base Stats");
  const grpAcq = t("2. Điều kiện mở khóa & Wish", "2. Acquisition & Santa's Wish");
  const grpScores = t("3. Điểm đánh giá & Thu nhập", "3. Role Scores & Base Economy");
  const grpMech = t("4. Nội tại, Mutation & Giới hạn", "4. Passives, Mutations & Caps");

  const rows: CompareRow[] = [
    // 1. Verified Base Stats
    {
      group: grpStats,
      label: "Lure Speed",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(r.stats_snapshot.lure_speed.value, r.stats_snapshot.lure_speed.unit)}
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
      group: grpStats,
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
      group: grpStats,
      label: "Control",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(r.stats_snapshot.control.value, r.stats_snapshot.control.unit)}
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
      group: grpStats,
      label: "Resilience",
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(r.stats_snapshot.resilience.value, r.stats_snapshot.resilience.unit)}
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
      group: grpStats,
      label: t("Tải tối đa (Max Kg)", "Max Weight"),
      renderCell: (r, isBase) => (
        <span className="metric-tabular font-mono text-sm">
          {formatMetricValue(r.stats_snapshot.max_weight.value, r.stats_snapshot.max_weight.unit)}
          {!isBase && (
            <DeltaPill
              current={numericVal(r.stats_snapshot.max_weight.value)}
              baseline={numericVal(baselineRod?.stats_snapshot.max_weight.value)}
            />
          )}
        </span>
      ),
    },
    // 2. Acquisition
    {
      group: grpAcq,
      label: t("Trạng thái", "Availability"),
      renderCell: (r) => <AvailabilityBadge state={r.availability_state} />,
    },
    {
      group: grpAcq,
      label: t("Cách lấy & Vị trí", "Method & Location"),
      renderCell: (r) => {
        const a = r.acquisitions[0];
        return a ? (
          <span className="text-xs leading-relaxed">
            <strong className="font-semibold text-ocean-ink">{a.method}</strong> · {a.location}
          </span>
        ) : (
          <span className="text-xs text-slate">—</span>
        );
      },
    },
    {
      group: grpAcq,
      label: t("Giá & Cấp độ", "Price & Level"),
      renderCell: (r) => {
        const a = r.acquisitions[0];
        if (!a) return "—";
        const costStr =
          typeof a.cost === "number"
            ? `${a.cost.toLocaleString("en-US")} ${a.currency}`
            : a.cost === "NOT_APPLICABLE"
            ? t("Miễn phí / Quest", "Quest / Free")
            : "—";
        const lvlStr =
          typeof a.level_gate === "number" ? `Lv ${a.level_gate}` : t("Không yêu cầu", "No Lv gate");
        return (
          <span className="metric-tabular font-mono text-xs">
            {costStr} · {lvlStr}
          </span>
        );
      },
    },
    {
      group: grpAcq,
      label: "Santa's Wish",
      renderCell: (r) => <WishBadge eligibility={r.wish_eligibility} />,
    },
    // 3. Scores & Economy
    {
      group: grpScores,
      label: `${t("Chế độ:", "Mode:")} ${MODE_LABELS[mode][lang]}`,
      renderCell: (r, isBase) => {
        const val = getModePrimaryScore(r, mode);
        const bVal = baselineRod ? getModePrimaryScore(baselineRod, mode) : null;
        return val !== null ? (
          <span className="metric-tabular font-mono text-sm font-bold">
            {val.toFixed(2)}
            {!isBase && <DeltaPill current={val} baseline={bVal} />}
          </span>
        ) : (
          <span className="text-xs text-slate">{t("Chưa chấm", "Not rated")}</span>
        );
      },
    },
    {
      group: grpScores,
      label: t("Lãi gốc ước tính (chưa Enchant)", "Base Net C$/h (Unenchanted)"),
      renderCell: (r, isBase) => {
        const ec = economies.get(r.rod_id);
        if (!ec || ec.netPerHour === null) {
          return <span className="text-xs text-slate">{t("Thiếu dữ liệu", "Insufficient data")}</span>;
        }
        return (
          <div className="metric-tabular font-mono text-sm">
            <span className="font-semibold">{ec.netPerHour.toLocaleString("en-US")} C$/h</span>
            {!isBase && (
              <DeltaPill current={ec.netPerHour} baseline={baseEcon?.netPerHour ?? null} />
            )}
          </div>
        );
      },
    },
    {
      group: grpScores,
      label: t("Độ tin cậy Wiki", "Wiki Verification"),
      renderCell: (r) => <EvidenceBadge status={r.stats_snapshot.luck.evidence_status} />,
    },
    // 4. Mechanics & Mutations
    {
      group: grpMech,
      label: t("Nội tại chính", "Passives"),
      renderCell: (r) =>
        r.mechanic_claims.length > 0 ? (
          <ul className="space-y-1 text-xs leading-relaxed">
            {r.mechanic_claims.map((m) => (
              <li key={m.id}>• {m.summary}</li>
            ))}
          </ul>
        ) : (
          <span className="text-xs text-slate">{t("Không có", "None")}</span>
        ),
    },
    {
      group: grpMech,
      label: t("Mutation & Giới hạn cứng", "Mutations & Caps"),
      renderCell: (r) => (
        <div className="space-y-1.5 text-xs">
          {r.mutations.length > 0 ? (
            <p>
              {r.mutations
                .map((m) => `${m.mutation_name} (${typeof m.multiplier === "number" ? `${m.multiplier}×` : m.multiplier})`)
                .join(", ")}
            </p>
          ) : (
            <p className="text-slate">{t("Không có", "None")}</p>
          )}
          {r.stats_snapshot.caps?.notes && (
            <p className="rounded-lg border border-coral/60 bg-coral/10 px-2.5 py-1 text-ocean-ink">
              ⚠ {r.stats_snapshot.caps.notes}
            </p>
          )}
        </div>
      ),
    },
  ];

  const groups = Array.from(new Set(rows.map((r) => r.group)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate/20 bg-foam p-3.5">
        <span className="text-xs font-semibold text-slate">
          {t("Chế độ chấm điểm:", "Score Mode:")}
        </span>
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {MODES.map((mId) => {
            const active = mode === mId;
            return (
              <button
                key={mId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(mId)}
                className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
                }`}
              >
                {MODE_LABELS[mId][lang]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-slate/20 bg-foam shadow-sm sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate/20 bg-abyss text-foam">
              <th className="sticky left-0 z-10 min-w-[180px] bg-abyss px-4 py-3 text-xs font-semibold text-sea-glass">
                {t("Tiêu chí so sánh", "Dimension")}
              </th>
              {rods.map((rod) => {
                const isBase = rod.rod_id === baselineRod?.rod_id;
                return (
                  <th key={rod.rod_id} className="min-w-[210px] px-4 py-3 align-top">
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
                          className="min-h-[30px] min-w-[30px] rounded-lg border border-foam/25 px-1.5 text-xs text-foam hover:border-coral hover:text-coral"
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
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium ${
                          isBase
                            ? "bg-sea-glass font-bold text-abyss"
                            : "border border-foam/30 text-foam hover:border-sea-glass"
                        }`}
                      >
                        {isBase
                          ? t("★ Đang làm mốc", "★ Baseline")
                          : t("Đặt làm mốc", "Set Baseline")}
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
                <tr className="border-y border-slate/15 bg-parchment">
                  <td colSpan={rods.length + 1} className="px-4 py-2 text-xs font-bold text-harbor-teal">
                    {grp}
                  </td>
                </tr>
                {rows
                  .filter((r) => r.group === grp)
                  .map((row, idx) => (
                    <tr
                      key={row.label}
                      className={`border-b border-slate/15 ${idx % 2 === 0 ? "bg-foam" : "bg-parchment/50"}`}
                    >
                      <th className="sticky left-0 z-10 bg-inherit px-4 py-3 text-xs font-semibold text-slate">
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

      {/* Mobile Stacked Cards */}
      <div className="space-y-4 sm:hidden">
        <div className="rounded-2xl border border-slate/20 bg-foam p-3.5">
          <p className="text-xs font-semibold text-slate">
            {t("Chọn cây làm mốc so sánh:", "Baseline Rod:")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {rods.map((rod) => {
              const isBase = rod.rod_id === baselineRod?.rod_id;
              return (
                <button
                  key={rod.rod_id}
                  type="button"
                  onClick={() => onBaselineChange(rod.rod_id)}
                  className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    isBase
                      ? "bg-harbor-teal text-foam"
                      : "border border-slate/25 bg-parchment text-ocean-ink"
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
          <section key={grp} className="rounded-2xl border border-slate/20 bg-foam p-4">
            <h3 className="text-xs font-bold text-harbor-teal">{grp}</h3>
            <div className="mt-3 space-y-3">
              {rows
                .filter((r) => r.group === grp)
                .map((row) => (
                  <div key={row.label} className="rounded-xl border border-slate/15 bg-parchment p-3">
                    <p className="text-xs font-semibold text-slate">{row.label}</p>
                    <div className="mt-2 space-y-2">
                      {rods.map((rod) => (
                        <div
                          key={rod.rod_id}
                          className="flex flex-col gap-1 border-t border-slate/10 pt-2 first:border-t-0 first:pt-0"
                        >
                          <span className="text-xs font-bold text-ocean-ink">
                            {rod.canonical_name}
                            {rod.rod_id === baselineRod?.rod_id ? t(" (Mốc)", " (Baseline)") : ""}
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
