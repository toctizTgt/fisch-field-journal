"use client";

import React from "react";
import Link from "next/link";
import type { AuditReport, RankingsSnapshot } from "@/types";
import { useLanguage } from "@/hooks/useLanguage";
import { GAME_PATCH_LOG, SITE_CHANGELOG } from "@/lib/updates";
import { HomeSearchBox } from "./HomeSearchBox";
import { AvailabilityBadge } from "./badges";

export function HomeClient({
  audit,
  rankings,
}: {
  audit: AuditReport;
  rankings: RankingsSnapshot;
}) {
  const { lang, t } = useLanguage();
  const latestSiteUpdate = SITE_CHANGELOG[0];

  const statsSummary = [
    {
      label: t("Tổng cần câu", "Total Rods"),
      value: audit.total_rods,
      hint: t("Đầy đủ tên & dữ liệu từ Wiki", "Full named catalog"),
      href: "/rods?includeOwnedOnly=1",
    },
    {
      label: t("Đang lấy được", "Obtainable Now"),
      value: audit.active_reconciled_count,
      hint: t(
        `${audit.counts_by_availability_state.AVAILABLE_NOW} mở bán · ${audit.counts_by_availability_state.CONDITIONAL} quest · ${audit.counts_by_availability_state.EVENT_ACTIVE} sự kiện`,
        `${audit.counts_by_availability_state.AVAILABLE_NOW} shop · ${audit.counts_by_availability_state.CONDITIONAL} quest · ${audit.counts_by_availability_state.EVENT_ACTIVE} event`
      ),
      href: "/rods?state=AVAILABLE_NOW,CONDITIONAL,EVENT_ACTIVE",
    },
    {
      label: t("Sự kiện Fischmas 3", "Fischmas 3 Event"),
      value: audit.counts_by_availability_state.EVENT_ACTIVE,
      hint: t("Hết hạn 09/01/2027", "Ends Jan 9, 2027"),
      href: "/rods?state=EVENT_ACTIVE",
    },
    {
      label: t("Cần đã ngừng mở", "Retired Archive"),
      value: audit.counts_by_availability_state.UNOBTAINABLE,
      hint: t("Lịch sử & UMV đã đóng", "Historical & closed quests"),
      href: "/rods?cohort=archive",
    },
  ];

  const quickTools = [
    {
      title: t("Tra cứu Cần câu", "Browse Rods"),
      desc: t("Tìm theo tên, NPC, map hoặc lọc theo chỉ số", "Search by name, NPC, map, or stat filters"),
      href: "/rods?state=AVAILABLE_NOW,CONDITIONAL,EVENT_ACTIVE",
      primary: true,
    },
    {
      title: t("Lập kế hoạch Wish (2 Slot)", "Santa's Wish Planner (2 Slots)"),
      desc: t("1 Wish sự kiện + 1 Ticket từ Quest Santa Q16", "1 Event Wish + 1 Quest Wish Ticket (Q16)"),
      href: "/wish-planner",
      primary: false,
    },
    {
      title: t("Phòng Build & Tính Lãi", "Build Lab & Profit Calc"),
      desc: t("Gắn Enchant, Relic, Mồi & xem cảnh báo giới hạn", "Test Enchants, Relics, Bait & stat caps"),
      href: "/build-lab",
      primary: false,
    },
    {
      title: t("So sánh Cần câu", "Compare Rods"),
      desc: t("Đặt tối đa 4 cây cạnh nhau xem hơn thua", "Side-by-side deltas for up to 4 rods"),
      href: "/compare?rods=masterline_rod,tryhard_rod,santas_wishkeeper",
      primary: false,
    },
  ];

  const featuredRoles = [
    {
      role: t("Săn Boss (Progress-Locked)", "Boss Hunt"),
      tab: "boss_hunt",
      leader: rankings.top_10_tables.boss_hunt[0],
    },
    {
      role: t("Cày Tiền C$/giờ", "Max Cash/Hour"),
      tab: "max_net_currency",
      leader: rankings.top_10_tables.max_net_currency[0],
    },
    {
      role: t("Sự kiện & Kẹo Peppermints", "Fischmas 3 Event"),
      tab: "peppermints_event",
      leader: rankings.top_10_tables.peppermints_event[0],
    },
    {
      role: t("Treo AFK / Macro", "AFK / Low Input"),
      tab: "afk_macro",
      leader: rankings.top_10_tables.afk_macro[0],
    },
  ];

  return (
    <div className="space-y-8">
      {/* Calm Hero + Search */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-harbor-teal/10 px-3 py-1 font-semibold text-harbor-teal">
            <span className="h-2 w-2 rounded-full bg-harbor-teal" aria-hidden="true" />
            v2.14.2 · Fischmas 3
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-parchment px-3 py-1 text-ocean-ink">
            {t("Đối chiếu Official Fisch Wiki", "Verified vs Official Fisch Wiki")}
          </span>
          <Link
            href="/updates"
            className="inline-flex items-center gap-1 rounded-full border border-brass/40 bg-brass/10 px-3 py-1 font-semibold text-ocean-ink hover:border-harbor-teal"
          >
            {t("Mới: Đã sửa dữ liệu & giao diện →", "New: Wiki Fixes & Update Log →")}
          </Link>
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold leading-snug text-ocean-ink sm:text-3xl">
          {t(
            "Sổ tay tra cứu Cần câu, Build & Sự kiện Fisch",
            "Fisch Rods, Builds & Event Planner"
          )}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate sm:text-base">
          {t(
            "Tra cứu nhanh 285 cần câu theo dữ liệu Official Wiki, tính C$/giờ, kiểm tra giới hạn Control/Weight và lập kế hoạch chọn 2 Wish chuẩn xác.",
            "Browse all 285 rods verified against the Official Fisch Wiki, simulate enchant builds & stat caps, and plan your 2 Santa's Wish picks."
          )}
        </p>

        <div className="mt-5">
          <HomeSearchBox />
        </div>
      </section>

      {/* 4 Clean Primary Actions */}
      <section aria-label={t("Công cụ chính", "Main tools")}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {quickTools.map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className={`flex min-h-[88px] flex-col justify-between rounded-2xl p-5 transition-colors duration-hover ease-harbor ${
                tool.primary
                  ? "bg-harbor-teal text-foam shadow-sm hover:bg-ocean-ink"
                  : "border border-slate/20 bg-foam text-ocean-ink hover:border-harbor-teal"
              }`}
            >
              <span className="font-display text-base font-bold">
                {tool.title} →
              </span>
              <span
                className={`mt-1.5 text-xs leading-relaxed ${
                  tool.primary ? "text-foam/85" : "text-slate"
                }`}
              >
                {tool.desc}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Clean 4-Card Catalog Overview */}
      <section aria-label={t("Tổng quan kho dữ liệu", "Catalog overview")} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t("Thống kê nhanh", "Catalog Snapshot")}
          </h2>
          <Link
            href="/research"
            className="text-xs font-semibold text-harbor-teal hover:underline"
          >
            {t("Xem kiểm định dữ liệu & nguồn →", "Data Audit & Sources →")}
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {statsSummary.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="group rounded-2xl border border-slate/20 bg-foam p-4 transition-colors hover:border-harbor-teal"
            >
              <p className="text-xs font-medium text-slate">{item.label}</p>
              <p className="metric-tabular mt-1.5 font-display text-3xl font-bold text-ocean-ink group-hover:text-harbor-teal">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate">{item.hint}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Top Picks by Role (4 clean cards instead of 6 noisy cards) */}
      <section aria-label={t("Cần mạnh nhất theo từng lối chơi", "Top picks by playstyle")} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Top đầu theo từng lối chơi", "Top #1 by Playstyle")}
            </h2>
            <p className="text-xs text-slate">
              {t(
                "Tách riêng theo từng mục đích sử dụng — không gộp chung gây nhầm lẫn.",
                "Separated by actual role instead of a misleading single tier list."
              )}
            </p>
          </div>
          <Link
            href="/rankings"
            className="text-xs font-semibold text-harbor-teal hover:underline"
          >
            {t("Xem đủ 6 bảng xếp hạng Top 10 →", "View All 6 Top-10 Tables →")}
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredRoles.map(({ role, tab, leader }) => (
            <article
              key={tab}
              className="flex flex-col justify-between rounded-2xl border border-slate/20 bg-foam p-4"
            >
              <div>
                <p className="text-xs font-semibold text-harbor-teal">{role}</p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <Link
                    href={`/rods/${leader.rod_id}`}
                    className="font-display text-lg font-bold text-ocean-ink hover:text-harbor-teal"
                  >
                    #1 {leader.canonical_name}
                  </Link>
                  <span className="metric-tabular rounded-md bg-parchment px-2 py-0.5 font-mono text-xs font-bold text-ocean-ink">
                    {leader.primary_score.toFixed(1)}/10
                  </span>
                </div>
                <div className="mt-2.5">
                  <AvailabilityBadge state={leader.availability_state} />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate/15 pt-2.5 text-xs font-semibold">
                <Link href={`/rods/${leader.rod_id}`} className="text-ocean-ink hover:text-harbor-teal">
                  {t("Chi tiết", "Details")} →
                </Link>
                <Link href={`/rankings?tab=${tab}`} className="text-harbor-teal hover:underline">
                  Top 10 →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Latest Update Log & Patch Preview */}
      <section aria-label={t("Nhật ký cập nhật mới nhất", "Latest updates")} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-harbor-teal/30 bg-foam p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md bg-harbor-teal px-2.5 py-0.5 font-mono text-xs font-semibold text-foam">
              {latestSiteUpdate.version}
            </span>
            <Link
              href="/updates"
              className="text-xs font-semibold text-harbor-teal hover:underline"
            >
              {t("Xem toàn bộ Update Log →", "View Full Update Log →")}
            </Link>
          </div>
          <h2 className="mt-3 font-display text-base font-bold text-ocean-ink">
            {latestSiteUpdate.title[lang]}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate">
            {latestSiteUpdate.summary[lang]}
          </p>
        </div>

        <div className="rounded-2xl border border-slate/20 bg-foam p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md border border-slate/25 bg-parchment px-2.5 py-0.5 font-mono text-xs font-bold text-ocean-ink">
              {GAME_PATCH_LOG[0].version}
            </span>
            <Link
              href="/updates"
              className="text-xs font-semibold text-harbor-teal hover:underline"
            >
              {t("Lịch sử Patch Game →", "Game Patch History →")}
            </Link>
          </div>
          <h2 className="mt-3 font-display text-base font-bold text-ocean-ink">
            {GAME_PATCH_LOG[0].title[lang]}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate">
            {GAME_PATCH_LOG[0].impact[lang]}
          </p>
        </div>
      </section>
    </div>
  );
}
