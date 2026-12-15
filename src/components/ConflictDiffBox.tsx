import React from "react";
import type { ConflictRecord } from "@/types";

export function ConflictDiffBox({ conflict }: { conflict: ConflictRecord }) {
  return (
    <section
      aria-label={`Source conflict ${conflict.conflict_id}`}
      className="rounded-xl border-2 border-coral bg-foam p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <svg
            className="h-4 w-4 shrink-0 text-coral"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M7.13 2.02a1 1 0 011.74 0l5.86 10.48A1 1 0 0113.86 14H2.14a1 1 0 01-.87-1.5L7.13 2.02zM8 5.5a.75.75 0 00-.75.75v2.75a.75.75 0 001.5 0V6.25A.75.75 0 008 5.5zm0 6.5a.88.88 0 100-1.75.88.88 0 000 1.75z" />
          </svg>
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-coral">
            {conflict.conflict_id} · Source Conflict
          </span>
        </div>
        <span className="font-mono text-xs text-slate">
          {conflict.entity} · <span className="font-semibold">{conflict.field}</span>
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-slate/25 bg-parchment p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate">
            <span className="font-semibold text-ocean-ink">Source A</span>
            <span className="metric-tabular font-mono">{conflict.source_a.date}</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate">
            {conflict.source_a.label}
          </p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ocean-ink">
            {conflict.source_a.value}
          </p>
          {conflict.source_a.url && (
            <a
              href={conflict.source_a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block break-all font-mono text-xs text-harbor-teal underline"
            >
              Source link
            </a>
          )}
        </div>

        <div className="rounded-lg border border-harbor-teal/40 bg-parchment p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate">
            <span className="font-semibold text-ocean-ink">Source B</span>
            <span className="metric-tabular font-mono">{conflict.source_b.date}</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate">
            {conflict.source_b.label}
          </p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-ocean-ink">
            {conflict.source_b.value}
          </p>
          {conflict.source_b.url && (
            <a
              href={conflict.source_b.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block break-all font-mono text-xs text-harbor-teal underline"
            >
              Source link
            </a>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-slate/20 bg-parchment/70 p-3 text-xs text-ocean-ink">
        <p>
          <span className="font-semibold">Journal Resolution:</span>{" "}
          <span className="font-mono font-semibold text-harbor-teal">
            {conflict.resolved_display_value}
          </span>{" "}
          — {conflict.resolution_rule}
        </p>
        <p className="mt-1 text-slate">
          <span className="font-semibold">Impact:</span> {conflict.impact_analysis}
        </p>
      </div>
    </section>
  );
}
