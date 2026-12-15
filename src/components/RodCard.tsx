"use client";

import React from "react";
import Link from "next/link";
import type { RodRecord } from "@/types";
import { AvailabilityBadge, ConfidenceBadge, WishBadge } from "./badges";
import { formatMetricValue } from "./MetricTile";
import { useCompareTray } from "@/hooks/useCompareTray";

export function RodCard({ rod }: { rod: RodRecord }) {
  const { isSelected, toggleRod } = useCompareTray();
  const selected = isSelected(rod.rod_id);
  const acq = rod.acquisitions[0];
  const s = rod.stats_snapshot;

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate/20 bg-foam p-4 shadow-sm transition-colors duration-hover ease-harbor hover:border-harbor-teal/50">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <AvailabilityBadge state={rod.availability_state} />
          <ConfidenceBadge grade={s.luck.confidence_grade} />
        </div>

        <div className="mt-3 flex items-start gap-3">
          {/* Custom nautical rod silhouette icon (self-authored SVG, zero game assets) */}
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate/20 bg-parchment text-ocean-ink"
            aria-hidden="true"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 20L19 5c1.2-1.2 2.5-.5 2 1.2L18 14" strokeLinecap="round" />
              <circle cx="6.5" cy="17.5" r="1.8" />
              <path d="M19.5 5.5v7.5a2 2 0 01-4 0v-1" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <Link
              href={`/rods/${rod.rod_id}`}
              className="block font-display text-lg font-bold text-ocean-ink hover:text-harbor-teal"
            >
              {rod.canonical_name}
            </Link>
            {acq && (
              <p className="mt-0.5 break-words text-xs text-slate">
                {acq.method} · {acq.location}
                {typeof acq.level_gate === "number" ? ` · Lv ${acq.level_gate}` : ""}
              </p>
            )}
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate/15 bg-parchment p-2.5 text-xs">
          <div>
            <dt className="text-slate">Lure</dt>
            <dd className="metric-tabular mt-0.5 font-semibold text-ocean-ink">
              {formatMetricValue(s.lure_speed.value, s.lure_speed.unit)}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Luck</dt>
            <dd className="metric-tabular mt-0.5 font-semibold text-ocean-ink">
              {formatMetricValue(s.luck.value, s.luck.unit)}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Control</dt>
            <dd className="metric-tabular mt-0.5 font-semibold text-ocean-ink">
              {formatMetricValue(s.control.value, s.control.unit)}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Resil.</dt>
            <dd className="metric-tabular mt-0.5 font-semibold text-ocean-ink">
              {formatMetricValue(s.resilience.value, s.resilience.unit)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate">Max Weight</dt>
            <dd className="metric-tabular mt-0.5 truncate font-semibold text-ocean-ink">
              {formatMetricValue(s.max_weight.value, s.max_weight.unit)}
            </dd>
          </div>
        </dl>

        {rod.wish_eligibility === "CONFIRMED_BLACKLISTED" && (
          <div className="mt-2.5">
            <WishBadge eligibility={rod.wish_eligibility} />
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-2 border-t border-slate/15">
        <Link
          href={`/rods/${rod.rod_id}`}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm font-semibold text-ocean-ink transition-colors duration-hover ease-harbor hover:border-harbor-teal hover:text-harbor-teal"
        >
          Inspect Detail
        </Link>
        <button
          type="button"
          onClick={() => toggleRod(rod.rod_id)}
          aria-pressed={selected}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors duration-hover ease-harbor ${
            selected
              ? "border border-harbor-teal bg-harbor-teal text-foam"
              : "border border-harbor-teal/45 bg-foam text-harbor-teal hover:bg-harbor-teal/10"
          }`}
        >
          <span aria-hidden="true">{selected ? "✓" : "+"}</span>
          <span>{selected ? "Comparing" : "Compare"}</span>
        </button>
      </div>
    </article>
  );
}
