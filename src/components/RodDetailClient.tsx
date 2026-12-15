"use client";

import React, { useState } from "react";
import Link from "next/link";
import type {
  CitationRecord,
  ConflictRecord,
  EnchantRecord,
  RodRecord,
} from "@/types";
import {
  AvailabilityBadge,
  ConfidenceBadge,
  EvidenceBadge,
  ReadinessBadge,
  VersionChip,
  WishBadge,
} from "./badges";
import { MetricTile } from "./MetricTile";
import { ScoreBar } from "./ScoreBar";
import { CitationRow } from "./CitationRow";
import { ConflictDiffBox } from "./ConflictDiffBox";
import { OutdatedBanner, UnknownDataNotice } from "./SystemStates";
import { useCompareTray } from "@/hooks/useCompareTray";
import { usePlayerReadiness } from "@/hooks/usePlayerReadiness";
import { evaluatePlayerReadiness } from "@/lib/availability";
import { computeOMI, getWishValue } from "@/lib/scoring";
import { SNAPSHOT_FREEZE_ISO, SNAPSHOT_VERSION } from "@/lib/constants";

function deriveVerdict(rod: RodRecord): {
  bestFor: string;
  avoidWhen: string;
  platformNote: string;
} {
  const pc = rod.scores_by_mode.MANUAL_PC;
  const ctrl = rod.stats_snapshot.control.value;
  const bestRoles: string[] = [];
  if ((pc?.boss_hunt ?? 0) >= 8.8) bestRoles.push("Progress-Locked Boss Hunts (-85% to -90%)");
  if ((pc?.money_farm ?? 0) >= 8.8) bestRoles.push("High-Yield Outcome-Tree C$/h");
  if ((pc?.event_farm ?? 0) >= 8.3) bestRoles.push("Fischmas 3 Event & Peppermints");
  if ((rod.scores_by_mode.AFK_PC?.afk_macro ?? 0) >= 8.5)
    bestRoles.push("Low-Input / AFK Stability");
  if ((pc?.xp_progression ?? 0) >= 8.4) bestRoles.push("XP & Mastery Progression");
  if (bestRoles.length === 0) {
    bestRoles.push(
      rod.availability_state === "AVAILABLE_NOW"
        ? "Standard Progression & Bestiary Indexing"
        : "Collection / Specialized Niche"
    );
  }

  const avoid: string[] = [];
  if (rod.availability_state === "UNOBTAINABLE")
    avoid.push("Looking for a currently farmable rod without Santa's Wish");
  if (rod.wish_eligibility === "CONFIRMED_BLACKLISTED")
    avoid.push("Planning Santa's Wish slots (Confirmed Blacklisted)");
  if (typeof ctrl === "number" && ctrl < 0)
    avoid.push("Playing on high-ping mobile or AFK without Control enchants");
  if (rod.rod_id === "oppressor")
    avoid.push("Touchscreen / unstable ping where missed Parry voids mutations");
  if (avoid.length === 0) {
    avoid.push("Unverified stat-cap stacking without checking Build Lab");
  }

  const mobNote =
    rod.scores_by_mode.MANUAL_MOBILE?.notes ??
    (typeof ctrl === "number" && ctrl >= 0.2
      ? "Wide catch bar (>=0.20 Control) maintains strong consistency on both PC and Mobile."
      : typeof ctrl === "number" && ctrl < 0.08
      ? "Narrow catch bar (<0.08 Control) favors Manual PC precision over Mobile touch."
      : "Standard platform handling; verify Control enchants for mobile comfort.");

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
  const { profile, enabled, updateProfile, toggleEnabled } =
    usePlayerReadiness();
  const [whyScoreOpen, setWhyScoreOpen] = useState(false);

  const selected = isSelected(rod.rod_id);
  const s = rod.stats_snapshot;
  const checkedAt = rod.acquisitions[0]?.checked_at ?? SNAPSHOT_FREEZE_ISO;

  // Detect any UNKNOWN / NOT_PUBLISHED fields for System State #2
  const missingFields: string[] = [];
  if (s.lure_speed.value === "UNKNOWN") missingFields.push("Lure Speed");
  if (s.luck.value === "UNKNOWN") missingFields.push("Luck");
  if (s.control.value === "UNKNOWN") missingFields.push("Control");
  if (s.resilience.value === "UNKNOWN") missingFields.push("Resilience");
  if (s.max_weight.value === "UNKNOWN") missingFields.push("Max Weight");
  if (rod.acquisitions[0]?.cost === "UNKNOWN") missingFields.push("Cost");
  if (rod.acquisitions[0]?.level_gate === "UNKNOWN")
    missingFields.push("Level Gate");

  const readiness = enabled
    ? evaluatePlayerReadiness(rod, profile)
    : "NOT_CHECKED";
  const verdict = deriveVerdict(rod);
  const pcScores = rod.scores_by_mode.MANUAL_PC;
  const wishInfo = getWishValue(rod);
  const liveOmi = computeOMI({
    bossHunt: pcScores?.boss_hunt,
    moneyFarm: pcScores?.money_farm,
    eventFarm: pcScores?.event_farm,
    afkMacro: pcScores?.afk_macro,
    aesthetics: pcScores?.aesthetics,
  });

  // Group mechanics strictly separating +PS, +FPS, +TPS, Slash/Stun, PB1-PB4
  const psClaims = rod.mechanic_claims.filter((m) => m.category === "PS");
  const fpsClaims = rod.mechanic_claims.filter((m) => m.category === "FPS");
  const tpsClaims = rod.mechanic_claims.filter((m) => m.category === "TPS");
  const combatClaims = rod.mechanic_claims.filter((m) =>
    ["START_PROGRESS", "INSTANT_CATCH", "SLASH", "STUN", "PB_BYPASS"].includes(
      m.category
    )
  );
  const otherClaims = rod.mechanic_claims.filter((m) =>
    ["WEIGHT_MOD", "PASSIVE", "MASTERY", "ENCHANT_SYNERGY"].includes(m.category)
  );

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="font-mono text-xs text-slate">
        <Link href="/rods" className="text-harbor-teal hover:underline">
          ← Back to Rod Index
        </Link>{" "}
        / <span>{rod.rod_id}</span>
      </nav>

      <OutdatedBanner
        availabilityState={rod.availability_state}
        checkedAt={checkedAt}
      />

      {/* 1. Large Acquisition-First Status Banner */}
      <header className="rounded-2xl border border-slate/25 bg-foam p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <AvailabilityBadge state={rod.availability_state} />
            <WishBadge eligibility={rod.wish_eligibility} />
            <ConfidenceBadge grade={s.luck.confidence_grade} />
            {rod.baseline_group && (
              <span className="rounded-md border border-slate/30 bg-parchment px-2.5 py-1 font-mono text-xs font-semibold text-ocean-ink">
                45-Anchor Group {rod.baseline_group}
              </span>
            )}
          </div>
          <VersionChip
            version={SNAPSHOT_VERSION}
            label={`Checked ${checkedAt.slice(0, 10)}`}
          />
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-[28px] font-bold leading-tight text-ocean-ink sm:text-[34px]">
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
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors duration-hover ease-harbor ${
                selected
                  ? "bg-harbor-teal text-foam"
                  : "bg-harbor-teal text-foam hover:bg-ocean-ink"
              }`}
            >
              <span>{selected ? "✓ In Compare Tray" : "+ Add to Compare"}</span>
            </button>
            <Link
              href={`/build-lab?rod=${rod.rod_id}`}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate/35 bg-parchment px-4 py-2.5 text-sm font-semibold text-ocean-ink hover:border-harbor-teal hover:text-harbor-teal"
            >
              Test in Build Lab →
            </Link>
          </div>
        </div>
      </header>

      {/* System State #2: Explicit UNKNOWN / Unextracted Telemetry Notice */}
      <UnknownDataNotice
        missingFields={missingFields}
        checkedAt={checkedAt}
        contextNote={rod.acquisitions[0]?.notes}
      />

      {/* 12-Col Layout on Desktop: Main Column (8) + Right Evidence Rail (4) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* 2. Quick Verdict */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                Quick Field Verdict
              </h2>
              <EvidenceBadge status={s.luck.evidence_status} />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-harbor-teal/30 bg-parchment p-3.5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-harbor-teal">
                  ✓ Best Suited For
                </p>
                <p className="mt-1 text-sm text-ocean-ink">{verdict.bestFor}</p>
              </div>
              <div className="rounded-lg border border-coral/50 bg-parchment p-3.5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-coral">
                  ⚠ Avoid When
                </p>
                <p className="mt-1 text-sm text-ocean-ink">{verdict.avoidWhen}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate">
              <strong className="font-semibold text-ocean-ink">
                PC vs Mobile Handling:
              </strong>{" "}
              {verdict.platformNote}
            </p>
          </section>

          {/* 3. How to Obtain (Acquisition-First) + Interactive Player Readiness */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                How to Obtain &amp; Gate Readiness
              </h2>
              <ReadinessBadge readiness={readiness} />
            </div>

            <div className="mt-3 space-y-3">
              {rod.acquisitions.map((acq, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate/20 bg-parchment p-4"
                >
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-semibold uppercase text-slate">
                        Method
                      </span>
                      <span className="font-semibold text-ocean-ink">
                        {acq.method}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold uppercase text-slate">
                        Location &amp; NPC
                      </span>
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
                      <span className="block text-xs font-semibold uppercase text-slate">
                        Cost
                      </span>
                      <span className="metric-tabular font-mono font-semibold text-ocean-ink">
                        {typeof acq.cost === "number"
                          ? `${acq.cost.toLocaleString("en-US")} ${acq.currency}`
                          : String(acq.cost)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold uppercase text-slate">
                        Level Gate
                      </span>
                      <span className="metric-tabular font-mono font-semibold text-ocean-ink">
                        {typeof acq.level_gate === "number"
                          ? `Level ${acq.level_gate}`
                          : String(acq.level_gate)}
                      </span>
                    </div>
                  </div>
                  {(acq.quest_gate || acq.bestiary_gate || acq.window || acq.notes) && (
                    <div className="mt-3 space-y-1 border-t border-slate/15 pt-2.5 text-xs text-slate">
                      {acq.quest_gate && (
                        <p>
                          <strong className="text-ocean-ink">Quest Gate:</strong>{" "}
                          {acq.quest_gate}
                        </p>
                      )}
                      {acq.bestiary_gate && (
                        <p>
                          <strong className="text-ocean-ink">Bestiary Gate:</strong>{" "}
                          {acq.bestiary_gate}
                        </p>
                      )}
                      {acq.window && (
                        <p className="metric-tabular font-mono">
                          <strong className="text-ocean-ink">Event Window:</strong>{" "}
                          {acq.window.start_at ?? "—"} → {acq.window.end_at ?? "Open"}
                          {acq.window.notes ? ` (${acq.window.notes})` : ""}
                        </p>
                      )}
                      {acq.notes && <p>{acq.notes}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Interactive Player Readiness Simulator */}
            <div className="mt-4 rounded-lg border border-slate/20 bg-parchment/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-ocean-ink">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => toggleEnabled(e.target.checked)}
                    className="h-4 w-4 accent-harbor-teal"
                  />
                  <span>Check My Account Readiness (Local Only)</span>
                </label>
              </div>
              {enabled && (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs text-slate">
                    Player Level
                    <input
                      type="number"
                      value={profile.level ?? 1}
                      onChange={(e) =>
                        updateProfile({ level: Number(e.target.value) || 0 })
                      }
                      className="metric-tabular mt-1 block min-h-[44px] w-full rounded border border-slate/30 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                  <label className="block text-xs text-slate">
                    C$ Balance
                    <input
                      type="number"
                      value={profile.currency ?? 0}
                      onChange={(e) =>
                        updateProfile({ currency: Number(e.target.value) || 0 })
                      }
                      className="metric-tabular mt-1 block min-h-[44px] w-full rounded border border-slate/30 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                  <label className="block text-xs text-slate">
                    Peppermints
                    <input
                      type="number"
                      value={profile.peppermints ?? 0}
                      onChange={(e) =>
                        updateProfile({
                          peppermints: Number(e.target.value) || 0,
                        })
                      }
                      className="metric-tabular mt-1 block min-h-[44px] w-full rounded border border-slate/30 bg-foam px-3 py-1.5 text-sm text-ocean-ink"
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* 4. Verified Base Stats (Separated from Enchants, showing Baseline -> Verified Delta) */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              Base Telemetry Stats (Unenchanted v2.14.2)
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetricTile label="Lure Speed" metric={s.lure_speed} />
              <MetricTile label="Luck" metric={s.luck} />
              <MetricTile label="Control" metric={s.control} />
              <MetricTile label="Resilience" metric={s.resilience} />
              <MetricTile label="Max Weight" metric={s.max_weight} />
              {s.durability && (
                <MetricTile label="Durability" metric={s.durability} />
              )}
              {s.line_distance && (
                <MetricTile label="Line Distance" metric={s.line_distance} />
              )}
              {s.disturbance && (
                <MetricTile label="Disturbance" metric={s.disturbance} />
              )}
            </div>

            {s.caps?.notes && (
              <div
                role="alert"
                className="mt-4 rounded-lg border-2 border-coral bg-coral/15 p-3.5 text-sm text-ocean-ink"
              >
                <strong className="font-mono text-xs uppercase tracking-wider text-coral">
                  ⚠ Hard Stat Cap / Build Trap:{" "}
                </strong>
                <span>{s.caps.notes}</span>
              </div>
            )}
          </section>

          {/* 5. Passive & Progress Taxonomy (+PS vs +FPS vs +TPS vs Slash/PB1-4 Separated) */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              Passive &amp; Progress Taxonomy (+PS / +FPS / +TPS / PB1–PB4)
            </h2>
            <p className="mt-1 text-xs text-slate">
              Standard Progress Speed (+PS) is suppressed on -85%/-90%
              Progress-Locked bosses; Forced Progress Speed (+FPS), True Progress
              Speed (+TPS), and flat slashes pierce locks differently and are
              never merged.
            </p>

            {rod.mechanic_claims.length === 0 ? (
              <p className="mt-3 rounded-lg border border-slate/20 bg-parchment p-3 font-mono text-xs text-slate">
                No verified passive/progress claims extracted in v2.14.2 snapshot.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {[
                  { title: "Standard Progress Speed (+PS)", items: psClaims },
                  { title: "Forced Progress Speed (+FPS — Pierces Boss Lock)", items: fpsClaims },
                  { title: "True Progress Speed (+TPS — Amplifies Instant Boosts)", items: tpsClaims },
                  { title: "Slashes, Stuns, Instant Catch & Passive-Block (PB1–PB4)", items: combatClaims },
                  { title: "Weight Modifiers, Mastery & Enchant Synergies", items: otherClaims },
                ]
                  .filter((g) => g.items.length > 0)
                  .map((grp) => (
                    <div
                      key={grp.title}
                      className="rounded-lg border border-slate/20 bg-parchment p-3.5"
                    >
                      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate">
                        {grp.title}
                      </h3>
                      <ul className="mt-2 space-y-2 text-sm">
                        {grp.items.map((claim) => (
                          <li
                            key={claim.id}
                            className="flex flex-wrap items-start justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              {claim.pb_level && (
                                <span className="mr-1.5 rounded border border-brass/50 bg-brass/15 px-1.5 py-0.5 font-mono text-xs font-bold">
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

          {/* 6. Innate Mutation Table */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              Innate Rod Mutations (Mutually Exclusive Pool)
            </h2>
            {rod.mutations.length === 0 ? (
              <p className="mt-2 font-mono text-xs text-slate">
                No innate rod mutations documented (or pending stat-page extraction).
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-lg border border-slate/20 bg-parchment">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-abyss text-foam">
                    <tr>
                      <th className="px-3 py-2.5 font-mono text-xs">Mutation</th>
                      <th className="px-3 py-2.5 font-mono text-xs">Multiplier</th>
                      <th className="px-3 py-2.5 font-mono text-xs">Base Chance</th>
                      <th className="px-3 py-2.5 font-mono text-xs">Priority</th>
                      <th className="px-3 py-2.5 font-mono text-xs">Condition / Evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rod.mutations.map((m) => (
                      <tr
                        key={m.mutation_name}
                        className="border-t border-slate/15 bg-foam"
                      >
                        <td className="px-3 py-2.5 font-semibold">
                          {m.mutation_name}
                        </td>
                        <td className="metric-tabular px-3 py-2.5 font-mono">
                          {typeof m.multiplier === "number"
                            ? `${m.multiplier}×`
                            : m.multiplier}
                        </td>
                        <td className="metric-tabular px-3 py-2.5 font-mono">
                          {typeof m.probability === "number"
                            ? `${(m.probability * 100).toFixed(1).replace(/\.0$/, "")}%`
                            : m.probability}
                        </td>
                        <td className="metric-tabular px-3 py-2.5 font-mono text-xs">
                          {String(m.priority)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate">
                          {m.condition ?? "Standard cast"} ·{" "}
                          <span className="font-mono">{m.evidence_status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 7. Enchants & Relics Pairing */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                Compatible Enchants &amp; Keeperbound Relics
              </h2>
              <Link
                href={`/build-lab?rod=${rod.rod_id}`}
                className="font-mono text-xs font-semibold text-harbor-teal hover:underline"
              >
                Simulate Full Loadout in Build Lab →
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recommendedEnchants.map((enc) => (
                <div
                  key={enc.enchant_id}
                  className="rounded-lg border border-slate/20 bg-parchment p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ocean-ink">
                      {enc.name}
                    </span>
                    <span className="rounded bg-foam px-2 py-0.5 font-mono text-xs text-slate">
                      {enc.slot_type}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ocean-ink">
                    {enc.effects.summary}
                  </p>
                  {enc.conflicts_or_warnings.length > 0 && (
                    <p className="mt-1.5 font-mono text-xs text-coral">
                      ⚠ {enc.conflicts_or_warnings[0]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 8. 6 Mode Scores + Separate WishValue + "Why this score?" */}
          <section className="rounded-xl border border-slate/20 bg-foam p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ocean-ink">
                Role Scores &amp; Independent WishValue
              </h2>
              <button
                type="button"
                onClick={() => setWhyScoreOpen((v) => !v)}
                aria-expanded={whyScoreOpen}
                className="min-h-[44px] rounded-lg border border-harbor-teal/40 bg-parchment px-3.5 py-1.5 text-xs font-semibold text-harbor-teal hover:bg-harbor-teal/10"
              >
                {whyScoreOpen ? "Hide 'Why this score?'" : "Why this score?"}
              </button>
            </div>

            {whyScoreOpen && (
              <div className="mt-3 rounded-lg border border-sea-glass/60 bg-parchment p-3.5 text-xs text-ocean-ink">
                <p className="font-semibold">
                  Quantitative Formula (Blueprint Section 5.1):
                </p>
                <p className="metric-tabular mt-1 font-mono">
                  OMI = 0.32×BossHunt + 0.30×(0.65×MoneyFarm + 0.35×EventFarm) +
                  0.23×AfkMacro + 0.15×Aesthetics
                </p>
                <p className="mt-1.5 text-slate">
                  Missing pillars are never re-weighted; incomplete rods return{" "}
                  <code>Insufficient evidence</code>. XP/Progression and
                  WishValue are strictly excluded from OMI so blacklisted rods
                  like Masterline Rod (OMI 9.05, WishValue 0.0) never mislead
                  Wish Ticket allocation.
                </p>
                {liveOmi.status === "INSUFFICIENT_EVIDENCE" && (
                  <p className="mt-1.5 font-mono text-coral">
                    Missing OMI pillars: {liveOmi.missingComponents.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ScoreBar
                label="Overall Meta Index (Manual PC 65/35)"
                score={pcScores?.omi}
              />
              <ScoreBar
                label="Boss Hunt / Progress-Locked"
                score={rod.scores_by_mode.BOSS?.boss_hunt ?? pcScores?.boss_hunt}
              />
              <ScoreBar
                label="Max Net C$/h (MoneyFarm)"
                score={pcScores?.money_farm}
              />
              <ScoreBar
                label="Fischmas 3 Event / Peppermints"
                score={pcScores?.event_farm}
                accent="brass"
              />
              <ScoreBar
                label="AFK Macro (PC)"
                score={rod.scores_by_mode.AFK_PC?.afk_macro ?? pcScores?.afk_macro}
              />
              <ScoreBar
                label="AFK Macro (Mobile)"
                score={rod.scores_by_mode.AFK_MOBILE?.afk_macro}
              />
              <ScoreBar
                label="XP / Progression (Separate Pillar)"
                score={pcScores?.xp_progression}
              />
              <ScoreBar
                label={`Santa's WishValue (${wishInfo.label})`}
                score={wishInfo.score}
                accent="brass"
              />
            </div>
          </section>
        </div>

        {/* 9. Right-Side Evidence & Side-by-Side Conflict Diff Rail (lg:col-span-4) */}
        <aside className="space-y-5 lg:col-span-4" aria-label="Evidence and conflict ledger">
          {conflicts.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-base font-bold text-ocean-ink">
                Active Source Conflicts ({conflicts.length})
              </h2>
              {conflicts.map((cf) => (
                <ConflictDiffBox key={cf.conflict_id} conflict={cf} />
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate/20 bg-foam p-4">
            <h2 className="font-display text-base font-bold text-ocean-ink">
              Evidence &amp; Citation Trail ({citations.length})
            </h2>
            <p className="mt-1 text-xs text-slate">
              Snapshot v{SNAPSHOT_VERSION} · Immutable audit trail
            </p>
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
