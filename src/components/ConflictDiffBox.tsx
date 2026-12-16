"use client";

import React from "react";
import type { ConflictRecord } from "@/types";
import { useLanguage } from "@/hooks/useLanguage";

export function ConflictDiffBox({ conflict }: { conflict: ConflictRecord }) {
  const { t } = useLanguage();
  return (
    <section
      aria-label={`Source conflict ${conflict.conflict_id}`}
      className="rounded-2xl border border-coral/70 bg-foam p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-coral">
          <span>⚠</span>
          <span>
            {conflict.conflict_id} · {t("Lệch nguồn tin", "Source Conflict")}
          </span>
        </span>
        <span className="text-xs font-medium text-slate">
          {conflict.entity} · <span className="font-semibold">{conflict.field}</span>
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate/20 bg-parchment p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate">
            <span className="font-semibold text-ocean-ink">{t("Nguồn A", "Source A")}</span>
            <span className="metric-tabular font-mono">{conflict.source_a.date}</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate">{conflict.source_a.label}</p>
          <p className="mt-1.5 text-sm font-semibold text-ocean-ink">{conflict.source_a.value}</p>
          {conflict.source_a.url && (
            <a
              href={conflict.source_a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block text-xs font-medium text-harbor-teal underline"
            >
              {t("Xem nguồn", "Source link")}
            </a>
          )}
        </div>

        <div className="rounded-xl border border-harbor-teal/35 bg-parchment p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate">
            <span className="font-semibold text-ocean-ink">{t("Nguồn B", "Source B")}</span>
            <span className="metric-tabular font-mono">{conflict.source_b.date}</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate">{conflict.source_b.label}</p>
          <p className="mt-1.5 text-sm font-semibold text-ocean-ink">{conflict.source_b.value}</p>
          {conflict.source_b.url && (
            <a
              href={conflict.source_b.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block text-xs font-medium text-harbor-teal underline"
            >
              {t("Xem nguồn", "Source link")}
            </a>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-slate/15 bg-parchment/70 p-3 text-xs text-ocean-ink">
        <p>
          <span className="font-semibold">{t("Chốt hiển thị:", "Resolved Value:")}</span>{" "}
          <span className="font-mono font-semibold text-harbor-teal">
            {conflict.resolved_display_value}
          </span>{" "}
          — {conflict.resolution_rule}
        </p>
        <p className="mt-1 text-slate">
          <span className="font-semibold">{t("Tác động:", "Impact:")}</span>{" "}
          {conflict.impact_analysis}
        </p>
      </div>
    </section>
  );
}
