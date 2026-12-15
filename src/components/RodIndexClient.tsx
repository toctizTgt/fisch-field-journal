"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { AvailabilityState, RodCohort, RodRecord } from "@/types";
import {
  createSearchIndex,
  searchAndFilterIndexedRods,
  type MetaRoleFilter,
  type RodSearchFilters,
  type RodSortKey,
} from "@/lib/search";
import { ALL_AVAILABILITY_STATES } from "@/lib/availability";
import { AvailabilityBadge, ConfidenceBadge } from "./badges";
import { formatMetricValue } from "./MetricTile";
import { FilterChip } from "./FilterChip";
import { RodCard } from "./RodCard";
import { EmptyState, OutdatedBanner } from "./SystemStates";
import { useCompareTray } from "@/hooks/useCompareTray";

const columnHelper = createColumnHelper<RodRecord>();

function parseOptNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

const SORT_OPTIONS: Array<{ value: RodSortKey; label: string }> = [
  { value: "progression_asc", label: "Progression & Stage (Default)" },
  { value: "name_asc", label: "Canonical Name (A → Z)" },
  { value: "omi_desc", label: "Overall Meta Index (PC)" },
  { value: "boss_desc", label: "Boss Hunt Score" },
  { value: "control_desc", label: "Control (Widest Bar)" },
  { value: "wish_desc", label: "Santa's WishValue" },
  { value: "luck_desc", label: "Base Luck % (Opt-in)" },
];

const COHORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Cohorts" },
  { value: "ACTIVE_PERMANENT", label: "Active Permanent" },
  { value: "LIVE_EVENT", label: "Live Event (Fischmas 3 / UMV)" },
  { value: "ROTATION_CODE", label: "Rotation / Code" },
  { value: "archive", label: "Historical Archive (Retired)" },
  { value: "NEEDS_REVIEW", label: "Needs Review" },
];

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Any Meta Role" },
  { value: "BOSS", label: "Boss Hunt (-85% to -90%)" },
  { value: "MONEY", label: "Max Net C$/h" },
  { value: "EVENT", label: "Fischmas 3 Event" },
  { value: "AFK", label: "AFK / Low-Input" },
  { value: "XP", label: "XP / Leveling" },
  { value: "AESTHETICS", label: "Anti-Slop Aesthetics" },
  { value: "WISH", label: "Santa's Wish Candidate" },
];

export function RodIndexClient({ rods }: { rods: RodRecord[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSelected, toggleRod } = useCompareTray();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(true);

  const index = useMemo(() => createSearchIndex(rods), [rods]);

  // Read all 13 filters + query + sort + pagination from URL
  const q = searchParams.get("q") ?? "";
  const stateParam = searchParams.get("state") ?? "";
  const cohortParam = searchParams.get("cohort") ?? "";
  const maxLevel = parseOptNumber(searchParams.get("maxLevel"));
  const loc = searchParams.get("loc") ?? "";
  const npc = searchParams.get("npc") ?? "";
  const method = searchParams.get("method") ?? "";
  const maxPrice = parseOptNumber(searchParams.get("maxPrice"));
  const minLuck = parseOptNumber(searchParams.get("minLuck"));
  const minControl = parseOptNumber(searchParams.get("minControl"));
  const maxControl = parseOptNumber(searchParams.get("maxControl"));
  const minRes = parseOptNumber(searchParams.get("minRes"));
  const minLure = parseOptNumber(searchParams.get("minLure"));
  const minWeight = parseOptNumber(searchParams.get("minWeight"));
  const roleParam = (searchParams.get("role") ?? "") as MetaRoleFilter | "";
  const sortParam = (searchParams.get("sort") ?? "progression_asc") as RodSortKey;
  const pageParam = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const viewMode = searchParams.get("view") === "virtual" ? "virtual" : "paged";
  const includeOwnedOnly = searchParams.get("includeOwnedOnly") === "1";
  const asOfParam = searchParams.get("asOf") ?? undefined;

  const selectedStates = useMemo(() => {
    if (!stateParam) return [] as AvailabilityState[];
    return stateParam
      .split(",")
      .map((s) => s.trim() as AvailabilityState)
      .filter((s) => ALL_AVAILABILITY_STATES.includes(s));
  }, [stateParam]);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v === null || v === "") {
          next.delete(k);
        } else {
          next.set(k, v);
        }
      }
      if (!("page" in updates)) {
        next.delete("page");
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const resetAllFilters = useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const filters: RodSearchFilters = useMemo(() => {
    const f: RodSearchFilters = { includeOwnedOnly };
    if (selectedStates.length > 0) {
      f.availabilityStates = selectedStates;
    }
    if (cohortParam === "archive") {
      f.availabilityStates = selectedStates.length > 0 ? selectedStates : ["UNOBTAINABLE"];
    } else if (cohortParam) {
      f.cohorts = [cohortParam as RodCohort];
    }
    if (maxLevel !== undefined) f.maxLevelGate = maxLevel;
    if (loc) f.location = loc;
    if (npc) f.npc = npc;
    if (method) f.acquisitionMethod = method;
    if (maxPrice !== undefined) f.maxPrice = maxPrice;
    if (minLuck !== undefined) f.minLuck = minLuck;
    if (minControl !== undefined) f.minControl = minControl;
    if (maxControl !== undefined) f.maxControl = maxControl;
    if (minRes !== undefined) f.minResilience = minRes;
    if (minLure !== undefined) f.minLureSpeed = minLure;
    if (minWeight !== undefined) f.minMaxWeight = minWeight;
    if (roleParam) f.metaRole = roleParam;
    return f;
  }, [
    cohortParam,
    includeOwnedOnly,
    loc,
    maxControl,
    maxLevel,
    maxPrice,
    method,
    minControl,
    minLuck,
    minLure,
    minRes,
    minWeight,
    npc,
    roleParam,
    selectedStates,
  ]);

  const searchResult = useMemo(
    () =>
      searchAndFilterIndexedRods(index, q, filters, sortParam, {
        page: viewMode === "virtual" ? 1 : pageParam,
        pageSize: viewMode === "virtual" ? 500 : 25,
      }),
    [filters, index, pageParam, q, sortParam, viewMode]
  );

  const toggleAvailabilityState = useCallback(
    (st: AvailabilityState) => {
      const exists = selectedStates.includes(st);
      const next = exists
        ? selectedStates.filter((x) => x !== st)
        : [...selectedStates, st];
      updateParams({ state: next.length > 0 ? next.join(",") : null });
    },
    [selectedStates, updateParams]
  );

  // Active filter chips for visual clarity & 1-tap removal
  const activeChips: Array<{ label: string; clear: () => void }> = [];
  if (q) activeChips.push({ label: `Query: "${q}"`, clear: () => updateParams({ q: null }) });
  if (selectedStates.length > 0)
    activeChips.push({
      label: `States: ${selectedStates.join(", ")}`,
      clear: () => updateParams({ state: null }),
    });
  if (cohortParam)
    activeChips.push({
      label: `Cohort: ${cohortParam}`,
      clear: () => updateParams({ cohort: null }),
    });
  if (maxLevel !== undefined)
    activeChips.push({
      label: `Max Lv ≤ ${maxLevel}`,
      clear: () => updateParams({ maxLevel: null }),
    });
  if (loc) activeChips.push({ label: `Location: ${loc}`, clear: () => updateParams({ loc: null }) });
  if (npc) activeChips.push({ label: `NPC: ${npc}`, clear: () => updateParams({ npc: null }) });
  if (method)
    activeChips.push({ label: `Method: ${method}`, clear: () => updateParams({ method: null }) });
  if (maxPrice !== undefined)
    activeChips.push({
      label: `Price ≤ ${maxPrice.toLocaleString("en-US")}`,
      clear: () => updateParams({ maxPrice: null }),
    });
  if (minLuck !== undefined)
    activeChips.push({
      label: `Luck ≥ ${minLuck}%`,
      clear: () => updateParams({ minLuck: null }),
    });
  if (minControl !== undefined)
    activeChips.push({
      label: `Control ≥ ${minControl}`,
      clear: () => updateParams({ minControl: null }),
    });
  if (maxControl !== undefined)
    activeChips.push({
      label: `Control ≤ ${maxControl}`,
      clear: () => updateParams({ maxControl: null }),
    });
  if (minRes !== undefined)
    activeChips.push({
      label: `Resilience ≥ ${minRes}%`,
      clear: () => updateParams({ minRes: null }),
    });
  if (minLure !== undefined)
    activeChips.push({
      label: `Lure ≥ ${minLure}%`,
      clear: () => updateParams({ minLure: null }),
    });
  if (minWeight !== undefined)
    activeChips.push({
      label: `Max Kg ≥ ${minWeight.toLocaleString("en-US")}`,
      clear: () => updateParams({ minWeight: null }),
    });
  if (roleParam)
    activeChips.push({
      label: `Role: ${roleParam}`,
      clear: () => updateParams({ role: null }),
    });
  if (includeOwnedOnly)
    activeChips.push({
      label: "Incl. Owned/Exclusive",
      clear: () => updateParams({ includeOwnedOnly: null }),
    });

  // TanStack Table columns
  const columns = useMemo(
    () => [
      columnHelper.accessor("canonical_name", {
        header: "Rod Name",
        cell: (info) => {
          const rod = info.row.original;
          return (
            <div>
              <Link
                href={`/rods/${rod.rod_id}`}
                className="font-display text-sm font-bold text-ocean-ink hover:text-harbor-teal"
              >
                {info.getValue()}
              </Link>
              {rod.baseline_group && (
                <span className="ml-1.5 rounded bg-parchment px-1.5 py-0.5 font-mono text-xs text-slate">
                  Anchor {rod.baseline_group}
                </span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("availability_state", {
        header: "Availability",
        cell: (info) => <AvailabilityBadge state={info.getValue()} />,
      }),
      columnHelper.display({
        id: "acquisition",
        header: "Method · Location · Gate",
        cell: (info) => {
          const a = info.row.original.acquisitions[0];
          if (!a) return <span className="font-mono text-xs text-slate">UNKNOWN</span>;
          const costStr =
            typeof a.cost === "number"
              ? a.cost === 0
                ? "Free"
                : `${a.cost.toLocaleString("en-US")} ${a.currency}`
              : String(a.cost);
          return (
            <div className="max-w-[230px] text-xs text-slate">
              <span className="font-semibold text-ocean-ink">{a.method}</span> ·{" "}
              {a.location}
              <div className="metric-tabular font-mono">
                {costStr}
                {typeof a.level_gate === "number" ? ` · Lv ${a.level_gate}` : ""}
              </div>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: "lure",
        header: "Lure",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.lure_speed;
          return (
            <span className="metric-tabular font-mono text-xs font-semibold">
              {formatMetricValue(m.value, m.unit)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "luck",
        header: "Luck",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.luck;
          return (
            <span className="metric-tabular font-mono text-xs font-semibold">
              {formatMetricValue(m.value, m.unit)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "control",
        header: "Control",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.control;
          const neg = typeof m.value === "number" && m.value < 0;
          return (
            <span
              className={`metric-tabular font-mono text-xs font-semibold ${
                neg ? "text-coral" : "text-ocean-ink"
              }`}
            >
              {formatMetricValue(m.value, m.unit)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "resilience",
        header: "Resil.",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.resilience;
          return (
            <span className="metric-tabular font-mono text-xs font-semibold">
              {formatMetricValue(m.value, m.unit)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "max_weight",
        header: "Max Kg",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.max_weight;
          return (
            <span className="metric-tabular font-mono text-xs font-semibold">
              {formatMetricValue(m.value, m.unit)}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "grade",
        header: "Grade",
        cell: (info) => (
          <ConfidenceBadge
            grade={info.row.original.stats_snapshot.luck.confidence_grade}
          />
        ),
      }),
      columnHelper.display({
        id: "compare",
        header: "Compare",
        cell: (info) => {
          const rod = info.row.original;
          const sel = isSelected(rod.rod_id);
          return (
            <button
              type="button"
              onClick={() => toggleRod(rod.rod_id)}
              aria-pressed={sel}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-hover ease-harbor ${
                sel
                  ? "bg-harbor-teal text-foam"
                  : "border border-harbor-teal/45 bg-parchment text-harbor-teal hover:bg-harbor-teal/10"
              }`}
            >
              {sel ? "✓ Added" : "+ Compare"}
            </button>
          );
        },
      }),
    ],
    [isSelected, toggleRod]
  );

  const table = useReactTable({
    data: searchResult.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const virtualParentRef = useRef<HTMLDivElement>(null);
  const tableRows = table.getRowModel().rows;
  const rowVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => virtualParentRef.current,
    estimateSize: () => 64,
    overscan: 8,
  });

  const startIndex =
    searchResult.total === 0
      ? 0
      : (searchResult.page - 1) * searchResult.pageSize + 1;
  const endIndex = Math.min(
    searchResult.total,
    (searchResult.page - 1) * searchResult.pageSize + searchResult.items.length
  );

  const filterFormControls = (
    <div className="space-y-4">
      {/* 1. Availability (9 states) */}
      <div>
        <span className="block text-xs font-bold uppercase tracking-wider text-slate">
          1. Availability State (9 States)
        </span>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ALL_AVAILABILITY_STATES.map((st) => {
            const active = selectedStates.includes(st);
            return (
              <button
                key={st}
                type="button"
                onClick={() => toggleAvailabilityState(st)}
                aria-pressed={active}
                className={`min-h-[38px] rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                  active
                    ? "border-harbor-teal bg-harbor-teal font-semibold text-foam"
                    : "border-slate/30 bg-parchment text-ocean-ink hover:border-harbor-teal"
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid of Filters 2..13 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-xs font-semibold text-slate">
          2. Cohort / Archive
          <select
            value={cohortParam}
            onChange={(e) => updateParams({ cohort: e.target.value || null })}
            className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          >
            {COHORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-slate">
          3. Max Level Gate
          <input
            type="number"
            value={maxLevel ?? ""}
            placeholder="e.g. 500"
            onChange={(e) => updateParams({ maxLevel: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          4. Location / Region
          <input
            type="text"
            value={loc}
            placeholder="e.g. North Pole, Atlantis"
            onChange={(e) => updateParams({ loc: e.target.value || null })}
            className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          5. NPC / Giver
          <input
            type="text"
            value={npc}
            placeholder="e.g. Santa, Merlin"
            onChange={(e) => updateParams({ npc: e.target.value || null })}
            className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          6. Acquisition Method
          <input
            type="text"
            value={method}
            placeholder="e.g. Shop, Craft, Quest"
            onChange={(e) => updateParams({ method: e.target.value || null })}
            className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          7. Max Price (C$ / Peppermints)
          <input
            type="number"
            value={maxPrice ?? ""}
            placeholder="e.g. 5000000"
            onChange={(e) => updateParams({ maxPrice: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          8. Min Luck (%)
          <input
            type="number"
            value={minLuck ?? ""}
            placeholder="e.g. 200"
            onChange={(e) => updateParams({ minLuck: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-slate">
            9a. Min Ctrl
            <input
              type="number"
              step="0.01"
              value={minControl ?? ""}
              placeholder="-0.40"
              onChange={(e) => updateParams({ minControl: e.target.value || null })}
              className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-2.5 py-2 text-sm text-ocean-ink"
            />
          </label>
          <label className="block text-xs font-semibold text-slate">
            9b. Max Ctrl
            <input
              type="number"
              step="0.01"
              value={maxControl ?? ""}
              placeholder="0.70"
              onChange={(e) => updateParams({ maxControl: e.target.value || null })}
              className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-2.5 py-2 text-sm text-ocean-ink"
            />
          </label>
        </div>

        <label className="block text-xs font-semibold text-slate">
          10. Min Resilience (%)
          <input
            type="number"
            value={minRes ?? ""}
            placeholder="e.g. 20 or -500"
            onChange={(e) => updateParams({ minRes: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          11. Min Lure Speed (%)
          <input
            type="number"
            value={minLure ?? ""}
            placeholder="e.g. 95"
            onChange={(e) => updateParams({ minLure: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          12. Min Max Weight (kg)
          <input
            type="number"
            value={minWeight ?? ""}
            placeholder="e.g. 100000"
            onChange={(e) => updateParams({ minWeight: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          13. Meta Role Benchmark
          <select
            value={roleParam}
            onChange={(e) => updateParams({ role: e.target.value || null })}
            className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
          >
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate/15">
        <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-ocean-ink">
          <input
            type="checkbox"
            checked={includeOwnedOnly}
            onChange={(e) =>
              updateParams({ includeOwnedOnly: e.target.checked ? "1" : null })
            }
            className="h-4 w-4 accent-harbor-teal"
          />
          <span>Include Owned-Only / Merch / Staff Rods (5)</span>
        </label>

        <button
          type="button"
          onClick={resetAllFilters}
          className="min-h-[44px] rounded-lg border border-slate/30 bg-parchment px-4 py-2 text-xs font-semibold text-ocean-ink hover:border-coral"
        >
          Clear All 13 Filters
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <OutdatedBanner
        availabilityState="EVENT_ACTIVE"
        referenceNowIso={asOfParam}
      />

      {/* Page Title & Mode Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
            {cohortParam === "archive"
              ? "Historical Archive · Retired & Closed Rods"
              : "285-Rod Reconciled Catalog"}
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
            {cohortParam === "archive"
              ? "Historical Rod Archive"
              : "Fishing Rod Index & Telemetry"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateParams({
                cohort: cohortParam === "archive" ? null : "archive",
              })
            }
            className="min-h-[44px] rounded-lg border border-slate/30 bg-foam px-3.5 py-2 text-xs font-semibold text-ocean-ink hover:border-harbor-teal"
          >
            {cohortParam === "archive"
              ? "← Back to Active & Full Index"
              : "Switch to Retired Archive (109)"}
          </button>
        </div>
      </div>

      {/* Search + Sort + Filter Toggle Bar */}
      <div className="rounded-xl border border-slate/25 bg-foam p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <label htmlFor="rod-index-search" className="sr-only">
              Filter rod index
            </label>
            <input
              id="rod-index-search"
              type="search"
              value={q}
              onChange={(e) => updateParams({ q: e.target.value || null })}
              placeholder='Search name, alias, NPC, region, mutation, or stat token ("Control -0.37")...'
              className="min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3.5 py-2 text-sm text-ocean-ink placeholder:text-slate"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="rod-sort-select">
              Sort rods
            </label>
            <select
              id="rod-sort-select"
              value={sortParam}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="min-h-[44px] rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-xs font-semibold text-ocean-ink"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>

            {/* Mobile Slide-Up Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam sm:hidden"
            >
              <span>Filters ({activeChips.length})</span>
            </button>

            {/* Desktop/Tablet Filter Rail Toggle */}
            <button
              type="button"
              onClick={() => setDesktopFiltersOpen((v) => !v)}
              aria-expanded={desktopFiltersOpen}
              className="hidden min-h-[44px] items-center gap-1.5 rounded-lg border border-slate/30 bg-parchment px-3.5 py-2 text-xs font-semibold text-ocean-ink hover:border-harbor-teal sm:inline-flex"
            >
              <span>
                {desktopFiltersOpen ? "Hide 13 Filters" : `Show 13 Filters (${activeChips.length})`}
              </span>
            </button>

            {/* Desktop Pagination vs Virtualization Toggle */}
            <button
              type="button"
              onClick={() =>
                updateParams({ view: viewMode === "virtual" ? null : "virtual" })
              }
              className="hidden min-h-[44px] items-center rounded-lg border border-slate/30 bg-parchment px-3 py-2 font-mono text-xs text-ocean-ink hover:border-harbor-teal sm:inline-flex"
            >
              {viewMode === "virtual" ? "25/Page Mode" : "Virtual Scroll"}
            </button>
          </div>
        </div>

        {/* Desktop Collapsible 13-Filter Panel */}
        {desktopFiltersOpen && (
          <div className="mt-4 hidden pt-4 border-t border-slate/20 sm:block">
            {filterFormControls}
          </div>
        )}
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
          {activeChips.map((chip) => (
            <FilterChip
              key={chip.label}
              label={chip.label}
              onRemove={chip.clear}
            />
          ))}
        </div>
      )}

      {/* Result Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate metric-tabular">
        <span>
          Showing {startIndex}–{endIndex} of {searchResult.total} rods
          {!includeOwnedOnly &&
          !selectedStates.includes("OWNED_ONLY")
            ? " (5 Owned/Staff rods hidden by default)"
            : ""}
        </span>
        <span>Default Sort: Progression (Never Luck)</span>
      </div>

      {/* Empty Search Recovery State */}
      {searchResult.total === 0 ? (
        <EmptyState
          query={q}
          onReset={resetAllFilters}
          onQuickQuery={(suggested) =>
            updateParams({ q: suggested, state: null, cohort: null })
          }
        />
      ) : (
        <>
          {/* Desktop / Tablet Dense Table (>=601px) */}
          {viewMode === "paged" ? (
            <div className="hidden overflow-x-auto rounded-xl border border-slate/25 bg-foam shadow-sm sm:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-abyss text-foam">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header, idx) => (
                        <th
                          key={header.id}
                          className={`px-3.5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-sea-glass ${
                            idx === 0 ? "sticky left-0 z-20 bg-abyss" : ""
                          }`}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {tableRows.map((row, rIdx) => (
                    <tr
                      key={row.id}
                      className={`border-b border-slate/15 transition-colors hover:bg-sea-glass/10 ${
                        rIdx % 2 === 0 ? "bg-foam" : "bg-parchment/60"
                      }`}
                    >
                      {row.getVisibleCells().map((cell, cIdx) => (
                        <td
                          key={cell.id}
                          className={`px-3.5 py-3 align-middle ${
                            cIdx === 0
                              ? "sticky left-0 z-10 bg-inherit font-semibold"
                              : ""
                          }`}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* TanStack Virtualized All-Rows Container */
            <div
              ref={virtualParentRef}
              className="hidden h-[560px] overflow-auto rounded-xl border border-slate/25 bg-foam shadow-sm sm:block"
            >
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-20 bg-abyss text-foam">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th
                          key={header.id}
                          className="px-3.5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-sea-glass"
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    const row = tableRows[vRow.index];
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-slate/15 ${
                          vRow.index % 2 === 0 ? "bg-foam" : "bg-parchment/60"
                        }`}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3.5 py-3 align-middle">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Mobile Stacked Rod Cards (<=600px) */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {searchResult.items.map((rod) => (
              <RodCard key={rod.rod_id} rod={rod} />
            ))}
          </div>

          {/* 25-Row Pagination Controls */}
          {viewMode === "paged" && searchResult.totalPages > 1 && (
            <nav
              aria-label="Rod index pagination"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate/20 bg-foam p-3"
            >
              <button
                type="button"
                disabled={searchResult.page <= 1}
                onClick={() =>
                  updateParams({ page: String(searchResult.page - 1) })
                }
                className="min-h-[44px] rounded-lg border border-slate/30 bg-parchment px-4 py-2 text-xs font-semibold text-ocean-ink disabled:opacity-40"
              >
                ← Previous 25
              </button>
              <span className="metric-tabular font-mono text-xs font-semibold text-ocean-ink">
                Page {searchResult.page} of {searchResult.totalPages}
              </span>
              <button
                type="button"
                disabled={searchResult.page >= searchResult.totalPages}
                onClick={() =>
                  updateParams({ page: String(searchResult.page + 1) })
                }
                className="min-h-[44px] rounded-lg border border-slate/30 bg-parchment px-4 py-2 text-xs font-semibold text-ocean-ink disabled:opacity-40"
              >
                Next 25 →
              </button>
            </nav>
          )}
        </>
      )}

      {/* Mobile Slide-Up Filter Drawer (<=600px) */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter rods"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-abyss/60 sm:hidden"
        >
          <div className="max-h-[85vh] overflow-y-auto rounded-t-2xl border-t-2 border-sea-glass bg-foam p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between pb-3 border-b border-slate/20">
              <h2 className="font-display text-base font-bold text-ocean-ink">
                13 Telemetry Filters
              </h2>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[44px] rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam"
              >
                Done ({searchResult.total})
              </button>
            </div>
            <div className="mt-4">{filterFormControls}</div>
          </div>
        </div>
      )}
    </div>
  );
}
