"use client";

import { SNAPSHOT_FREEZE_DISPLAY, SNAPSHOT_VERSION } from "@/lib/constants";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div
        role="alert"
        className="rounded-xl border-2 border-coral bg-foam p-6 text-ocean-ink shadow-sm"
      >
        <div className="flex items-center gap-2 text-coral">
          <svg
            className="h-5 w-5 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 9a1 1 0 100-2 1 1 0 000 2z"
              clipRule="evenodd"
            />
          </svg>
          <span className="font-mono text-xs font-semibold uppercase tracking-wider">
            Telemetry Render Error — Cached Snapshot Preserved
          </span>
        </div>
        <h2 className="mt-2 font-display text-xl font-bold">
          Unable to render current journal view
        </h2>
        <p className="mt-2 text-sm text-slate">
          Cached Immutable Snapshot:{" "}
          <span className="metric-tabular font-semibold text-ocean-ink">
            v{SNAPSHOT_VERSION} ({SNAPSHOT_FREEZE_DISPLAY})
          </span>
        </p>
        {error?.message && (
          <p className="mt-2 rounded border border-slate/20 bg-parchment px-3 py-2 font-mono text-xs text-slate">
            {error.message}
          </p>
        )}
        <div className="mt-5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[44px] items-center rounded-lg bg-harbor-teal px-5 py-2.5 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
          >
            Retry View
          </button>
        </div>
      </div>
    </div>
  );
}
