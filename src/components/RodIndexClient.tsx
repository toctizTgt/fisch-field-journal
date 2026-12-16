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
import { useLanguage } from "@/hooks/useLanguage";
import { AVAILABILITY_LABELS } from "@/lib/i18n";
import { useCompareTray } from "@/hooks/useCompareTray";
import { AvailabilityBadge } from "./badges";
import { formatMetricValue } from "./MetricTile";
import { FilterChip } from "./FilterChip";
import { RodCard } from "./RodCard";
import { EmptyState, OutdatedBanner } from "./SystemStates";

const columnHelper = createColumnHelper<RodRecord>();

function parseOptNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function RodIndexClient({ rods }: { rods: RodRecord[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSelected, toggleRod } = useCompareTray();
  const { lang, t } = useLanguage();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);

  const index = useMemo(() => createSearchIndex(rods), [rods]);

  const sortOptions: Array<{ value: RodSortKey; label: string }> = [
    { value: "progression_asc", label: t("Tiến trình game (Mặc định)", "Progression (Default)") },
    { value: "name_asc", label: t("Tên (A → Z)", "Name (A → Z)") },
    { value: "omi_desc", label: t("Điểm tổng hợp (OMI PC)", "Overall Meta (OMI PC)") },
    { value: "boss_desc", label: t("Điểm Săn Boss", "Boss Hunt Score") },
    { value: "control_desc", label: t("Control rộng nhất", "Control (Widest Bar)") },
    { value: "wish_desc", label: t("Ưu tiên Santa's Wish", "Santa's Wish Value") },
    { value: "luck_desc", label: t("Luck cao nhất", "Base Luck %") },
  ];

  const cohortOptions: Array<{ value: string; label: string }> = [
    { value: "", label: t("Tất cả nhóm", "All Cohorts") },
    { value: "ACTIVE_PERMANENT", label: t("Cần vĩnh viễn đang mở", "Active Permanent") },
    { value: "LIVE_EVENT", label: t("Sự kiện đang chạy", "Live Event (Fischmas 3)") },
    { value: "ROTATION_CODE", label: t("Xoay vòng / Code", "Rotation / Code") },
    { value: "archive", label: t("Kho cần cũ (Ngừng mở)", "Retired Archive") },
    { value: "NEEDS_REVIEW", label: t("Đang rà soát", "Needs Review") },
  ];

  const roleOptions: Array<{ value: string; label: string }> = [
    { value: "", label: t("Mọi lối chơi", "Any Role") },
    { value: "BOSS", label: t("Săn Boss (-85% đến -90%)", "Boss Hunt") },
    { value: "MONEY", label: t("Cày Tiền C$/giờ", "Max Cash/h") },
    { value: "EVENT", label: t("Sự kiện Fischmas 3", "Fischmas 3 Event") },
    { value: "AFK", label: t("Treo AFK", "AFK / Macro") },
    { value: "XP", label: t("Cày Level / XP", "XP / Leveling") },
    { value: "AESTHETICS", label: t("Đẹp / Sưu tầm", "Aesthetics") },
    { value: "WISH", label: t("Ứng viên Santa's Wish", "Santa's Wish Candidate") },
  ];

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
    if (selectedStates.length > 0) f.availabilityStates = selectedStates;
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

  const activeChips: Array<{ label: string; clear: () => void }> = [];
  if (q) activeChips.push({ label: `"${q}"`, clear: () => updateParams({ q: null }) });
  if (selectedStates.length > 0)
    activeChips.push({
      label: selectedStates.map((st) => AVAILABILITY_LABELS[st][lang]).join(", "),
      clear: () => updateParams({ state: null }),
    });
  if (cohortParam)
    activeChips.push({
      label: cohortOptions.find((c) => c.value === cohortParam)?.label ?? cohortParam,
      clear: () => updateParams({ cohort: null }),
    });
  if (maxLevel !== undefined)
    activeChips.push({ label: `Lv ≤ ${maxLevel}`, clear: () => updateParams({ maxLevel: null }) });
  if (loc) activeChips.push({ label: `${t("Vùng", "Map")}: ${loc}`, clear: () => updateParams({ loc: null }) });
  if (npc) activeChips.push({ label: `NPC: ${npc}`, clear: () => updateParams({ npc: null }) });
  if (method) activeChips.push({ label: `${t("Cách lấy", "Method")}: ${method}`, clear: () => updateParams({ method: null }) });
  if (maxPrice !== undefined)
    activeChips.push({ label: `${t("Giá ≤", "Price ≤")} ${maxPrice.toLocaleString("en-US")}`, clear: () => updateParams({ maxPrice: null }) });
  if (minLuck !== undefined) activeChips.push({ label: `Luck ≥ ${minLuck}%`, clear: () => updateParams({ minLuck: null }) });
  if (minControl !== undefined) activeChips.push({ label: `Ctrl ≥ ${minControl}`, clear: () => updateParams({ minControl: null }) });
  if (maxControl !== undefined) activeChips.push({ label: `Ctrl ≤ ${maxControl}`, clear: () => updateParams({ maxControl: null }) });
  if (minRes !== undefined) activeChips.push({ label: `Resil ≥ ${minRes}%`, clear: () => updateParams({ minRes: null }) });
  if (minLure !== undefined) activeChips.push({ label: `Lure ≥ ${minLure}%`, clear: () => updateParams({ minLure: null }) });
  if (minWeight !== undefined)
    activeChips.push({ label: `Max Kg ≥ ${minWeight.toLocaleString("en-US")}`, clear: () => updateParams({ minWeight: null }) });
  if (roleParam) activeChips.push({ label: `${t("Vai trò", "Role")}: ${roleParam}`, clear: () => updateParams({ role: null }) });
  if (includeOwnedOnly)
    activeChips.push({
      label: t("Kèm cần độc quyền", "Incl. Exclusive"),
      clear: () => updateParams({ includeOwnedOnly: null }),
    });

  const columns = useMemo(
    () => [
      columnHelper.accessor("canonical_name", {
        header: t("Tên cần câu", "Rod"),
        cell: (info) => {
          const rod = info.row.original;
          return (
            <Link
              href={`/rods/${rod.rod_id}`}
              className="font-display text-sm font-bold text-ocean-ink hover:text-harbor-teal"
            >
              {info.getValue()}
            </Link>
          );
        },
      }),
      columnHelper.accessor("availability_state", {
        header: t("Trạng thái", "Status"),
        cell: (info) => <AvailabilityBadge state={info.getValue()} />,
      }),
      columnHelper.display({
        id: "acquisition",
        header: t("Cách lấy & Giá", "How to Get"),
        cell: (info) => {
          const a = info.row.original.acquisitions[0];
          if (!a) return <span className="text-xs text-slate">—</span>;
          const costStr =
            typeof a.cost === "number"
              ? a.cost === 0
                ? t("Miễn phí", "Free")
                : `${a.cost.toLocaleString("en-US")} ${a.currency}`
              : a.cost === "NOT_APPLICABLE"
              ? t("Quest / Sự kiện", "Quest / Event")
              : "—";
          return (
            <div className="max-w-[230px] text-xs text-slate">
              <span className="font-medium text-ocean-ink">{a.location}</span> · {a.method}
              <div className="metric-tabular font-mono text-[11px]">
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
          return <span className="metric-tabular font-mono text-xs font-semibold">{formatMetricValue(m.value, m.unit)}</span>;
        },
      }),
      columnHelper.display({
        id: "luck",
        header: "Luck",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.luck;
          return <span className="metric-tabular font-mono text-xs font-semibold">{formatMetricValue(m.value, m.unit)}</span>;
        },
      }),
      columnHelper.display({
        id: "control",
        header: "Control",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.control;
          const neg = typeof m.value === "number" && m.value < 0;
          return (
            <span className={`metric-tabular font-mono text-xs font-semibold ${neg ? "text-coral" : "text-ocean-ink"}`}>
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
          return <span className="metric-tabular font-mono text-xs font-semibold">{formatMetricValue(m.value, m.unit)}</span>;
        },
      }),
      columnHelper.display({
        id: "max_weight",
        header: "Max Kg",
        cell: (info) => {
          const m = info.row.original.stats_snapshot.max_weight;
          return <span className="metric-tabular font-mono text-xs font-semibold">{formatMetricValue(m.value, m.unit)}</span>;
        },
      }),
      columnHelper.display({
        id: "compare",
        header: t("So sánh", "Compare"),
        cell: (info) => {
          const rod = info.row.original;
          const sel = isSelected(rod.rod_id);
          return (
            <button
              type="button"
              onClick={() => toggleRod(rod.rod_id)}
              aria-pressed={sel}
              className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                sel
                  ? "bg-harbor-teal text-foam"
                  : "border border-harbor-teal/40 bg-parchment text-harbor-teal hover:bg-harbor-teal/10"
              }`}
            >
              {sel ? t("✓ Đã chọn", "✓ Added") : t("+ So sánh", "+ Compare")}
            </button>
          );
        },
      }),
    ],
    [isSelected, t, toggleRod]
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
    estimateSize: () => 60,
    overscan: 8,
  });

  const startIndex =
    searchResult.total === 0 ? 0 : (searchResult.page - 1) * searchResult.pageSize + 1;
  const endIndex = Math.min(
    searchResult.total,
    (searchResult.page - 1) * searchResult.pageSize + searchResult.items.length
  );

  const advancedFiltersPanel = (
    <div className="space-y-4">
      <div>
        <span className="block text-xs font-bold text-slate">
          {t("Trạng thái chi tiết", "Exact Availability State")}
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
                className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-harbor-teal bg-harbor-teal font-semibold text-foam"
                    : "border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
                }`}
              >
                {AVAILABILITY_LABELS[st][lang]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-xs font-semibold text-slate">
          {t("Nhóm cần", "Cohort")}
          <select
            value={cohortParam}
            onChange={(e) => updateParams({ cohort: e.target.value || null })}
            className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          >
            {cohortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Lối chơi nổi bật", "Playstyle Role")}
          <select
            value={roleParam}
            onChange={(e) => updateParams({ role: e.target.value || null })}
            className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          >
            {roleOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Level tối đa", "Max Level Gate")}
          <input
            type="number"
            value={maxLevel ?? ""}
            placeholder="vd: 500"
            onChange={(e) => updateParams({ maxLevel: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Giá tối đa (C$ / Kẹo)", "Max Price")}
          <input
            type="number"
            value={maxPrice ?? ""}
            placeholder="vd: 5000000"
            onChange={(e) => updateParams({ maxPrice: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Vị trí / Map", "Location")}
          <input
            type="text"
            value={loc}
            placeholder="North Pole, Atlantis..."
            onChange={(e) => updateParams({ loc: e.target.value || null })}
            className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          NPC
          <input
            type="text"
            value={npc}
            placeholder="Santa, Merlin..."
            onChange={(e) => updateParams({ npc: e.target.value || null })}
            className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Cách lấy", "Acquisition Method")}
          <input
            type="text"
            value={method}
            placeholder="Shop, Craft, Quest..."
            onChange={(e) => updateParams({ method: e.target.value || null })}
            className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Luck tối thiểu (%)", "Min Luck (%)")}
          <input
            type="number"
            value={minLuck ?? ""}
            placeholder="vd: 200"
            onChange={(e) => updateParams({ minLuck: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold text-slate">
            Min Ctrl
            <input
              type="number"
              step="0.01"
              value={minControl ?? ""}
              placeholder="-0.4"
              onChange={(e) => updateParams({ minControl: e.target.value || null })}
              className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-2.5 py-1.5 text-sm text-ocean-ink"
            />
          </label>
          <label className="block text-xs font-semibold text-slate">
            Max Ctrl
            <input
              type="number"
              step="0.01"
              value={maxControl ?? ""}
              placeholder="0.7"
              onChange={(e) => updateParams({ maxControl: e.target.value || null })}
              className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-2.5 py-1.5 text-sm text-ocean-ink"
            />
          </label>
        </div>

        <label className="block text-xs font-semibold text-slate">
          {t("Resilience tối thiểu (%)", "Min Resilience (%)")}
          <input
            type="number"
            value={minRes ?? ""}
            placeholder="vd: 20"
            onChange={(e) => updateParams({ minRes: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Lure Speed tối thiểu (%)", "Min Lure Speed (%)")}
          <input
            type="number"
            value={minLure ?? ""}
            placeholder="vd: 80"
            onChange={(e) => updateParams({ minLure: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>

        <label className="block text-xs font-semibold text-slate">
          {t("Tải tối đa từ (kg)", "Min Max Weight (kg)")}
          <input
            type="number"
            value={minWeight ?? ""}
            placeholder="vd: 100000"
            onChange={(e) => updateParams({ minWeight: e.target.value || null })}
            className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-sm text-ocean-ink"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate/15 pt-3">
        <label className="inline-flex min-h-[38px] items-center gap-2 text-xs font-medium text-ocean-ink">
          <input
            type="checkbox"
            checked={includeOwnedOnly}
            onChange={(e) => updateParams({ includeOwnedOnly: e.target.checked ? "1" : null })}
            className="h-4 w-4 accent-harbor-teal"
          />
          <span>{t("Hiển thị thêm 5 cần Độc quyền / Merch", "Include 5 Exclusive / Merch rods")}</span>
        </label>

        <button
          type="button"
          onClick={resetAllFilters}
          className="min-h-[38px] rounded-xl border border-slate/25 bg-parchment px-4 py-1.5 text-xs font-semibold text-ocean-ink hover:border-coral"
        >
          {t("Xóa hết bộ lọc", "Clear All Filters")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <OutdatedBanner availabilityState="EVENT_ACTIVE" referenceNowIso={asOfParam} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
            {cohortParam === "archive"
              ? t("Kho lưu trữ cần cũ", "Retired Rod Archive")
              : t("Danh mục 285 Cần câu", "285-Rod Catalog")}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
            {cohortParam === "archive"
              ? t("Cần đã ngừng mở (109 cây)", "Retired Archive (109)")
              : t("Tra cứu Cần câu", "Fishing Rod Index")}
          </h1>
        </div>
      </div>

      {/* Quick Category Pills + Clean Search Bar */}
      <div className="space-y-3 rounded-2xl border border-slate/20 bg-foam p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: t("Tất cả", "All"), action: () => updateParams({ state: null, cohort: null }), active: selectedStates.length === 0 && cohortParam !== "archive" },
            { label: t("Đang mở bán", "Available Now"), action: () => updateParams({ state: "AVAILABLE_NOW", cohort: null }), active: stateParam === "AVAILABLE_NOW" },
            { label: t("Sự kiện Fischmas 3", "Fischmas 3"), action: () => updateParams({ state: "EVENT_ACTIVE", cohort: null }), active: stateParam === "EVENT_ACTIVE" },
            { label: t("Cần Quest / Điều kiện", "Quest / Gate"), action: () => updateParams({ state: "CONDITIONAL", cohort: null }), active: stateParam === "CONDITIONAL" },
            { label: t("Đã ngừng mở (109)", "Retired (109)"), action: () => updateParams({ cohort: "archive", state: null }), active: cohortParam === "archive" },
          ].map((pill) => (
            <button
              key={pill.label}
              type="button"
              onClick={pill.action}
              className={`min-h-[36px] rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                pill.active
                  ? "bg-harbor-teal text-foam"
                  : "border border-slate/20 bg-parchment text-ocean-ink hover:border-harbor-teal"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <label htmlFor="rod-index-search" className="sr-only">
              {t("Tìm cần câu", "Filter rod index")}
            </label>
            <input
              id="rod-index-search"
              type="search"
              value={q}
              onChange={(e) => updateParams({ q: e.target.value || null })}
              placeholder={t(
                'Tìm tên cần, NPC, map, mutation hoặc chỉ số ("Control -0.37")...',
                'Search name, NPC, region, mutation, or stat ("Control -0.37")...'
              )}
              className="min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-sm text-ocean-ink placeholder:text-slate"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="rod-sort-select"
              aria-label={t("Sắp xếp theo", "Sort rods")}
              value={sortParam}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="min-h-[42px] rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-xs font-semibold text-ocean-ink"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t("Xếp:", "Sort:")} {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam sm:hidden"
            >
              <span>{t(`Bộ lọc (${activeChips.length})`, `Filters (${activeChips.length})`)}</span>
            </button>

            <button
              type="button"
              onClick={() => setDesktopFiltersOpen((v) => !v)}
              aria-expanded={desktopFiltersOpen}
              className="hidden min-h-[42px] items-center gap-1.5 rounded-xl border border-slate/25 bg-parchment px-3.5 py-2 text-xs font-semibold text-ocean-ink hover:border-harbor-teal sm:inline-flex"
            >
              <span>
                {desktopFiltersOpen
                  ? t("Thu gọn lọc nâng cao ▲", "Hide Advanced ▲")
                  : t(
                      `Bộ lọc nâng cao${activeChips.length > 0 ? ` (${activeChips.length})` : ""} ▼`,
                      `Advanced Filters${activeChips.length > 0 ? ` (${activeChips.length})` : ""} ▼`
                    )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updateParams({ view: viewMode === "virtual" ? null : "virtual" })}
              className="hidden min-h-[42px] items-center rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-xs font-medium text-ocean-ink hover:border-harbor-teal sm:inline-flex"
            >
              {viewMode === "virtual" ? t("Xem theo trang", "Paged View") : t("Xem tất cả", "All Rows")}
            </button>
          </div>
        </div>

        {desktopFiltersOpen && (
          <div className="hidden border-t border-slate/15 pt-4 sm:block">
            {advancedFiltersPanel}
          </div>
        )}
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
          {activeChips.map((chip) => (
            <FilterChip key={chip.label} label={chip.label} onRemove={chip.clear} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate">
        <span>
          {t(
            `Đang hiển thị ${startIndex}–${endIndex} / ${searchResult.total} cây cần`,
            `Showing ${startIndex}–${endIndex} of ${searchResult.total} rods`
          )}
        </span>
      </div>

      {searchResult.total === 0 ? (
        <EmptyState
          query={q}
          onReset={resetAllFilters}
          onQuickQuery={(suggested) => updateParams({ q: suggested, state: null, cohort: null })}
        />
      ) : (
        <>
          {viewMode === "paged" ? (
            <div className="hidden overflow-x-auto rounded-2xl border border-slate/20 bg-foam shadow-sm sm:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-abyss text-foam">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header, idx) => (
                        <th
                          key={header.id}
                          className={`px-3.5 py-3 text-xs font-semibold text-sea-glass ${
                            idx === 0 ? "sticky left-0 z-20 bg-abyss" : ""
                          }`}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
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
                        rIdx % 2 === 0 ? "bg-foam" : "bg-parchment/50"
                      }`}
                    >
                      {row.getVisibleCells().map((cell, cIdx) => (
                        <td
                          key={cell.id}
                          className={`px-3.5 py-3 align-middle ${
                            cIdx === 0 ? "sticky left-0 z-10 bg-inherit font-semibold" : ""
                          }`}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              ref={virtualParentRef}
              className="hidden h-[560px] overflow-auto rounded-2xl border border-slate/20 bg-foam shadow-sm sm:block"
            >
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-20 bg-abyss text-foam">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th key={header.id} className="px-3.5 py-3 text-xs font-semibold text-sea-glass">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative" }}>
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    const row = tableRows[vRow.index];
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-slate/15 ${
                          vRow.index % 2 === 0 ? "bg-foam" : "bg-parchment/50"
                        }`}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3.5 py-3 align-middle">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {searchResult.items.map((rod) => (
              <RodCard key={rod.rod_id} rod={rod} />
            ))}
          </div>

          {viewMode === "paged" && searchResult.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate/20 bg-foam p-3"
            >
              <button
                type="button"
                disabled={searchResult.page <= 1}
                onClick={() => updateParams({ page: String(searchResult.page - 1) })}
                className="min-h-[40px] rounded-xl border border-slate/25 bg-parchment px-4 py-2 text-xs font-semibold text-ocean-ink disabled:opacity-40"
              >
                {t("← Trang trước", "← Previous")}
              </button>
              <span className="metric-tabular font-mono text-xs font-semibold text-ocean-ink">
                {t(`Trang ${searchResult.page} / ${searchResult.totalPages}`, `Page ${searchResult.page} of ${searchResult.totalPages}`)}
              </span>
              <button
                type="button"
                disabled={searchResult.page >= searchResult.totalPages}
                onClick={() => updateParams({ page: String(searchResult.page + 1) })}
                className="min-h-[40px] rounded-xl border border-slate/25 bg-parchment px-4 py-2 text-xs font-semibold text-ocean-ink disabled:opacity-40"
              >
                {t("Trang sau →", "Next →")}
              </button>
            </nav>
          )}
        </>
      )}

      {/* Mobile Filter Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter rods"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-abyss/60 sm:hidden"
        >
          <div className="max-h-[85vh] overflow-y-auto rounded-t-2xl border-t-2 border-sea-glass bg-foam p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between border-b border-slate/15 pb-3">
              <h2 className="font-display text-base font-bold text-ocean-ink">
                {t("Bộ lọc cần câu", "Filter Rods")}
              </h2>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[40px] rounded-xl bg-harbor-teal px-4 py-1.5 text-xs font-semibold text-foam"
              >
                {t(`Xong (${searchResult.total})`, `Done (${searchResult.total})`)}
              </button>
            </div>
            <div className="mt-4">{advancedFiltersPanel}</div>
          </div>
        </div>
      )}
    </div>
  );
}
