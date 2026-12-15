import React from "react";
import type { MissingSentinel, SourcedMetric } from "@/types";
import { ConfidenceBadge } from "./badges";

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
  if (typeof val === "string" && SENTINELS.has(val)) {
    return val;
  }
  if (val === "inf") {
    return unit === "infkg" || unit === "kg" ? "∞ kg" : "∞";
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
      return val >= 0 ? val.toFixed(2).replace(/\.?0+$/, (m) => (m.length === 3 ? ".00" : m)) : val.toString();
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
        <span className="text-xs font-medium uppercase tracking-wider text-slate">
          {label}
        </span>
        {!compact && <ConfidenceBadge grade={metric.confidence_grade} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <span
          className={`metric-tabular font-bold ${
            compact ? "text-base" : "text-xl"
          } ${isSentinel ? "text-slate" : "text-ocean-ink"}`}
        >
          {formatMetricValue(metric.value, metric.unit)}
        </span>
        {isEst && !isSentinel && (
          <span className="rounded border border-brass/50 bg-brass/15 px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
            Est.
          </span>
        )}
      </div>
      {hasBaselineDiff && (
        <div className="mt-2 flex items-center gap-1.5 rounded border border-sea-glass/60 bg-sea-glass/15 px-2 py-1 font-mono text-xs text-ocean-ink metric-tabular">
          <span aria-hidden="true">Δ</span>
          <span>
            Baseline {formatMetricValue(metric.baseline_input_value!, metric.unit)}{" "}
            → {formatMetricValue(metric.value, metric.unit)}
          </span>
        </div>
      )}
    </div>
  );
}
