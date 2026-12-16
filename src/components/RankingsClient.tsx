"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { RankingsSnapshot, RodRecord } from "@/types";
import {
  computeOMI,
  getWishValue,
  type MoneyEventWeightPreset,
} from "@/lib/scoring";
import { useLanguage } from "@/hooks/useLanguage";
import { useCompareTray } from "@/hooks/useCompareTray";
import { AVAILABILITY_LABELS, WISH_LABELS } from "@/lib/i18n";
import { AvailabilityBadge } from "./badges";

type RankingTabKey =
  | "all"
  | "boss_hunt"
  | "max_net_currency"
  | "peppermints_event"
  | "afk_macro"
  | "xp_progression"
  | "anti_slop_aesthetics";

const PRESETS: MoneyEventWeightPreset[] = ["65/35", "50/50", "80/20"];

export function RankingsClient({
  rankings,
  rods,
}: {
  rankings: RankingsSnapshot;
  rods: RodRecord[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSelected, toggleRod } = useCompareTray();
  const { lang, t } = useLanguage();

  const [whyOpen, setWhyOpen] = useState(false);
  const [inspectRodId, setInspectRodId] = useState("masterline_rod");

  const tabConfig: Array<{
    key: Exclude<RankingTabKey, "all">;
    title: string;
    scoreLabel: string;
    secondaryLabel?: string;
    subtitle: string;
  }> = [
    {
      key: "boss_hunt",
      title: t("1. Top 10 Săn Boss (-85% đến -90% Lock)", "1. Top 10 Boss Hunt (-85% to -90%)"),
      scoreLabel: t("Săn Boss", "Boss Hunt"),
      subtitle: t("Ưu tiên +FPS, xuyên khóa tốc độ, stun & độ ổn định Mobile.", "Prioritizes +FPS, lock pierce, stuns & mobile stability."),
    },
    {
      key: "max_net_currency",
      title: t("2. Top 10 Cày Tiền Ròng C$/giờ", "2. Top 10 Max Net C$/Hour"),
      scoreLabel: t("Cày Tiền", "Cash/h"),
      subtitle: t("Tính lãi kỳ vọng dựa trên Priority Mutation, Shiny/Sparkling & Kg.", "Outcome-Tree expected C$/h with non-double-counted mutations."),
    },
    {
      key: "peppermints_event",
      title: t("3. Top 10 Sự Kiện Fischmas 3 & Kẹo", "3. Top 10 Fischmas 3 & Peppermints"),
      scoreLabel: t("Sự kiện", "Event"),
      subtitle: t("Phù hợp săn boss Fischmas 3, PB2/PB3 nhân đôi cá & vượt ngưỡng Max Kg.", "Fischmas 3 efficiency, duplication & Max Kg clearance."),
    },
    {
      key: "afk_macro",
      title: t("4. Top 10 Treo AFK / Macro", "4. Top 10 AFK / Low Input"),
      scoreLabel: "AFK PC",
      secondaryLabel: "AFK Mobile",
      subtitle: t("Thanh Control rộng, tiến độ tự động, không dính bẫy đứt dây/Parry.", "Wide bars, passive progress & zero Parry/snap traps."),
    },
    {
      key: "xp_progression",
      title: t("5. Top 10 Cày XP & Level", "5. Top 10 XP & Leveling"),
      scoreLabel: "XP",
      subtitle: t("Tách riêng khỏi OMI: nhân XP nội tại, hợp Clever (2.25×) & giá mở khóa.", "Separate from OMI: XP boosts, Clever synergy & unlock cost."),
    },
    {
      key: "anti_slop_aesthetics",
      title: t("6. Top 10 Thiết Kế Đẹp & Ứng Viên Wish", "6. Top 10 Aesthetics & Wish Shortlist"),
      scoreLabel: t("Thẩm mỹ", "Aesthetics"),
      secondaryLabel: "WishValue",
      subtitle: t("Đánh giá ngoại hình, hiệu ứng, âm thanh cùng điểm ưu tiên Santa's Wish.", "Visual, audio & UI craftsmanship paired with Wish priority."),
    },
  ];

  const tabParam = (searchParams.get("tab") ?? "all") as RankingTabKey;
  const presetParam = (searchParams.get("preset") ?? "65/35") as MoneyEventWeightPreset;
  const preset: MoneyEventWeightPreset = PRESETS.includes(presetParam) ? presetParam : "65/35";

  const updateUrl = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === "all") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const sortedSensitivity = useMemo(() => {
    const key =
      preset === "50/50" ? "omi_50_50" : preset === "80/20" ? "omi_80_20" : "omi_65_35";
    return [...rankings.omi_sensitivity_19].sort((a, b) => b[key] - a[key]);
  }, [preset, rankings.omi_sensitivity_19]);

  const visibleTables =
    tabParam === "all" ? tabConfig : tabConfig.filter((tb) => tb.key === tabParam);

  const inspectedRod = useMemo(
    () => rods.find((r) => r.rod_id === inspectRodId) ?? rods[0],
    [inspectRodId, rods]
  );
  const inspectedOmi = useMemo(() => {
    const pc = inspectedRod.scores_by_mode.MANUAL_PC;
    return computeOMI(
      {
        bossHunt: pc?.boss_hunt,
        moneyFarm: pc?.money_farm,
        eventFarm: pc?.event_farm,
        afkMacro: pc?.afk_macro,
        aesthetics: pc?.aesthetics,
      },
      { preset }
    );
  }, [inspectedRod, preset]);
  const inspectedWish = useMemo(() => getWishValue(inspectedRod), [inspectedRod]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
            {t("Bảng xếp hạng theo vai trò", "Role-Separated Meta Rankings")}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
            {t("6 Bảng Top 10 & Điểm Tổng Hợp (OMI)", "6 Top-10 Meta Rankings")}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate">
            {t(
              "Mỗi lối chơi có bảng xếp hạng riêng biệt. Các cần thiếu dữ liệu không bị chấm bừa.",
              "Rankings stay separated by actual role and platform without inflating incomplete records."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setWhyOpen((v) => !v)}
          aria-expanded={whyOpen}
          className="min-h-[42px] rounded-xl bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
        >
          {whyOpen ? t("Đóng giải thích ▲", "Close Formula ▲") : t("Cách tính điểm ▼", "Why This Score? ▼")}
        </button>
      </div>

      {whyOpen && (
        <section className="rounded-2xl border border-sea-glass bg-foam p-5 text-sm text-ocean-ink">
          <h2 className="font-display text-base font-bold">
            {t("Công thức điểm tổng hợp (OMI)", "Overall Meta Index (OMI) Formula")}
          </h2>
          <p className="metric-tabular mt-2 rounded-xl border border-slate/20 bg-parchment p-3 font-mono text-xs">
            OMI = 0.32 × BossHunt + 0.30 × (w_money × MoneyFarm + w_event × EventFarm) + 0.23 × AfkMacro + 0.15 × Aesthetics
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-slate">
            <li>
              <strong className="text-ocean-ink">{t("Không tự bù trọng số thiếu:", "No Missing-Pillar Reweighting:")}</strong>{" "}
              {t("Nếu thiếu bất kỳ chỉ số trụ cột nào, công cụ kiểm tra báo Thiếu dữ liệu chứ không phóng đại phần còn lại.", "Missing inputs return Insufficient evidence rather than inflating remaining pillars.")}
            </li>
            <li>
              <strong className="text-ocean-ink">{t("Tách riêng WishValue:", "WishValue Independence:")}</strong>{" "}
              {t("Masterline Rod đứng #1 OMI (9.05) nhưng có WishValue = 0.0 vì nằm trong Blacklist cấm Wish.", "Masterline Rod leads OMI (9.05) yet has WishValue = 0.0 because it is blacklisted from Santa's Wish.")}
            </li>
          </ul>
        </section>
      )}

      {/* Role Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate/20 bg-foam p-3">
        <button
          type="button"
          onClick={() => updateUrl({ tab: null })}
          className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
            tabParam === "all"
              ? "bg-harbor-teal text-foam"
              : "border border-slate/25 bg-parchment text-ocean-ink"
          }`}
        >
          {t("Tất cả 6 bảng", "All 6 Tables")}
        </button>
        {tabConfig.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => updateUrl({ tab: tb.key })}
            className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
              tabParam === tb.key
                ? "bg-harbor-teal text-foam"
                : "border border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
            }`}
          >
            {tb.scoreLabel}
          </button>
        ))}
      </div>

      {/* Tables */}
      <div className="space-y-6">
        {visibleTables.map((cfg) => {
          const entries = rankings.top_10_tables[cfg.key];
          return (
            <section
              key={cfg.key}
              className="rounded-2xl border border-slate/20 bg-foam p-4 shadow-sm sm:p-5"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-ocean-ink">{cfg.title}</h2>
                <p className="mt-0.5 text-xs text-slate">{cfg.subtitle}</p>
              </div>

              <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate/15 sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-abyss text-foam">
                    <tr>
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">#</th>
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("Cần câu", "Rod")}</th>
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{cfg.scoreLabel}</th>
                      {cfg.secondaryLabel && (
                        <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{cfg.secondaryLabel}</th>
                      )}
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("Điểm mạnh chính", "Key Strength")}</th>
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("Trạng thái", "Status")}</th>
                      <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("So sánh", "Compare")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, idx) => {
                      const sel = isSelected(entry.rod_id);
                      return (
                        <tr
                          key={entry.rod_id}
                          className={`border-t border-slate/15 ${idx % 2 === 0 ? "bg-foam" : "bg-parchment/50"}`}
                        >
                          <td className="metric-tabular px-3 py-3 font-mono font-bold">#{entry.rank}</td>
                          <td className="px-3 py-3 font-semibold">
                            <Link
                              href={`/rods/${entry.rod_id}`}
                              className="font-display font-bold text-ocean-ink hover:text-harbor-teal"
                            >
                              {entry.canonical_name}
                            </Link>
                            {entry.mobile_stability && (
                              <span className="mt-0.5 block text-xs text-slate">
                                Mobile: {entry.mobile_stability}
                              </span>
                            )}
                          </td>
                          <td className="metric-tabular px-3 py-3 font-mono text-base font-bold text-ocean-ink">
                            {entry.primary_score.toFixed(1)}
                          </td>
                          {cfg.secondaryLabel && (
                            <td className="metric-tabular px-3 py-3 font-mono font-semibold text-ocean-ink">
                              {entry.secondary_score != null ? entry.secondary_score.toFixed(1) : "—"}
                            </td>
                          )}
                          <td className="max-w-md px-3 py-3 text-xs leading-relaxed text-ocean-ink">
                            {entry.mechanism_pillar}
                            {entry.notes && (
                              <span className="ml-1.5 rounded bg-parchment px-1.5 py-0.5 font-mono text-[11px] text-slate">
                                {entry.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <AvailabilityBadge state={entry.availability_state} />
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => toggleRod(entry.rod_id)}
                              className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-semibold ${
                                sel
                                  ? "bg-harbor-teal text-foam"
                                  : "border border-harbor-teal/40 bg-parchment text-harbor-teal"
                              }`}
                            >
                              {sel ? "✓" : t("+ So sánh", "+ Compare")}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="mt-3 space-y-2.5 sm:hidden">
                {entries.map((entry) => (
                  <div key={entry.rod_id} className="rounded-xl border border-slate/20 bg-parchment p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/rods/${entry.rod_id}`} className="font-display text-base font-bold text-ocean-ink">
                        #{entry.rank} {entry.canonical_name}
                      </Link>
                      <span className="metric-tabular rounded-lg bg-foam px-2 py-0.5 font-mono text-sm font-bold text-harbor-teal">
                        {entry.primary_score.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-2">
                      <AvailabilityBadge state={entry.availability_state} />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ocean-ink">{entry.mechanism_pillar}</p>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* 19-Rod OMI Sensitivity Table */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Bảng nhạy cảm điểm tổng hợp OMI (19 cần đầu bảng)", "19-Rod OMI Weight Sensitivity & WishValue")}
            </h2>
            <p className="text-xs text-slate">
              {t("Đổi tỷ trọng giữa Cày Tiền (Money) và Sự Kiện (Event) để kiểm tra thứ hạng có thay đổi không.", "Switch Money/Event weight ratio between 65/35, 50/50, and 80/20.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => updateUrl({ preset: p === "65/35" ? null : p })}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 font-mono text-xs font-semibold ${
                  preset === p ? "bg-harbor-teal text-foam" : "border border-slate/25 bg-parchment text-ocean-ink"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate/15">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-abyss text-foam">
              <tr>
                <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("Cần câu", "Rod")}</th>
                <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">OMI ({preset})</th>
                <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">65/35 · 50/50 · 80/20</th>
                <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">WishValue</th>
                <th className="px-3 py-2.5 text-xs font-semibold text-sea-glass">{t("Ghi chú", "Status")}</th>
              </tr>
            </thead>
            <tbody>
              {sortedSensitivity.map((row, idx) => {
                const activeVal =
                  preset === "50/50" ? row.omi_50_50 : preset === "80/20" ? row.omi_80_20 : row.omi_65_35;
                return (
                  <tr
                    key={row.rod_id}
                    className={`border-t border-slate/15 ${idx % 2 === 0 ? "bg-foam" : "bg-parchment/50"}`}
                  >
                    <td className="px-3 py-2.5 font-semibold">
                      <Link href={`/rods/${row.rod_id}`} className="text-ocean-ink hover:text-harbor-teal">
                        {row.canonical_name}
                      </Link>
                    </td>
                    <td className="metric-tabular px-3 py-2.5 font-mono font-bold text-harbor-teal">
                      {activeVal.toFixed(2)}
                    </td>
                    <td className="metric-tabular px-3 py-2.5 font-mono text-xs">
                      {row.omi_65_35.toFixed(2)} / {row.omi_50_50.toFixed(2)} / {row.omi_80_20.toFixed(2)}
                    </td>
                    <td
                      className={`metric-tabular px-3 py-2.5 font-mono font-bold ${
                        row.wish_value_score === 0 ? "text-coral" : "text-ocean-ink"
                      }`}
                    >
                      {row.wish_value_score.toFixed(1)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate">{row.availability_label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Live Inspector */}
        <div className="mt-4 rounded-xl border border-slate/20 bg-parchment p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <label htmlFor="omi-rod-inspector" className="block text-xs font-bold text-slate">
                {t("Kiểm tra nhanh điểm OMI & Wish cho từng cần:", "Inspect OMI & Wish eligibility for any rod:")}
              </label>
              <select
                id="omi-rod-inspector"
                value={inspectRodId}
                onChange={(e) => setInspectRodId(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full max-w-md rounded-xl border border-slate/25 bg-foam px-3 py-2 text-sm text-ocean-ink"
              >
                {rods.map((r) => (
                  <option key={r.rod_id} value={r.rod_id}>
                    {r.canonical_name} ({AVAILABILITY_LABELS[r.availability_state][lang]})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-slate/20 bg-foam px-4 py-3 text-xs">
              <div>
                <span className="text-slate">OMI ({preset}): </span>
                {inspectedOmi.status === "COMPUTED" ? (
                  <strong className="font-mono text-base text-ocean-ink">{inspectedOmi.omi.toFixed(2)}</strong>
                ) : (
                  <strong className="text-coral">
                    {t("Chưa đủ điểm thành phần", "Insufficient evidence")} ({inspectedOmi.missingComponents.join(", ")})
                  </strong>
                )}
              </div>
              <div className="mt-1">
                <span className="text-slate">WishValue: </span>
                <strong>
                  {inspectedWish.score !== null
                    ? `${inspectedWish.score.toFixed(1)} (${WISH_LABELS[inspectedRod.wish_eligibility][lang]})`
                    : WISH_LABELS[inspectedRod.wish_eligibility][lang]}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
