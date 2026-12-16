"use client";

import React from "react";
import Link from "next/link";
import type { RodRecord } from "@/types";
import { AvailabilityBadge, WishBadge } from "./badges";
import { formatMetricValue } from "./MetricTile";
import { useCompareTray } from "@/hooks/useCompareTray";
import { useLanguage } from "@/hooks/useLanguage";

export function RodCard({ rod }: { rod: RodRecord }) {
  const { isSelected, toggleRod } = useCompareTray();
  const { t } = useLanguage();
  const selected = isSelected(rod.rod_id);
  const acq = rod.acquisitions[0];
  const s = rod.stats_snapshot;

  const costText =
    acq && typeof acq.cost === "number"
      ? `${acq.cost.toLocaleString("en-US")} ${acq.currency}`
      : null;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate/20 bg-foam p-4 shadow-sm transition-colors duration-hover ease-harbor hover:border-harbor-teal/50">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AvailabilityBadge state={rod.availability_state} />
          {acq && typeof acq.level_gate === "number" && (
            <span className="rounded-full bg-parchment px-2.5 py-0.5 font-mono text-xs font-semibold text-slate">
              Lv {acq.level_gate}
            </span>
          )}
        </div>

        <div className="mt-3">
          <Link
            href={`/rods/${rod.rod_id}`}
            className="block font-display text-lg font-bold text-ocean-ink hover:text-harbor-teal"
          >
            {rod.canonical_name}
          </Link>
          {acq && (
            <p className="mt-1 break-words text-xs text-slate">
              {acq.location} · {acq.method}
              {costText ? ` · ${costText}` : ""}
            </p>
          )}
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate/15 bg-parchment p-3 text-xs">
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
            <dt className="text-slate">{t("Tải tối đa", "Max Weight")}</dt>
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

      <div className="mt-4 flex items-center gap-2 border-t border-slate/15 pt-3">
        <Link
          href={`/rods/${rod.rod_id}`}
          className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-xs font-semibold text-ocean-ink transition-colors duration-hover ease-harbor hover:border-harbor-teal hover:text-harbor-teal"
        >
          {t("Xem chi tiết", "Inspect Detail")}
        </Link>
        <button
          type="button"
          onClick={() => toggleRod(rod.rod_id)}
          aria-pressed={selected}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors duration-hover ease-harbor ${
            selected
              ? "border border-harbor-teal bg-harbor-teal text-foam"
              : "border border-harbor-teal/40 bg-foam text-harbor-teal hover:bg-harbor-teal/10"
          }`}
        >
          <span aria-hidden="true">{selected ? "✓" : "+"}</span>
          <span>{selected ? t("Đã chọn", "Comparing") : t("So sánh", "Compare")}</span>
        </button>
      </div>
    </article>
  );
}
