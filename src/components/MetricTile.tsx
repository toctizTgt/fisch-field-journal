"use client";

import React from "react";
import type { MissingSentinel, SourcedMetric } from "@/types";
import { useLanguage } from "@/hooks/useLanguage";

const SENTINELS = new Set<string>([
  "UNKNOWN",
  "NOT_APPLICABLE",
  "NOT_PUBLISHED",
  "CONFLICTED",
]);

export function formatMetricValue(
  val: number | string | MissingSentinel,
  unit: string
): string {
  if (val === "UNKNOWN") return "—";
  if (typeof val === "string" && SENTINELS.has(val)) {
    return val;
  }
  if (val === "inf") {
    if (unit === "infkg" || unit === "kg") return "∞ kg";
    if (unit === "%") return "∞%";
    return "∞";
  }
  if (typeof val === "number") {
    if (val <= -900000 && unit === "%") {
      return "-∞%";
    }
    if (unit === "%") {
      return `${val.toLocaleString("en-US")}%`;
    }
    if (unit === "kg" || unit === "infkg") {
      return `${val.toLocaleString("en-US")} kg`;
    }
    if (unit === "decimal") {
      return val >= 0
        ? val.toFixed(2).replace(/\.?0+$/, (m) => (m.length === 3 ? ".00" : m))
        : val.toString();
    }
    return `${val.toLocaleString("en-US")}${unit ? ` ${unit}` : ""}`;
  }
  return String(val);
}

export function MetricTile({
  label,
  metric,
  showBaselineDelta = true,
  compact = false,
}: {
  label: string;
  metric: SourcedMetric<number | string>;
  showBaselineDelta?: boolean;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const isSentinel =
    typeof metric.value === "string" && SENTINELS.has(metric.value);
  const hasBaselineDiff =
    showBaselineDelta &&
    metric.baseline_input_value !== undefined &&
    metric.baseline_input_value !== metric.value;

  const isEst = metric.evidence_status === "UNVERIFIED_COMMUNITY_EST";

  return (
    <div
      className={`rounded-xl border border-slate/20 bg-foam ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate">{label}</span>
        {isEst && !isSentinel && (
          <span className="rounded-full border border-brass/45 bg-brass/15 px-2 py-0.5 text-[11px] font-medium text-ocean-ink">
            {t("Tham khảo", "Guide Est.")}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <span
          className={`metric-tabular font-bold ${
            compact ? "text-base" : "text-xl"
          } ${isSentinel ? "text-slate" : "text-ocean-ink"}`}
        >
          {formatMetricValue(metric.value, metric.unit)}
        </span>
      </div>
      {hasBaselineDiff && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-sea-glass/50 bg-sea-glass/15 px-2.5 py-1 font-mono text-xs text-ocean-ink metric-tabular">
          <span aria-hidden="true">Δ</span>
          <span>
            {t("Cũ", "Was")}{" "}
            {formatMetricValue(metric.baseline_input_value!, metric.unit)} →{" "}
            {formatMetricValue(metric.value, metric.unit)}
          </span>
        </div>
      )}
    </div>
  );
}
