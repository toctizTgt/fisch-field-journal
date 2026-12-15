"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { RodRecord, ScoreMode } from "@/types";
import { CompareTable } from "./CompareTable";
import { useCompareTray, MAX_COMPARE_RODS } from "@/hooks/useCompareTray";

const VALID_MODES: ScoreMode[] = [
  "MANUAL_PC",
  "MANUAL_MOBILE",
  "AFK_PC",
  "AFK_MOBILE",
  "BOSS",
];

export function RodCompareClient({ allRods }: { allRods: RodRecord[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { selectedIds, setRodIds } = useCompareTray();
  const [pickerId, setPickerId] = useState("");

  const rodMap = useMemo(
    () => new Map(allRods.map((r) => [r.rod_id, r])),
    [allRods]
  );

  const urlRodsParam = searchParams.get("rods");
  const modeParam = (searchParams.get("mode") ?? "MANUAL_PC") as ScoreMode;
  const mode: ScoreMode = VALID_MODES.includes(modeParam)
    ? modeParam
    : "MANUAL_PC";

  const activeIds = useMemo(() => {
    if (urlRodsParam) {
      const parsed = urlRodsParam
        .split(",")
        .map((s) => s.trim())
        .filter((id) => rodMap.has(id));
      if (parsed.length > 0) {
        return Array.from(new Set(parsed)).slice(0, MAX_COMPARE_RODS);
      }
    }
    if (selectedIds.length >= 2) {
      return selectedIds.filter((id) => rodMap.has(id)).slice(0, MAX_COMPARE_RODS);
    }
    if (selectedIds.length === 1 && rodMap.has(selectedIds[0])) {
      const fallbackSecond =
        selectedIds[0] === "masterline_rod" ? "tryhard_rod" : "masterline_rod";
      return [selectedIds[0], fallbackSecond];
    }
    return ["masterline_rod", "tryhard_rod", "santas_wishkeeper"];
  }, [rodMap, selectedIds, urlRodsParam]);

  const baselineParam = searchParams.get("baseline") ?? activeIds[0];
  const baselineId = activeIds.includes(baselineParam)
    ? baselineParam
    : activeIds[0];

  // Keep localStorage compare tray synced when URL drives compare view
  useEffect(() => {
    if (urlRodsParam && activeIds.length > 0) {
      setRodIds(activeIds);
    }
  }, [activeIds, setRodIds, urlRodsParam]);

  const syncUrl = useCallback(
    (nextIds: string[], nextMode: ScoreMode, nextBaseline: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("rods", nextIds.join(","));
      params.set("mode", nextMode);
      params.set("baseline", nextBaseline);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      setRodIds(nextIds);
    },
    [pathname, router, searchParams, setRodIds]
  );

  const handleAddRod = () => {
    if (!pickerId || activeIds.includes(pickerId)) return;
    const next =
      activeIds.length >= MAX_COMPARE_RODS
        ? [...activeIds.slice(1), pickerId]
        : [...activeIds, pickerId];
    syncUrl(next, mode, baselineId);
    setPickerId("");
  };

  const handleRemoveRod = (id: string) => {
    if (activeIds.length <= 2) return;
    const next = activeIds.filter((x) => x !== id);
    const nextBase = baselineId === id ? next[0] : baselineId;
    syncUrl(next, mode, nextBase);
  };

  const comparedRods = activeIds
    .map((id) => rodMap.get(id))
    .filter((r): r is RodRecord => Boolean(r));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
            Side-by-Side Telemetry Matrix · 2 to 4 Rods
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
            Rod Comparison &amp; Baseline Delta Matrix
          </h1>
          <p className="mt-1 text-sm text-slate">
            Same snapshot (v2.14.2), identical units, signed deltas against your
            pinned baseline, and automatic Stacked Compare Cards on mobile.
          </p>
        </div>
      </div>

      {/* Add / Swap Rod Selector */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate/25 bg-foam p-4 sm:flex-row sm:items-center">
        <label htmlFor="compare-add-select" className="text-xs font-semibold uppercase tracking-wider text-slate">
          Add / Swap Rod ({comparedRods.length}/4):
        </label>
        <select
          id="compare-add-select"
          value={pickerId}
          onChange={(e) => setPickerId(e.target.value)}
          className="min-h-[44px] flex-1 rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
        >
          <option value="">Select any of 285 documented rods...</option>
          {allRods
            .filter((r) => !activeIds.includes(r.rod_id))
            .map((r) => (
              <option key={r.rod_id} value={r.rod_id}>
                {r.canonical_name} ({r.availability_state})
              </option>
            ))}
        </select>
        <button
          type="button"
          disabled={!pickerId}
          onClick={handleAddRod}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-harbor-teal px-5 py-2 text-sm font-semibold text-foam disabled:opacity-40"
        >
          + Add to Matrix
        </button>
      </div>

      <CompareTable
        rods={comparedRods}
        mode={mode}
        onModeChange={(nextMode) => syncUrl(activeIds, nextMode, baselineId)}
        baselineId={baselineId}
        onBaselineChange={(nextBase) => syncUrl(activeIds, mode, nextBase)}
        onRemoveRod={handleRemoveRod}
      />
    </div>
  );
}
