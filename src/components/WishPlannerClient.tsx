"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  ConflictRecord,
  RodRecord,
  WishEligibilitySnapshot,
} from "@/types";
import { AvailabilityBadge, ConfidenceBadge, WishBadge } from "./badges";
import { ConflictDiffBox } from "./ConflictDiffBox";

const QUEST_STORAGE_KEY = "ffj_santa_quests_v2142";
const OWNED_STORAGE_KEY = "ffj_owned_wish_rods_v2142";

type WishFilterTab =
  | "ALL"
  | "ELIGIBLE_OR_PROBABLE"
  | "CONFIRMED_BLACKLISTED"
  | "UNKNOWN_NOT_TESTED";

const ARCHETYPE_SLOT_DEFAULTS: Record<
  string,
  { slot1: string; slot2: string; ticket: string }
> = {
  arch_1_under_lv500_1000: {
    slot1: "black_fairy",
    slot2: "d_r_e_d",
    ticket: "migurod",
  },
  arch_2_mobile_high_ping: {
    slot1: "astraeus_serenade",
    slot2: "d_r_e_d",
    ticket: "soulreaper",
  },
  arch_3a_hardcore_manual_pc: {
    slot1: "halibut_harpoon",
    slot2: "black_fairy",
    ticket: "d_r_e_d",
  },
  arch_3b_afk_24_7: {
    slot1: "astraeus_serenade",
    slot2: "d_r_e_d",
    ticket: "soulreaper",
  },
  arch_4_anti_slop_aesthetics: {
    slot1: "black_fairy",
    slot2: "astraeus_serenade",
    ticket: "halibut_harpoon",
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

  const [completedQuests, setCompletedQuests] = useState<number[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [playerLevel, setPlayerLevel] = useState<number>(650);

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
      // Ignore
    }
  }, []);

  const toggleQuest = (qNum: number) => {
    setCompletedQuests((prev) => {
      const next = prev.includes(qNum)
        ? prev.filter((n) => n !== qNum)
        : [...prev, qNum];
      try {
        window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(next));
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
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const rodMap = useMemo(() => new Map(rods.map((r) => [r.rod_id, r])), [rods]);

  const filterTab = (searchParams.get("wish") ?? "ALL") as WishFilterTab;
  const slot1 = searchParams.get("slot1") ?? "halibut_harpoon";
  const slot2 = searchParams.get("slot2") ?? "black_fairy";
  const ticketSlot = searchParams.get("ticket") ?? "d_r_e_d";

  const updateUrl = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === "ALL") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Evaluate warnings for the 2 Core + 1 Wish Ticket slots
  const slotWarnings = useMemo(() => {
    const warnings: string[] = [];
    const picks = [
      { label: "Core Slot 1", id: slot1 },
      { label: "Core Slot 2", id: slot2 },
      { label: "Wish Ticket Slot (+1)", id: ticketSlot },
    ];
    const seen = new Set<string>();
    for (const p of picks) {
      const rod = rodMap.get(p.id);
      if (!rod) continue;
      if (seen.has(p.id)) {
        warnings.push(`${p.label}: Duplicate selection (${rod.canonical_name}).`);
      }
      seen.add(p.id);

      if (ownedIds.includes(p.id)) {
        warnings.push(
          `${p.label}: ${rod.canonical_name} is marked as Already Owned in your checklist.`
        );
      }
      if (rod.wish_eligibility === "CONFIRMED_BLACKLISTED") {
        warnings.push(
          `${p.label}: ${rod.canonical_name} is CONFIRMED_BLACKLISTED in Category:Non-wishable Rods (cannot be Wished).`
        );
      }
      if (
        rod.availability_state === "AVAILABLE_NOW" ||
        rod.availability_state === "CONDITIONAL" ||
        rod.availability_state === "EVENT_ACTIVE"
      ) {
        warnings.push(
          `${p.label}: Opportunity-cost trap — ${rod.canonical_name} is currently ${rod.availability_state} in-game; save Wish slots for retired UNOBTAINABLE rods.`
        );
      }
      const gate = rod.acquisitions[0]?.level_gate;
      if (typeof gate === "number" && playerLevel < gate) {
        warnings.push(
          `${p.label}: Level-Lock risk — ${rod.canonical_name} has a Lv ${gate} gate (your level: ${playerLevel}); 2025 precedent locked equipping high-level Wish rods until reaching level.`
        );
      }
    }
    return warnings;
  }, [ownedIds, playerLevel, rodMap, slot1, slot2, ticketSlot]);

  const filteredDirectory = useMemo(() => {
    // Focus on named rods (non-synthetic archive slots) for clean Wish inspection
    const named = rods.filter(
      (r) => !r.rod_id.startsWith("unextracted_archive_rod_")
    );
    return named.filter((r) => {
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
    <div className="space-y-8">
      {/* Prominent NOT YET LIVE / RULES UNCONFIRMED Banner */}
      <section
        role="alert"
        className="rounded-2xl border-2 border-coral bg-foam p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-md border border-coral bg-coral/15 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-ocean-ink">
            <span className="text-coral" aria-hidden="true">⚠</span>
            <span>Santa&apos;s Wish 2026: NOT YET LIVE / RULES UNCONFIRMED</span>
          </span>
          <span className="metric-tabular font-mono text-xs text-slate">
            2025 Precedent: {wish.precedent_2025.window} ({wish.precedent_2025.free_wishes_per_account} free wish + Level-Lock)
          </span>
        </div>
        <h1 className="mt-3 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
          Santa&apos;s Wish Planner &amp; Blacklist Audit
        </h1>
        <p className="mt-1.5 text-sm text-slate">
          As of snapshot freeze <code className="font-mono">2026-12-15T08:45:00+07:00</code>,
          official 2026 slot counts and newly-retired rod locks have not been
          published. Every recommendation below carries{" "}
          <strong className="font-mono text-ocean-ink">CONDITIONAL PICK</strong>{" "}
          status pending live event launch. Never assume all Limited/Unobtainable
          rods are wishable.
        </p>
      </section>

      {/* Interactive 2 Core Slots + 1 Wish Ticket Slot Configurator */}
      <section className="rounded-2xl border border-slate/25 bg-foam p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
              Interactive 2 Core Slots + 1 Wish Ticket Allocator
            </h2>
            <p className="text-xs text-slate">
              Test Level-Lock gates, blacklist blocks, and duplicate ownership
              before committing tickets.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-ocean-ink">
            <span>Your Current Level:</span>
            <input
              type="number"
              value={playerLevel}
              onChange={(e) => setPlayerLevel(Number(e.target.value) || 1)}
              className="metric-tabular min-h-[44px] w-24 rounded-lg border border-slate/35 bg-parchment px-3 py-1.5 font-mono text-sm"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { key: "slot1", title: "Core Wish Slot #1", val: slot1 },
            { key: "slot2", title: "Core Wish Slot #2", val: slot2 },
            {
              key: "ticket",
              title: `Wish Ticket Slot (+1 Free Wish)${
                quest16Done ? " · Unlocked ✓" : " · Requires Santa Q16"
              }`,
              val: ticketSlot,
            },
          ].map((s) => {
            const picked = rodMap.get(s.val);
            return (
              <div
                key={s.key}
                className="rounded-xl border border-slate/25 bg-parchment p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase text-slate">
                    {s.title}
                  </span>
                  <span className="rounded border border-brass/50 bg-brass/15 px-2 py-0.5 font-mono text-xs font-semibold text-ocean-ink">
                    CONDITIONAL PICK
                  </span>
                </div>
                <select
                  aria-label={s.title}
                  value={s.val}
                  onChange={(e) => updateUrl({ [s.key]: e.target.value })}
                  className="mt-2 min-h-[44px] w-full rounded-lg border border-slate/35 bg-foam px-3 py-2 text-sm font-semibold text-ocean-ink"
                >
                  {rods
                    .filter((r) => !r.rod_id.startsWith("unextracted_archive_rod_"))
                    .map((r) => (
                      <option key={r.rod_id} value={r.rod_id}>
                        {r.canonical_name} ({r.wish_eligibility})
                      </option>
                    ))}
                </select>
                {picked && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <WishBadge eligibility={picked.wish_eligibility} />
                    <label className="inline-flex min-h-[36px] items-center gap-1.5 text-slate">
                      <input
                        type="checkbox"
                        checked={ownedIds.includes(picked.rod_id)}
                        onChange={() => toggleOwned(picked.rod_id)}
                        className="h-4 w-4 accent-harbor-teal"
                      />
                      <span>Already Owned</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Coral Warnings for Blacklist / Level Gate / Duplicate / Permanent Trap */}
        {slotWarnings.length > 0 && (
          <div
            role="alert"
            className="mt-4 space-y-1.5 rounded-xl border-2 border-coral bg-coral/15 p-4 text-xs text-ocean-ink"
          >
            <p className="font-mono font-bold uppercase tracking-wider text-coral">
              ⚠ Slot Validation Warnings ({slotWarnings.length})
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {slotWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 4 Archetype Conditional Playbooks */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
          Archetype Allocation Playbooks (All Tagged CONDITIONAL PICK)
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {wish.archetype_playbooks.map((arch) => {
            const presetSlots = ARCHETYPE_SLOT_DEFAULTS[arch.archetype_id];
            return (
              <article
                key={arch.archetype_id}
                className="flex flex-col justify-between rounded-xl border border-slate/20 bg-foam p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-ocean-ink">
                      {arch.name}
                    </h3>
                    <span className="rounded border border-brass/50 bg-brass/15 px-2 py-0.5 font-mono text-xs font-semibold">
                      {arch.status_tag}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-ocean-ink">
                    <li>
                      <strong>Core 2 Slots:</strong> {arch.core_picks.join(" + ")}
                    </li>
                    <li>
                      <strong>3rd Ticket Slot:</strong> {arch.wish_ticket_pick}
                    </li>
                    <li>
                      <strong>Backup:</strong> {arch.backup_picks.join(", ")}
                    </li>
                  </ul>
                  <p className="mt-2 text-xs text-slate">
                    <strong>Gate &amp; Risk:</strong> {arch.level_gate_notes}{" "}
                    {arch.risk_notes}
                  </p>
                </div>
                {presetSlots && (
                  <div className="mt-3 pt-2.5 border-t border-slate/15">
                    <button
                      type="button"
                      onClick={() => updateUrl(presetSlots)}
                      className="min-h-[44px] w-full rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
                    >
                      Load Archetype into 2+1 Slots
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Category:Non-wishable Rods Official Blacklist */}
      <section className="rounded-2xl border border-slate/25 bg-foam p-5">
        <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
          Official Blacklist — Category:Non-wishable Rods (Grade A)
        </h2>
        <p className="mt-1 text-xs text-slate">
          Verified from <code>fischipedia.org/wiki/Category:Non-wishable_Rods</code>{" "}
          &amp; <code>User:Buildaroo/sandbox</code>. Note the critical 2026
          exception: <strong>Masterline Rod</strong> is confirmed blacklisted.
        </p>

        <div className="mt-3 overflow-x-auto rounded-xl border border-slate/20">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-abyss text-foam">
              <tr>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Rod
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Category
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Current State
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Wish Status
                </th>
                <th className="px-3 py-2.5 font-mono text-xs text-sea-glass">
                  Audit Evidence
                </th>
              </tr>
            </thead>
            <tbody>
              {wish.blacklist.map((b, idx) => (
                <tr
                  key={b.rod_id}
                  className={`border-t border-slate/15 ${
                    b.rod_id === "masterline_rod"
                      ? "bg-coral/15"
                      : idx % 2 === 0
                      ? "bg-foam"
                      : "bg-parchment/60"
                  }`}
                >
                  <td className="px-3 py-3 font-semibold">
                    <Link
                      href={`/rods/${b.rod_id}`}
                      className="text-ocean-ink hover:text-harbor-teal"
                    >
                      {b.canonical_name}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate">{b.category}</td>
                  <td className="px-3 py-3">
                    <AvailabilityBadge state={b.current_state} />
                  </td>
                  <td className="px-3 py-3">
                    <WishBadge eligibility={b.wish_eligibility} />
                  </td>
                  <td className="px-3 py-3 text-xs text-ocean-ink">
                    <ConfidenceBadge grade={b.evidence_grade} />{" "}
                    <span className="ml-1">{b.reason}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3-State Wish Eligibility Explorer */}
      <section className="rounded-2xl border border-slate/25 bg-foam p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            3-State Wish Eligibility Filter ({filteredDirectory.length} Named Rods)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All Named" },
                { id: "ELIGIBLE_OR_PROBABLE", label: "Eligible / Probable" },
                { id: "CONFIRMED_BLACKLISTED", label: "Confirmed Blacklisted" },
                { id: "UNKNOWN_NOT_TESTED", label: "Unknown / Untested" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => updateUrl({ wish: t.id })}
                className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  filterTab === t.id
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/30 bg-parchment text-ocean-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDirectory.slice(0, 24).map((r) => (
            <div
              key={r.rod_id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate/20 bg-parchment p-3 text-xs"
            >
              <div className="min-w-0">
                <Link
                  href={`/rods/${r.rod_id}`}
                  className="block truncate font-semibold text-ocean-ink hover:text-harbor-teal"
                >
                  {r.canonical_name}
                </Link>
                <span className="font-mono text-slate">
                  {r.availability_state}
                </span>
              </div>
              <WishBadge eligibility={r.wish_eligibility} />
            </div>
          ))}
        </div>
      </section>

      {/* 17 Santa Quests + 2 Separate Workshops Checklist */}
      <section className="space-y-4 rounded-2xl border border-slate/25 bg-foam p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
              17 Santa Quests &amp; 2 Workshops Checklist (GPS {wish.santa_npc.gps})
            </h2>
            <p className="text-xs text-slate">
              Quest 15 grants <strong>Santa&apos;s Wishkeeper</strong>; Quest 16
              (Winter Village) grants <strong>Wish Ticket (+1 Free Wish)</strong>;
              Quest 17 (Northstar Castle) grants <strong>Rudolph</strong>. Net
              chain reward: {wish.santa_npc.total_peppermints_net.toLocaleString("en-US")}{" "}
              Peppermints.
            </p>
          </div>
          <span className="metric-tabular rounded-lg border border-harbor-teal/40 bg-parchment px-3 py-1.5 font-mono text-xs font-bold text-ocean-ink">
            Completed: {completedQuests.length} / {wish.santa_npc.total_quests}
          </span>
        </div>

        {cf08 && <ConflictDiffBox conflict={cf08} />}

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {wish.santa_npc.quests.map((q) => {
            const done = completedQuests.includes(q.quest_number);
            const isMilestone = q.quest_number >= 14;
            return (
              <label
                key={q.quest_number}
                className={`flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs transition-colors ${
                  done
                    ? "border-harbor-teal bg-harbor-teal/10"
                    : isMilestone
                    ? "border-brass/50 bg-parchment"
                    : "border-slate/20 bg-parchment"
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
                    <span className="font-mono font-bold text-ocean-ink metric-tabular">
                      Q{q.quest_number}. {q.title}
                    </span>
                    <span className="rounded bg-foam px-1.5 py-0.5 font-mono text-slate">
                      {q.reward}
                    </span>
                  </div>
                  <p className="mt-1 text-slate">{q.objective}</p>
                </div>
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
