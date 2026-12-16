"use client";

import React, { useState } from "react";
import Link from "next/link";
import type {
  CitationRecord,
  ConflictRecord,
  EnchantRecord,
  RodRecord,
} from "@/types";
import { useCompareTray } from "@/hooks/useCompareTray";
import { usePlayerReadiness } from "@/hooks/usePlayerReadiness";
import { useLanguage } from "@/hooks/useLanguage";
import { evaluatePlayerReadiness } from "@/lib/availability";
import { computeOMI, getWishValue } from "@/lib/scoring";
import { SNAPSHOT_FREEZE_ISO, SNAPSHOT_VERSION } from "@/lib/constants";
import { WISH_LABELS } from "@/lib/i18n";
import {
  AvailabilityBadge,
  EvidenceBadge,
  ReadinessBadge,
  WishBadge,
} from "./badges";
import { MetricTile } from "./MetricTile";
import { ScoreBar } from "./ScoreBar";
import { CitationRow } from "./CitationRow";
import { ConflictDiffBox } from "./ConflictDiffBox";
import { OutdatedBanner, UnknownDataNotice } from "./SystemStates";

function deriveVerdict(rod: RodRecord, t: (vi: string, en: string) => string) {
  const pc = rod.scores_by_mode.MANUAL_PC;
  const ctrl = rod.stats_snapshot.control.value;
  const bestRoles: string[] = [];
  if ((pc?.boss_hunt ?? 0) >= 8.8) bestRoles.push(t("Săn Boss (-85% đến -90% lock)", "Progress-Locked Boss Hunts"));
  if ((pc?.money_farm ?? 0) >= 8.8) bestRoles.push(t("Cày Tiền C$/giờ cao", "High-Yield Cash/Hour"));
  if ((pc?.event_farm ?? 0) >= 8.3) bestRoles.push(t("Sự kiện Fischmas 3 & Kẹo", "Fischmas 3 Event"));
  if ((rod.scores_by_mode.AFK_PC?.afk_macro ?? 0) >= 8.5)
    bestRoles.push(t("Treo AFK ổn định", "AFK / Low-Input"));
  if ((pc?.xp_progression ?? 0) >= 8.4) bestRoles.push(t("Cày XP & Mastery", "XP & Mastery"));
  if (bestRoles.length === 0) {
    bestRoles.push(
      rod.availability_state === "AVAILABLE_NOW"
        ? t("Chơi thường & sưu tầm Bestiary", "Standard Progression & Bestiary")
        : t("Sưu tầm / Lối chơi đặc thù", "Collection / Niche Playstyle")
    );
  }

  const avoid: string[] = [];
  if (rod.availability_state === "UNOBTAINABLE")
    avoid.push(t("Đang tìm cần có thể cày trực tiếp (không dùng Wish)", "Need an active farmable rod without Santa's Wish"));
  if (rod.wish_eligibility === "CONFIRMED_BLACKLISTED")
    avoid.push(t("Định chọn vào slot Santa's Wish (bị cấm)", "Planning Santa's Wish (Blacklisted)"));
  if (typeof ctrl === "number" && ctrl < 0)
    avoid.push(t("Chơi Mobile ping cao hoặc treo AFK thiếu Enchant Control", "High-ping Mobile or AFK without Control"));
  if (rod.rod_id === "oppressor")
    avoid.push(t("Chơi cảm ứng dễ hụt Parry làm mất mutation", "Touchscreen / unstable ping where missed Parry hurts"));
  if (avoid.length === 0) {
    avoid.push(t("Chú ý kiểm tra giới hạn chỉ số trong Phòng Build trước khi ép Enchant", "Check Build Lab before stacking caps"));
  }

  const mobNote =
    rod.scores_by_mode.MANUAL_MOBILE?.notes ??
    (typeof ctrl === "number" && ctrl >= 0.2
      ? t("Thanh Control rộng (≥0.20), dễ điều khiển trên cả PC lẫn Mobile.", "Wide catch bar (>=0.20) plays cleanly on both PC and Mobile.")
      : typeof ctrl === "number" && ctrl < 0.08
      ? t("Thanh Control hẹp (<0.08), chơi tay trên PC dễ kiểm soát hơn Mobile.", "Narrow catch bar (<0.08) favors Manual PC over Mobile touch.")
      : t("Cảm giác câu cân bằng giữa PC và Mobile.", "Balanced handling across PC and Mobile."));

  return {
    bestFor: bestRoles.join(" · "),
    avoidWhen: avoid.join(" · "),
    platformNote: mobNote,
  };
}

export function RodDetailClient({
  rod,
  citations,
  conflicts,
  recommendedEnchants,
}: {
  rod: RodRecord;
  citations: CitationRecord[];
  conflicts: ConflictRecord[];
  recommendedEnchants: EnchantRecord[];
}) {
  const { isSelected, toggleRod } = useCompareTray();
  const { profile, enabled, updateProfile, toggleEnabled } = usePlayerReadiness();
  const { lang, t } = useLanguage();
  const [whyScoreOpen, setWhyScoreOpen] = useState(false);

  const selected = isSelected(rod.rod_id);
  const s = rod.stats_snapshot;
  const checkedAt = rod.acquisitions[0]?.checked_at ?? SNAPSHOT_FREEZE_ISO;

  const missingFields: string[] = [];
  if (s.lure_speed.value === "UNKNOWN") missingFields.push("Lure Speed");
  if (s.luck.value === "UNKNOWN") missingFields.push("Luck");
  if (s.control.value === "UNKNOWN") missingFields.push("Control");
  if (s.resilience.value === "UNKNOWN") missingFields.push("Resilience");
  if (s.max_weight.value === "UNKNOWN") missingFields.push("Max Weight");
  if (rod.acquisitions[0]?.cost === "UNKNOWN") missingFields.push(t("Giá", "Cost"));
  if (rod.acquisitions[0]?.level_gate === "UNKNOWN") missingFields.push(t("Cấp độ", "Level Gate"));

  const readiness = enabled ? evaluatePlayerReadiness(rod, profile) : "NOT_CHECKED";
  const verdict = deriveVerdict(rod, t);
  const pcScores = rod.scores_by_mode.MANUAL_PC;
  const wishInfo = getWishValue(rod);
  const liveOmi = computeOMI({
    bossHunt: pcScores?.boss_hunt,
    moneyFarm: pcScores?.money_farm,
    eventFarm: pcScores?.event_farm,
    afkMacro: pcScores?.afk_macro,
    aesthetics: pcScores?.aesthetics,
  });

  const psClaims = rod.mechanic_claims.filter((m) => m.category === "PS");
  const fpsClaims = rod.mechanic_claims.filter((m) => m.category === "FPS");
  const tpsClaims = rod.mechanic_claims.filter((m) => m.category === "TPS");
  const combatClaims = rod.mechanic_claims.filter((m) =>
    ["START_PROGRESS", "INSTANT_CATCH", "SLASH", "STUN", "PB_BYPASS"].includes(m.category)
  );
  const otherClaims = rod.mechanic_claims.filter((m) =>
    ["WEIGHT_MOD", "PASSIVE", "MASTERY", "ENCHANT_SYNERGY"].includes(m.category)
  );

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-xs font-medium text-slate">
        <Link href="/rods" className="font-semibold text-harbor-teal hover:underline">
          {t("← Quay lại danh sách Cần", "← Back to Rod Index")}
        </Link>{" "}
        / <span>{rod.canonical_name}</span>
      </nav>

      <OutdatedBanner availabilityState={rod.availability_state} checkedAt={checkedAt} />

      <header className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <AvailabilityBadge state={rod.availability_state} />
          <WishBadge eligibility={rod.wish_eligibility} />
          <EvidenceBadge status={s.luck.evidence_status} />
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-2xl font-bold leading-tight text-ocean-ink sm:text-3xl">
              {rod.canonical_name}
            </h1>
            {rod.delta_summary && (
              <p className="mt-1.5 text-sm text-slate">{rod.delta_summary}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleRod(rod.rod_id)}
              aria-pressed={selected}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-harbor-teal px-4 py-2 text-sm font-semibold text-foam transition-colors hover:bg-ocean-ink"
            >
              <span>{selected ? t("✓ Đang so sánh", "✓ Comparing") : t("+ Thêm so sánh", "+ Compare")}</span>
            </button>
            <Link
              href={`/build-lab?rod=${rod.rod_id}`}
              className="inline-flex min-h-[42px] items-center rounded-xl border border-slate/25 bg-parchment px-4 py-2 text-sm font-semibold text-ocean-ink hover:border-harbor-teal hover:text-harbor-teal"
            >
              {t("Thử trong Phòng Build →", "Open in Build Lab →")}
            </Link>
          </div>
        </div>
      </header>

      <UnknownDataNotice
        missingFields={missingFields}
        checkedAt={checkedAt}
        contextNote={rod.acquisitions[0]?.notes}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Quick Verdict */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Đánh giá nhanh", "Quick Verdict")}
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-harbor-teal/30 bg-parchment p-3.5">
                <p className="text-xs font-bold text-harbor-teal">
                  {t("✓ Nên dùng khi", "✓ Best Suited For")}
                </p>
                <p className="mt-1 text-sm text-ocean-ink">{verdict.bestFor}</p>
              </div>
              <div className="rounded-xl border border-coral/45 bg-parchment p-3.5">
                <p className="text-xs font-bold text-coral">
                  {t("⚠ Cần tránh nếu", "⚠ Avoid When")}
                </p>
                <p className="mt-1 text-sm text-ocean-ink">{verdict.avoidWhen}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate">
              <strong className="font-semibold text-ocean-ink">
                {t("PC vs Mobile:", "Platform Note:")}
              </strong>{" "}
              {verdict.platformNote}
            </p>
          </section>

          {/* How to Obtain */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                {t("Cách lấy & Điều kiện", "How to Obtain")}
              </h2>
              <ReadinessBadge readiness={readiness} />
            </div>

            <div className="mt-3 space-y-3">
              {rod.acquisitions.map((acq, idx) => (
                <div key={idx} className="rounded-xl border border-slate/15 bg-parchment p-4">
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-semibold text-slate">{t("Hình thức", "Method")}</span>
                      <span className="font-semibold text-ocean-ink">{acq.method}</span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate">{t("Vị trí & NPC", "Location & NPC")}</span>
                      <span className="text-ocean-ink">
                        {acq.location} · <strong>{acq.npc}</strong>
                      </span>
                      {acq.gps && (
                        <span className="metric-tabular mt-0.5 block font-mono text-xs text-slate">
                          GPS: {acq.gps}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate">{t("Giá", "Cost")}</span>
                      <span className="metric-tabular font-mono font-semibold text-ocean-ink">
                        {typeof acq.cost === "number"
                          ? acq.cost === 0
                            ? t("Miễn phí", "Free")
                            : `${acq.cost.toLocaleString("en-US")} ${acq.currency}`
                          : acq.cost === "NOT_APPLICABLE"
                          ? t("Quest / Sự kiện", "Quest / Event")
                          : String(acq.cost)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate">{t("Yêu cầu Level", "Level Gate")}</span>
                      <span className="metric-tabular font-mono font-semibold text-ocean-ink">
                        {typeof acq.level_gate === "number"
                          ? `Level ${acq.level_gate}`
                          : acq.level_gate === "NOT_APPLICABLE"
                          ? t("Không yêu cầu", "None")
                          : String(acq.level_gate)}
                      </span>
                    </div>
                  </div>
                  {(acq.quest_gate || acq.bestiary_gate || acq.notes) && (
                    <div className="mt-3 space-y-1 border-t border-slate/15 pt-2.5 text-xs text-slate">
                      {acq.quest_gate && (
                        <p>
                          <strong className="text-ocean-ink">Quest:</strong> {acq.quest_gate}
                        </p>
                      )}
                      {acq.bestiary_gate && (
                        <p>
                          <strong className="text-ocean-ink">Bestiary:</strong> {acq.bestiary_gate}
                        </p>
                      )}
                      {acq.notes && <p>{acq.notes}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Readiness check */}
            <div className="mt-4 rounded-xl border border-slate/15 bg-parchment/70 p-3.5">
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-semibold text-ocean-ink">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => toggleEnabled(e.target.checked)}
                  className="h-4 w-4 accent-harbor-teal"
                />
                <span>{t("Kiểm tra nick tôi đủ điều kiện lấy chưa", "Check my account readiness")}</span>
              </label>
              {enabled && (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs text-slate">
                    Level
                    <input
                      type="number"
                      value={profile.level ?? 1}
                      onChange={(e) => updateProfile({ level: Number(e.target.value) || 0 })}
                      className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                  <label className="block text-xs text-slate">
                    C$
                    <input
                      type="number"
                      value={profile.currency ?? 0}
                      onChange={(e) => updateProfile({ currency: Number(e.target.value) || 0 })}
                      className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                  <label className="block text-xs text-slate">
                    Peppermints
                    <input
                      type="number"
                      value={profile.peppermints ?? 0}
                      onChange={(e) => updateProfile({ peppermints: Number(e.target.value) || 0 })}
                      className="metric-tabular mt-1 block min-h-[40px] w-full rounded-xl border border-slate/25 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* Base Stats */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Chỉ số gốc (chưa Enchant)", "Base Stats (Unenchanted)")}
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetricTile label="Lure Speed" metric={s.lure_speed} />
              <MetricTile label="Luck" metric={s.luck} />
              <MetricTile label="Control" metric={s.control} />
              <MetricTile label="Resilience" metric={s.resilience} />
              <MetricTile label={t("Tải tối đa", "Max Weight")} metric={s.max_weight} />
              {s.durability && <MetricTile label="Durability" metric={s.durability} />}
            </div>

            {s.caps?.notes && (
              <div role="alert" className="mt-4 rounded-xl border border-coral/70 bg-coral/12 p-3.5 text-sm text-ocean-ink">
                <strong className="text-xs font-bold text-coral">
                  {t("⚠ Giới hạn cứng:", "⚠ Hard Stat Cap:")}{" "}
                </strong>
                <span>{s.caps.notes}</span>
              </div>
            )}
          </section>

          {/* Passives */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Nội tại & Tốc độ kéo (+PS / +FPS / Slash)", "Passives & Progress Mechanics")}
            </h2>
            {rod.mechanic_claims.length === 0 ? (
              <p className="mt-3 text-xs text-slate">
                {t("Chưa có nội tại đặc biệt được ghi nhận cho cần này.", "No special passive effects recorded.")}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {[
                  { title: "Standard Progress Speed (+PS)", items: psClaims },
                  { title: "Forced Progress Speed (+FPS)", items: fpsClaims },
                  { title: "True Progress Speed (+TPS)", items: tpsClaims },
                  { title: t("Chém (Slash), Stun & Nhân đôi", "Slashes, Stuns & Duplication"), items: combatClaims },
                  { title: t("Trọng lượng, Mastery & Khác", "Weight, Mastery & Other"), items: otherClaims },
                ]
                  .filter((g) => g.items.length > 0)
                  .map((grp) => (
                    <div key={grp.title} className="rounded-xl border border-slate/15 bg-parchment p-3.5">
                      <h3 className="text-xs font-bold text-harbor-teal">{grp.title}</h3>
                      <ul className="mt-2 space-y-2 text-sm">
                        {grp.items.map((claim) => (
                          <li key={claim.id} className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              {claim.pb_level && (
                                <span className="mr-1.5 rounded bg-brass/20 px-1.5 py-0.5 font-mono text-xs font-bold">
                                  {claim.pb_level}
                                </span>
                              )}
                              <span>{claim.summary}</span>
                            </div>
                            <EvidenceBadge status={claim.evidence_status} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* Mutations */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Mutation có sẵn của cần", "Innate Rod Mutations")}
            </h2>
            {rod.mutations.length === 0 ? (
              <p className="mt-2 text-xs text-slate">{t("Không có Mutation mặc định.", "No innate mutations.")}</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-xl border border-slate/15">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-abyss text-foam">
                    <tr>
                      <th className="px-3 py-2.5 text-xs">Mutation</th>
                      <th className="px-3 py-2.5 text-xs">{t("Hệ số", "Multiplier")}</th>
                      <th className="px-3 py-2.5 text-xs">{t("Tỉ lệ", "Chance")}</th>
                      <th className="px-3 py-2.5 text-xs">Priority</th>
                      <th className="px-3 py-2.5 text-xs">{t("Điều kiện", "Condition")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rod.mutations.map((m) => (
                      <tr key={m.mutation_name} className="border-t border-slate/15 bg-foam">
                        <td className="px-3 py-2.5 font-semibold">{m.mutation_name}</td>
                        <td className="metric-tabular px-3 py-2.5 font-mono">
                          {typeof m.multiplier === "number" ? `${m.multiplier}×` : "—"}
                        </td>
                        <td className="metric-tabular px-3 py-2.5 font-mono">
                          {typeof m.probability === "number"
                            ? `${(m.probability * 100).toFixed(1).replace(/\.0$/, "")}%`
                            : "—"}
                        </td>
                        <td className="metric-tabular px-3 py-2.5 font-mono text-xs">{String(m.priority)}</td>
                        <td className="px-3 py-2.5 text-xs text-slate">
                          {m.condition ?? t("Mọi lần câu", "Standard cast")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Enchants */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                {t("Enchant & Relic gợi ý", "Compatible Enchants")}
              </h2>
              <Link href={`/build-lab?rod=${rod.rod_id}`} className="text-xs font-semibold text-harbor-teal hover:underline">
                {t("Thử ghép trong Build Lab →", "Simulate in Build Lab →")}
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recommendedEnchants.map((enc) => (
                <div key={enc.enchant_id} className="rounded-xl border border-slate/15 bg-parchment p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ocean-ink">{enc.name}</span>
                    <span className="rounded-full bg-foam px-2 py-0.5 text-[11px] font-medium text-slate">
                      {enc.relic_source}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ocean-ink">{enc.effects.summary}</p>
                  {enc.conflicts_or_warnings.length > 0 && (
                    <p className="mt-1.5 text-xs text-coral">⚠ {enc.conflicts_or_warnings[0]}</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Scores */}
          <section className="rounded-2xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                {t("Điểm theo vai trò", "Scores by Playstyle")}
              </h2>
              <button
                type="button"
                onClick={() => setWhyScoreOpen((v) => !v)}
                className="min-h-[38px] rounded-xl border border-harbor-teal/40 bg-parchment px-3 py-1 text-xs font-semibold text-harbor-teal"
              >
                {whyScoreOpen ? t("Ẩn công thức ▲", "Hide formula ▲") : t("Cách tính? ▼", "Formula ▼")}
              </button>
            </div>

            {whyScoreOpen && (
              <div className="mt-3 rounded-xl border border-sea-glass/50 bg-parchment p-3.5 text-xs text-ocean-ink">
                <p className="font-mono">
                  OMI = 0.32×BossHunt + 0.30×(0.65×Money + 0.35×Event) + 0.23×AFK + 0.15×Aesthetics
                </p>
                {liveOmi.status === "INSUFFICIENT_EVIDENCE" && (
                  <p className="mt-1 text-coral">
                    {t("Thiếu thành phần:", "Missing:")} {liveOmi.missingComponents.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ScoreBar label="OMI (PC 65/35)" score={pcScores?.omi} />
              <ScoreBar label={t("Săn Boss", "Boss Hunt")} score={rod.scores_by_mode.BOSS?.boss_hunt ?? pcScores?.boss_hunt} />
              <ScoreBar label={t("Cày Tiền C$/h", "Money Farm")} score={pcScores?.money_farm} />
              <ScoreBar label={t("Sự kiện Fischmas 3", "Event Farm")} score={pcScores?.event_farm} accent="brass" />
              <ScoreBar label="AFK PC" score={rod.scores_by_mode.AFK_PC?.afk_macro ?? pcScores?.afk_macro} />
              <ScoreBar label="AFK Mobile" score={rod.scores_by_mode.AFK_MOBILE?.afk_macro} />
              <ScoreBar label={t("Cày XP / Level", "XP / Progression")} score={pcScores?.xp_progression} />
              <ScoreBar
                label={`Santa's Wish (${WISH_LABELS[rod.wish_eligibility][lang]})`}
                score={wishInfo.score}
                accent="brass"
              />
            </div>
          </section>
        </div>

        {/* Evidence Rail */}
        <aside className="space-y-5 lg:col-span-4" aria-label="Evidence">
          {conflicts.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-base font-bold text-ocean-ink">
                {t(`Tranh chấp nguồn (${conflicts.length})`, `Source Conflicts (${conflicts.length})`)}
              </h2>
              {conflicts.map((cf) => (
                <ConflictDiffBox key={cf.conflict_id} conflict={cf} />
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate/20 bg-foam p-4">
            <h2 className="font-display text-base font-bold text-ocean-ink">
              {t(`Nguồn trích dẫn (${citations.length})`, `Sources (${citations.length})`)}
            </h2>
            <p className="mt-1 text-xs text-slate">Snapshot v{SNAPSHOT_VERSION}</p>
            <div className="mt-3 space-y-3">
              {citations.map((cit) => (
                <CitationRow key={cit.evidence_id} citation={cit} />
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
