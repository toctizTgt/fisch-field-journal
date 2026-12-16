"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  ConflictRecord,
  RodRecord,
  WishEligibilitySnapshot,
} from "@/types";
import { useLanguage } from "@/hooks/useLanguage";
import { AvailabilityBadge, WishBadge } from "./badges";
import { ConflictDiffBox } from "./ConflictDiffBox";

const QUEST_STORAGE_KEY = "ffj_santa_quests_v2142";
const OWNED_STORAGE_KEY = "ffj_owned_wish_rods_v2142";

type WishFilterTab =
  | "ALL"
  | "ELIGIBLE_OR_PROBABLE"
  | "CONFIRMED_BLACKLISTED"
  | "UNKNOWN_NOT_TESTED";

// Fixed 1 Event Wish + 1 Quest Wish Ticket = 2 Slots total
const ARCHETYPE_SLOT_DEFAULTS: Record<string, { slot1: string; ticket: string }> = {
  arch_1_under_lv500_1000: {
    slot1: "black_fairy",
    ticket: "d_r_e_d",
  },
  arch_2_mobile_high_ping: {
    slot1: "astraeus_serenade",
    ticket: "d_r_e_d",
  },
  arch_3a_hardcore_manual_pc: {
    slot1: "halibut_harpoon",
    ticket: "black_fairy",
  },
  arch_3b_afk_24_7: {
    slot1: "astraeus_serenade",
    ticket: "soulreaper",
  },
  arch_4_anti_slop_aesthetics: {
    slot1: "lullaby",
    ticket: "astraeus_serenade",
  },
};

export function WishPlannerClient({
  wish,
  rods,
  cf08,
}: {
  wish: WishEligibilitySnapshot;
  rods: RodRecord[];
  cf08?: ConflictRecord;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const [completedQuests, setCompletedQuests] = useState<number[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [playerLevel, setPlayerLevel] = useState<number>(650);
  const [showBlacklist, setShowBlacklist] = useState(false);
  const [showQuests, setShowQuests] = useState(true);

  useEffect(() => {
    try {
      const qRaw = window.localStorage.getItem(QUEST_STORAGE_KEY);
      if (qRaw) {
        const parsed = JSON.parse(qRaw);
        if (Array.isArray(parsed)) setCompletedQuests(parsed);
      }
      const oRaw = window.localStorage.getItem(OWNED_STORAGE_KEY);
      if (oRaw) {
        const parsed = JSON.parse(oRaw);
        if (Array.isArray(parsed)) setOwnedIds(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleQuest = (qNum: number) => {
    setCompletedQuests((prev) => {
      const next = prev.includes(qNum)
        ? prev.filter((n) => n !== qNum)
        : [...prev, qNum];
      try {
        window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("ffj-local-change"));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const toggleOwned = (rodId: string) => {
    setOwnedIds((prev) => {
      const next = prev.includes(rodId)
        ? prev.filter((x) => x !== rodId)
        : [...prev, rodId];
      try {
        window.localStorage.setItem(OWNED_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("ffj-local-change"));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const rodMap = useMemo(() => new Map(rods.map((r) => [r.rod_id, r])), [rods]);

  const filterTab = (searchParams.get("wish") ?? "ALL") as WishFilterTab;
  const slot1 = searchParams.get("slot1") ?? "halibut_harpoon";
  const ticketSlot = searchParams.get("ticket") ?? "black_fairy";

  const updateUrl = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("slot2");
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === "ALL") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Evaluate warnings for exact 2 slots: 1 Event Free Wish + 1 Quest Wish Ticket
  const slotWarnings = useMemo(() => {
    const warnings: string[] = [];
    const picks = [
      { label: t("Ô 1 (Wish Sự kiện)", "Slot 1 (Event Free Wish)"), id: slot1 },
      { label: t("Ô 2 (Wish Ticket Q16)", "Slot 2 (Quest Wish Ticket)"), id: ticketSlot },
    ];
    const seen = new Set<string>();
    for (const p of picks) {
      const rod = rodMap.get(p.id);
      if (!rod) continue;
      if (seen.has(p.id)) {
        warnings.push(
          t(
            `${p.label}: Bạn đang chọn trùng cây ${rod.canonical_name}.`,
            `${p.label}: Duplicate selection (${rod.canonical_name}).`
          )
        );
      }
      seen.add(p.id);

      if (ownedIds.includes(p.id)) {
        warnings.push(
          t(
            `${p.label}: ${rod.canonical_name} đã nằm trong danh sách bạn sở hữu.`,
            `${p.label}: ${rod.canonical_name} is marked as Already Owned.`
          )
        );
      }
      if (rod.wish_eligibility === "CONFIRMED_BLACKLISTED") {
        warnings.push(
          t(
            `${p.label}: ${rod.canonical_name} thuộc danh sách Cấm Wish (Non-wishable) — không thể chọn.`,
            `${p.label}: ${rod.canonical_name} is Blacklisted in Category:Non-wishable Rods.`
          )
        );
      }
      if (
        rod.availability_state === "AVAILABLE_NOW" ||
        rod.availability_state === "CONDITIONAL" ||
        rod.availability_state === "EVENT_ACTIVE"
      ) {
        warnings.push(
          t(
            `${p.label}: Phí Wish — ${rod.canonical_name} hiện vẫn cày/mua được trực tiếp trong game. Hãy ưu tiên Wish cho cần Đã ngừng mở.`,
            `${p.label}: Opportunity cost — ${rod.canonical_name} is currently obtainable in-game; save Wish slots for Retired rods.`
          )
        );
      }
      const gate = rod.acquisitions[0]?.level_gate;
      if (typeof gate === "number" && playerLevel < gate) {
        warnings.push(
          t(
            `${p.label}: Rủi ro khóa cấp — ${rod.canonical_name} yêu cầu Level ${gate} (bạn đang ở Lv ${playerLevel}). Theo tiền lệ 2025, cần vẫn bị khóa trang bị cho đến khi đủ cấp.`,
            `${p.label}: Level-Lock risk — ${rod.canonical_name} requires Lv ${gate} (your level: ${playerLevel}); 2025 precedent kept equipping locked until reaching required level.`
          )
        );
      }
    }
    return warnings;
  }, [ownedIds, playerLevel, rodMap, slot1, t, ticketSlot]);

  const selectableRods = useMemo(() => {
    const retired = rods.filter((r) => r.availability_state === "UNOBTAINABLE");
    const active = rods.filter((r) => r.availability_state !== "UNOBTAINABLE");
    return [...retired, ...active];
  }, [rods]);

  const filteredDirectory = useMemo(() => {
    return rods.filter((r) => {
      if (filterTab === "ELIGIBLE_OR_PROBABLE") {
        return (
          r.wish_eligibility === "CONFIRMED_ELIGIBLE" ||
          r.wish_eligibility === "PROBABLE_ELIGIBLE"
        );
      }
      if (filterTab === "CONFIRMED_BLACKLISTED") {
        return r.wish_eligibility === "CONFIRMED_BLACKLISTED";
      }
      if (filterTab === "UNKNOWN_NOT_TESTED") {
        return r.wish_eligibility === "UNKNOWN_NOT_TESTED";
      }
      return true;
    });
  }, [filterTab, rods]);

  const quest16Done = completedQuests.includes(16);

  return (
    <div className="space-y-7">
      {/* Clear Header + Accurate 1 + 1 = 2 Summary */}
      <header className="rounded-2xl border border-brass/50 bg-foam p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-brass/15 px-3 py-1 text-xs font-bold text-ocean-ink">
            <span className="text-brass" aria-hidden="true">★</span>
            <span>
              {t(
                "Tối đa 2 Wish: 1 Wish Sự kiện + 1 Wish Ticket (Quest Q16)",
                "2 Wishes Total: 1 Event Wish + 1 Quest Wish Ticket (Q16)"
              )}
            </span>
          </span>
          <span className="text-xs text-slate">
            {t("Danh sách cấm: 11 cần (theo Wiki)", "Wishlist Blacklist: 11 Rods")}
          </span>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
          {t("Lập kế hoạch Santa's Wish (2 Slot)", "Santa's Wish Planner (2 Slots)")}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate">
          {t(
            "Mỗi tài khoản chỉ có 1 lượt Wish miễn phí từ sự kiện Santa's Wish cộng thêm tối đa 1 Wish Ticket nhận ở Quest #16 (Workshops Past I) = tổng 2 lượt. Luật 2026 chính thức có thể thay đổi khi mở sự kiện, vì vậy hãy tránh dùng Wish vào 11 cần bị cấm hoặc cần đang mở bán.",
            "Each account gets 1 free Wish from the Santa's Wish event plus 1 Wish Ticket from Quest #16 (Workshops Past I) = 2 Wishes total. Live 2026 rules await final confirmation — avoid Blacklisted or currently obtainable rods."
          )}
        </p>
      </header>

      {/* Interactive 2-Slot Wish Allocator (1 Event Wish + 1 Quest Ticket) */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Chọn 2 cây cần cho 2 slot Wish", "Choose Your 2 Wish Picks")}
            </h2>
            <p className="text-xs text-slate">
              {t(
                "Kiểm tra tự động: trùng lặp, cần cấm Wish, cần đang mở bán và khóa cấp độ.",
                "Automatic checks for duplicates, blacklist blocks, opportunity cost, and level-locks."
              )}
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-ocean-ink">
            <span>{t("Level của bạn:", "Your Level:")}</span>
            <input
              type="number"
              min={1}
              max={5000}
              value={playerLevel}
              onChange={(e) => setPlayerLevel(Math.max(1, Number(e.target.value) || 1))}
              className="min-h-[40px] w-24 rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 font-mono text-sm text-ocean-ink"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            {
              key: "slot1",
              label: t("Slot 1 · Wish Sự Kiện (Miễn phí)", "Slot 1 · Event Free Wish"),
              val: slot1,
              sub: t("1 lượt miễn phí từ sự kiện Santa's Wish", "1 free Wish from Santa's Wish event"),
            },
            {
              key: "ticket",
              label: t("Slot 2 · Wish Ticket (Quest Santa Q16)", "Slot 2 · Wish Ticket (Santa Q16)"),
              val: ticketSlot,
              sub: quest16Done
                ? t("✓ Đã đánh dấu hoàn thành Quest Q16", "✓ Quest #16 marked complete")
                : t("Chưa mở khóa: xong Q16 Workshops Past I", "Unlock via Quest #16 Workshops Past I"),
            },
          ].map((slot) => {
            const picked = rodMap.get(slot.val);
            return (
              <div
                key={slot.key}
                className="flex flex-col justify-between rounded-xl border border-slate/20 bg-parchment p-4"
              >
                <div>
                  <label className="block text-xs font-bold text-harbor-teal">
                    {slot.label}
                  </label>
                  <p className="mt-0.5 text-xs text-slate">{slot.sub}</p>
                  <select
                    aria-label={slot.label}
                    value={slot.val}
                    onChange={(e) => updateUrl({ [slot.key]: e.target.value })}
                    className="mt-2.5 min-h-[42px] w-full rounded-xl border border-slate/25 bg-foam px-3 py-2 text-sm font-medium text-ocean-ink"
                  >
                    {selectableRods.map((r) => (
                      <option key={r.rod_id} value={r.rod_id}>
                        {r.canonical_name}
                        {r.wish_eligibility === "CONFIRMED_BLACKLISTED"
                          ? " [BLACKLIST]"
                          : r.availability_state === "UNOBTAINABLE"
                          ? " (Retired)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {picked && (
                  <div className="mt-3 space-y-2 border-t border-slate/15 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AvailabilityBadge state={picked.availability_state} />
                      <WishBadge eligibility={picked.wish_eligibility} />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-ocean-ink">
                        <input
                          type="checkbox"
                          checked={ownedIds.includes(picked.rod_id)}
                          onChange={() => toggleOwned(picked.rod_id)}
                          className="h-4 w-4 rounded border-slate/40 accent-harbor-teal"
                        />
                        <span>{t("Tôi đã có cây này", "I already own this")}</span>
                      </label>
                      <Link
                        href={`/rods/${picked.rod_id}`}
                        className="font-semibold text-harbor-teal hover:underline"
                      >
                        {t("Chi tiết →", "Details →")}
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Warnings or Ready Verdict */}
        {slotWarnings.length > 0 ? (
          <div className="mt-4 rounded-xl border border-coral/70 bg-coral/10 p-4 text-xs text-ocean-ink">
            <p className="font-bold text-coral">
              {t("Lưu ý quan trọng trước khi chốt Wish:", "Warnings on current picks:")}
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {slotWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-harbor-teal/35 bg-harbor-teal/10 p-3.5 text-xs font-semibold text-harbor-teal">
            {t(
              "✓ 2 lựa chọn hợp lệ: đều là cần Đã ngừng mở, không trùng nhau, không dính Blacklist và phù hợp Level hiện tại.",
              "✓ Clean 2-Wish plan: both picks are Retired, unique, non-blacklisted, and ready for your level."
            )}
          </div>
        )}
      </section>

      {/* 5 Role Archetype Playbooks (Fixed 1 Event + 1 Ticket) */}
      <section aria-label={t("Gợi ý theo nhóm người chơi", "Playstyle recommendations")} className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t("Gợi ý combo 2 Wish theo kiểu chơi", "Recommended 2-Wish Pairs by Playstyle")}
          </h2>
          <p className="text-xs text-slate">
            {t(
              "Bấm 'Áp dụng thử' để nạp nhanh combo 1 Wish Sự kiện + 1 Wish Ticket vào bảng trên.",
              "Click Load Plan to populate the 1 Event + 1 Ticket allocator above."
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {wish.archetype_playbooks.map((pb) => {
            const preset = ARCHETYPE_SLOT_DEFAULTS[pb.archetype_id];
            return (
              <article
                key={pb.archetype_id}
                className="flex flex-col justify-between rounded-2xl border border-slate/20 bg-foam p-4"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-ocean-ink">
                    {pb.name}
                  </h3>
                  <div className="mt-2.5 space-y-2 text-xs">
                    <div className="rounded-xl border border-slate/15 bg-parchment p-2.5">
                      <span className="font-semibold text-harbor-teal">
                        {t("Slot 1 (Wish Sự kiện):", "Slot 1 (Event Wish):")}
                      </span>
                      <p className="mt-0.5 font-medium text-ocean-ink">
                        {pb.core_picks[0]}
                      </p>
                    </div>
                    <div className="rounded-xl border border-brass/35 bg-parchment p-2.5">
                      <span className="font-semibold text-ocean-ink">
                        {t("Slot 2 (Ticket Q16):", "Slot 2 (Quest Ticket):")}
                      </span>
                      <p className="mt-0.5 text-ocean-ink">{pb.wish_ticket_pick}</p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs text-slate">{pb.level_gate_notes}</p>
                </div>

                {preset && (
                  <button
                    type="button"
                    onClick={() => updateUrl({ slot1: preset.slot1, ticket: preset.ticket })}
                    className="mt-3 min-h-[40px] rounded-xl border border-harbor-teal/40 bg-parchment px-3 py-2 text-xs font-semibold text-harbor-teal transition-colors hover:bg-harbor-teal hover:text-foam"
                  >
                    {t("Áp dụng combo này →", "Load into Planner →")}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Collapsible Blacklist (11 rods) */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t(
                `Danh sách Cấm Wish (${wish.blacklist.length} cây · Non-wishable)`,
                `Confirmed Wish Blacklist (${wish.blacklist.length} Rods)`
              )}
            </h2>
            <p className="text-xs text-slate">
              {t(
                "Đã gồm NilCaster & Rose Rend đối chiếu theo Category:Non-wishable Rods trên Wiki.",
                "Includes NilCaster & Rose Rend verified against Official Wiki Category:Non-wishable Rods."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBlacklist((v) => !v)}
            className="min-h-[38px] rounded-xl border border-slate/25 bg-parchment px-3.5 py-1.5 text-xs font-semibold text-ocean-ink hover:border-harbor-teal"
          >
            {showBlacklist
              ? t("Thu gọn ▲", "Hide ▲")
              : t(`Xem đủ ${wish.blacklist.length} cây ▼`, `Show All ${wish.blacklist.length} ▼`)}
          </button>
        </div>

        {showBlacklist && (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate/20 text-slate">
                  <th className="py-2 pr-3 font-semibold">{t("Tên cần", "Rod")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("Nhóm", "Category")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("Trạng thái", "State")}</th>
                  <th className="py-2 font-semibold">{t("Lý do", "Reason")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate/15">
                {wish.blacklist.map((b) => (
                  <tr key={b.rod_id}>
                    <td className="py-2.5 pr-3 font-semibold text-ocean-ink">
                      <Link href={`/rods/${b.rod_id}`} className="hover:text-harbor-teal hover:underline">
                        {b.canonical_name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-slate">{b.category}</td>
                    <td className="py-2.5 pr-3">
                      <AvailabilityBadge state={b.current_state} />
                    </td>
                    <td className="py-2.5 text-slate">{b.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Collapsible 17 Santa Quests Tracker */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t(
                `Chuỗi 17 Quest Santa (${completedQuests.length}/17 hoàn thành)`,
                `Santa's 17-Quest Tracker (${completedQuests.length}/17 Done)`
              )}
            </h2>
            <p className="text-xs text-slate">
              {t(
                `Tổng thưởng: 6,350 Peppermints (lãi ròng 5,350 sau Q11) · Q15 Wishkeeper · Q16 Wish Ticket · Q17 Rudolph.`,
                `Total: 6,350 Peppermints gross (5,350 net after Q11) · Q15 Wishkeeper · Q16 Wish Ticket · Q17 Rudolph.`
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuests((v) => !v)}
            className="min-h-[38px] rounded-xl border border-slate/25 bg-parchment px-3.5 py-1.5 text-xs font-semibold text-ocean-ink hover:border-harbor-teal"
          >
            {showQuests ? t("Thu gọn ▲", "Collapse ▲") : t("Mở danh sách Quest ▼", "Expand Quests ▼")}
          </button>
        </div>

        {showQuests && (
          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {wish.santa_npc.quests.map((q) => {
              const done = completedQuests.includes(q.quest_number);
              const isKey = q.quest_number >= 14;
              return (
                <label
                  key={q.quest_number}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs transition-colors ${
                    done
                      ? "border-harbor-teal/40 bg-harbor-teal/10"
                      : isKey
                      ? "border-brass/45 bg-parchment"
                      : "border-slate/15 bg-parchment"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggleQuest(q.quest_number)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-harbor-teal"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <strong className="font-display text-sm text-ocean-ink">
                        Q{q.quest_number}: {q.title}
                      </strong>
                      <span className="rounded-full bg-foam px-2 py-0.5 font-mono text-[11px] font-semibold text-harbor-teal">
                        {q.reward}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate">{q.objective}</p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Directory Filter + CF-08 Workshop Order Note */}
      <section className="rounded-2xl border border-slate/20 bg-foam p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t("Tra nhanh trạng thái Wish theo từng cây", "Wish Status Directory")}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", t("Tất cả", "All")],
                ["ELIGIBLE_OR_PROBABLE", t("Ưu tiên / Tiềm năng", "Top / Probable")],
                ["CONFIRMED_BLACKLISTED", t("Bị cấm (11)", "Blacklisted (11)")],
                ["UNKNOWN_NOT_TESTED", t("Chưa xác nhận", "Untested")],
              ] as Array<[WishFilterTab, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => updateUrl({ wish: val })}
                className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold ${
                  filterTab === val
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/25 bg-parchment text-ocean-ink hover:border-harbor-teal"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-slate/15 bg-parchment">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-foam text-slate">
              <tr className="border-b border-slate/20">
                <th className="p-2.5 font-semibold">{t("Cần câu", "Rod")}</th>
                <th className="p-2.5 font-semibold">{t("Hiện trạng", "Availability")}</th>
                <th className="p-2.5 font-semibold">{t("Trạng thái Wish", "Wish Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate/15">
              {filteredDirectory.slice(0, 80).map((r) => (
                <tr key={r.rod_id}>
                  <td className="p-2.5 font-semibold text-ocean-ink">
                    <Link href={`/rods/${r.rod_id}`} className="hover:text-harbor-teal hover:underline">
                      {r.canonical_name}
                    </Link>
                  </td>
                  <td className="p-2.5">
                    <AvailabilityBadge state={r.availability_state} />
                  </td>
                  <td className="p-2.5">
                    <WishBadge eligibility={r.wish_eligibility} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {cf08 && <ConflictDiffBox conflict={cf08} />}
    </div>
  );
}
