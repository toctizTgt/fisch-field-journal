import React from "react";
import type { AvailabilityState } from "@/types";
import { evaluateFreshness } from "@/lib/freshness";
import { SNAPSHOT_FREEZE_ISO } from "@/lib/constants";

/** System State 1: Loading Skeleton matching table & card geometry */
export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading view" className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-20 animate-pulse rounded-xl border border-slate/15 bg-foam p-4"
        />
      ))}
    </div>
  );
}

/** System State 2: UNKNOWN / No Data ("Chưa có dữ liệu đủ tin cậy") */
export function UnknownDataNotice({
  missingFields,
  checkedAt,
  contextNote,
}: {
  missingFields: string[];
  checkedAt: string;
  contextNote?: string;
}) {
  if (missingFields.length === 0) return null;
  return (
    <div
      role="note"
      className="rounded-xl border border-slate/35 bg-parchment p-4 text-ocean-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <svg
            className="h-4 w-4 shrink-0 text-slate"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zm0 9.75a.88.88 0 110 1.75.88.88 0 010-1.75zm-.05-6.75c1.38 0 2.3.82 2.3 2.02 0 .9-.48 1.46-1.22 1.88-.43.25-.53.44-.53.85v.25H7.1v-.38c0-.76.33-1.2 1.04-1.61.48-.28.74-.56.74-.99 0-.47-.39-.77-.95-.77-.57 0-.96.32-1.03.85H5.5c.09-1.25 1.05-2.1 2.45-2.1z" />
          </svg>
          <span className="text-sm font-bold">
            Chưa có dữ liệu đủ tin cậy (Unextracted / Unknown Telemetry)
          </span>
        </div>
        <span className="metric-tabular font-mono text-xs text-slate">
          Checked: {checkedAt}
        </span>
      </div>
      <p className="mt-1.5 text-sm text-slate">
        Zero-fabrication policy: missing fields are preserved strictly as{" "}
        <code className="rounded bg-foam px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
          UNKNOWN
        </code>{" "}
        rather than coerced to 0.
        {contextNote ? ` ${contextNote}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {missingFields.map((field) => (
          <span
            key={field}
            className="rounded border border-slate/25 bg-foam px-2 py-0.5 font-mono text-xs text-slate"
          >
            Missing: {field}
          </span>
        ))}
      </div>
    </div>
  );
}

/** System State 4: Outdated Banner (>24h Event/Rotation, >7d Permanent) */
export function OutdatedBanner({
  availabilityState,
  checkedAt = SNAPSHOT_FREEZE_ISO,
  referenceNowIso,
}: {
  availabilityState: AvailabilityState;
  checkedAt?: string;
  referenceNowIso?: string;
}) {
  const effectiveNow = referenceNowIso ?? new Date().toISOString();
  const status = evaluateFreshness(availabilityState, checkedAt, effectiveNow);

  if (!status.outdated) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-coral bg-coral/15 px-4 py-3 text-sm text-ocean-ink"
    >
      <div className="flex items-center gap-2">
        <svg
          className="h-4 w-4 shrink-0 text-coral"
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8.75 4.75v3.19l2.28 1.32-.75 1.3-2.66-1.54A.75.75 0 017.25 8.37V4.75h1.5z" />
        </svg>
        <span className="font-semibold">Data may be outdated</span>
        <span className="text-slate">— {status.reason}</span>
      </div>
      <span className="metric-tabular font-mono text-xs text-slate">
        Snapshot checked {checkedAt}
      </span>
    </div>
  );
}

/** System State 5: Error Fallback Box with cached timestamp & retry */
export function ErrorFallbackBox({
  message,
  cachedTimestamp = SNAPSHOT_FREEZE_ISO,
  onRetry,
}: {
  message: string;
  cachedTimestamp?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border-2 border-coral bg-foam p-5 text-ocean-ink"
    >
      <p className="font-mono text-xs font-bold uppercase tracking-wider text-coral">
        Error Fallback · Cached Snapshot Active
      </p>
      <p className="mt-1 text-sm">{message}</p>
      <p className="mt-1 font-mono text-xs text-slate metric-tabular">
        Cached freeze: {cachedTimestamp}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex min-h-[44px] items-center rounded-lg bg-harbor-teal px-4 py-2 text-sm font-semibold text-foam hover:bg-ocean-ink"
        >
          Retry
        </button>
      )}
    </div>
  );
}

/** System State 6: Empty Search Recovery */
export function EmptyState({
  query,
  onReset,
  onQuickQuery,
}: {
  query?: string;
  onReset: () => void;
  onQuickQuery?: (q: string) => void;
}) {
  const suggestions = [
    "Santa",
    "Control -0.37",
    "Masterline",
    "North Pole",
    "Miraculous",
  ];

  return (
    <div className="rounded-xl border border-slate/25 bg-foam p-8 text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate">
        0 Matching Records
      </p>
      <h3 className="mt-1 font-display text-xl font-bold text-ocean-ink">
        No rods matched{query ? ` "${query}"` : " your active filters"}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate">
        Clear active filters or search by NPC, region, mutation, or exact stat
        token (including negative Control values).
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[44px] items-center rounded-lg bg-harbor-teal px-5 py-2.5 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
        >
          Reset All Filters
        </button>
      </div>
      {onQuickQuery && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-slate">Try:</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onQuickQuery(s)}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate/30 bg-parchment px-3 py-1.5 font-mono text-xs text-ocean-ink hover:border-harbor-teal"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
