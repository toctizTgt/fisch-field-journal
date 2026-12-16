"use client";

import React from "react";
import { useLanguage } from "@/hooks/useLanguage";

export function ScoreBar({
  label,
  score,
  max = 10,
  subtitle,
  accent = "teal",
}: {
  label: string;
  score: number | null | undefined;
  max?: number;
  subtitle?: string;
  accent?: "teal" | "brass";
}) {
  const { t } = useLanguage();
  const hasScore = typeof score === "number" && Number.isFinite(score);
  const pct = hasScore ? Math.min(100, Math.max(0, (score / max) * 100)) : 0;
  const fillClass = accent === "brass" ? "bg-brass" : "bg-harbor-teal";

  return (
    <div className="rounded-xl border border-slate/20 bg-foam p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-ocean-ink">{label}</span>
        {hasScore ? (
          <span className="metric-tabular text-sm font-bold text-ocean-ink">
            {score.toFixed(2).replace(/\.00$/, ".0")} / {max}
          </span>
        ) : (
          <span className="text-xs text-slate">
            {t("Chưa đủ dữ liệu", "Not evaluated")}
          </span>
        )}
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-parchment"
        role="progressbar"
        aria-valuenow={hasScore ? score : undefined}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        {hasScore && (
          <div
            className={`h-full rounded-full transition-all duration-panel ease-harbor ${fillClass}`}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      {subtitle && <p className="mt-1.5 text-xs text-slate">{subtitle}</p>}
    </div>
  );
}
