import React from "react";
import Link from "next/link";
import { loadAuditReport, loadSnapshotBundle } from "@/lib/data";
import {
  PATCH_TIMELINE_V212_TO_V2142,
  SNAPSHOT_FREEZE_DISPLAY,
  SNAPSHOT_VERSION,
} from "@/lib/constants";
import {
  AvailabilityBadge,
  ConfidenceBadge,
  VersionChip,
} from "@/components/badges";
import { HomeSearchBox } from "@/components/HomeSearchBox";

export default function HomePage() {
  const bundle = loadSnapshotBundle();
  const audit = loadAuditReport();
  const { rankings } = bundle;

  const conflictedAndUnknown =
    audit.counts_by_availability_state.CONFLICTED +
    audit.counts_by_availability_state.UNKNOWN;

  const counters = [
    {
      label: "Documented Catalog",
      value: audit.total_rods,
      sub: "0 duplicates · 4 weapons excluded",
      href: "/rods?includeOwnedOnly=1",
      sourceTag: "EV-WIKI-RODS",
    },
    {
      label: "Reconciled Active",
      value: audit.active_reconciled_count,
      sub: `${audit.counts_by_availability_state.AVAILABLE_NOW} Open · ${audit.counts_by_availability_state.CONDITIONAL} Gated · ${audit.counts_by_availability_state.EVENT_ACTIVE} Event`,
      href: "/rods?state=AVAILABLE_NOW,CONDITIONAL,EVENT_ACTIVE",
      sourceTag: "EV-WIKI-CAT-OBTAINABLE",
    },
    {
      label: "Event Active (Live)",
      value: audit.counts_by_availability_state.EVENT_ACTIVE,
      sub: "7 Fischmas 3 + Soulseamed Felina",
      href: "/rods?state=EVENT_ACTIVE",
      sourceTag: "EV-WIKI-214",
    },
    {
      label: "Retired Archive",
      value: audit.counts_by_availability_state.UNOBTAINABLE,
      sub: "Historical & v2.14.0 UMV closures",
      href: "/rods?cohort=archive",
      sourceTag: "EV-WIKI-RODS",
    },
    {
      label: "Conflicted / Unknown",
      value: conflictedAndUnknown,
      sub: `${audit.counts_by_availability_state.CONFLICTED} Conflicted · ${audit.counts_by_availability_state.UNKNOWN} Unknown`,
      href: "/rods?state=CONFLICTED,UNKNOWN",
      sourceTag: "CF-01..CF-08",
    },
  ];

  const roleCards = [
    {
      roleTitle: "Boss Hunt / Progress-Locked (-85% to -90%)",
      tab: "boss_hunt",
      leader: rankings.top_10_tables.boss_hunt[0],
      metricLabel: "BossHunt",
    },
    {
      roleTitle: "Max Net C$/h (Outcome-Tree Model)",
      tab: "max_net_currency",
      leader: rankings.top_10_tables.max_net_currency[0],
      metricLabel: "MoneyFarm",
    },
    {
      roleTitle: "Fischmas 3 Event & Peppermints/h",
      tab: "peppermints_event",
      leader: rankings.top_10_tables.peppermints_event[0],
      metricLabel: "EventFarm",
    },
    {
      roleTitle: "AFK Macro / Low-Interaction (PC & Mobile)",
      tab: "afk_macro",
      leader: rankings.top_10_tables.afk_macro[0],
      metricLabel: "AFK PC",
    },
    {
      roleTitle: "XP & Level Progression",
      tab: "xp_progression",
      leader: rankings.top_10_tables.xp_progression[0],
      metricLabel: "XP/Prog",
    },
    {
      roleTitle: "Anti-Slop Aesthetics & Wish Shortlist",
      tab: "anti_slop_aesthetics",
      leader: rankings.top_10_tables.anti_slop_aesthetics[0],
      metricLabel: "Anti-Slop",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Status Strip */}
      <section
        aria-label="Snapshot live status strip"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate/25 bg-abyss px-4 py-3 text-foam"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono metric-tabular">
          <VersionChip version={SNAPSHOT_VERSION} label={SNAPSHOT_FREEZE_DISPLAY} />
          <span className="inline-flex items-center gap-1.5 rounded-md border border-brass/60 bg-brass/20 px-2.5 py-1 text-foam">
            <span className="text-brass" aria-hidden="true">★</span>
            <span>Fischmas 3 Live (Ends 09 Jan 2027)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-coral/70 bg-coral/20 px-2.5 py-1 text-foam">
            <span className="text-coral" aria-hidden="true">⚠</span>
            <span>Santa&apos;s Wish: Not Yet Live</span>
          </span>
        </div>

        {/* Strict Audit Release Gate for 100+ Obtainable Badge */}
        <div className="font-mono text-xs metric-tabular">
          {audit.publish_100plus_badge ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-sea-glass bg-harbor-teal px-2.5 py-1 font-semibold text-foam">
              <span>✓</span>
              <span>100+ Obtainable Verified</span>
            </span>
          ) : (
            <Link
              href="/research#qa-scorecard"
              className="inline-flex items-center gap-1.5 rounded-md border border-foam/25 bg-ocean-ink px-2.5 py-1 text-foam/85 hover:border-sea-glass"
              title="100+ badge withheld until >=101 active rods pass 5-stat primary extraction"
            >
              <span aria-hidden="true">◷</span>
              <span>
                5-Stat Gate: {audit.fully_verified_active_count}/101 Verified
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* Hero Header & Global Search */}
      <section className="space-y-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
            Harbor Field Journal · Immutable Telemetry
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight text-ocean-ink sm:text-[32px] lg:text-[36px]">
            Roblox Fisch v2.14.2 Field Reference &amp; Audit Ledger
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-slate sm:text-base">
            Evidence-graded rod telemetry, non-double-counting C$/h outcome trees,
            stat-cap Build Lab validation, and transparent source conflict tracking.
            Zero fabricated stats; unextracted fields remain strictly{" "}
            <code className="rounded bg-foam px-1.5 py-0.5 font-mono text-xs text-ocean-ink">
              UNKNOWN
            </code>
            .
          </p>
        </div>

        <HomeSearchBox />
      </section>

      {/* 5 Source-Linked Audit Counters */}
      <section aria-label="Catalog audit counters">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
            9-State Reconciled Catalog Counters
          </h2>
          <Link
            href="/research"
            className="font-mono text-xs font-semibold text-harbor-teal hover:underline"
          >
            View 11-Rule Audit Report →
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {counters.map((c) => (
            <Link
              key={c.label}
              href={c.href}
              className="group flex flex-col justify-between rounded-xl border border-slate/20 bg-foam p-4 transition-colors duration-hover ease-harbor hover:border-harbor-teal"
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate">
                    {c.label}
                  </span>
                  <span className="rounded bg-parchment px-1.5 py-0.5 font-mono text-xs text-slate">
                    {c.sourceTag}
                  </span>
                </div>
                <p className="metric-tabular mt-2 font-mono text-3xl font-bold text-ocean-ink group-hover:text-harbor-teal">
                  {c.value}
                </p>
              </div>
              <p className="mt-2 text-xs text-slate">{c.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 4 Quick Actions (Sole Primary CTA = Harbor Teal) */}
      <section aria-label="Quick field actions" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/rods?state=AVAILABLE_NOW,CONDITIONAL,EVENT_ACTIVE"
          className="flex min-h-[56px] flex-col justify-center rounded-xl bg-harbor-teal p-4 text-foam shadow-sm transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
        >
          <span className="font-display text-base font-bold">
            Browse 159 Active Rods →
          </span>
          <span className="mt-0.5 text-xs text-foam/85">
            13 filters, progression sort, negative Control support
          </span>
        </Link>

        <Link
          href="/wish-planner"
          className="flex min-h-[56px] flex-col justify-center rounded-xl border border-slate/25 bg-foam p-4 text-ocean-ink transition-colors duration-hover ease-harbor hover:border-harbor-teal"
        >
          <span className="font-display text-base font-bold">
            Santa&apos;s Wish Planner →
          </span>
          <span className="mt-0.5 text-xs text-slate">
            Blacklist audit, 17 quests &amp; 2+1 conditional slots
          </span>
        </Link>

        <Link
          href="/build-lab"
          className="flex min-h-[56px] flex-col justify-center rounded-xl border border-slate/25 bg-foam p-4 text-ocean-ink transition-colors duration-hover ease-harbor hover:border-harbor-teal"
        >
          <span className="font-display text-base font-bold">
            Build Lab &amp; Stat Caps →
          </span>
          <span className="mt-0.5 text-xs text-slate">
            Sovereign/Affix configurator &amp; cap trap warnings
          </span>
        </Link>

        <Link
          href="/compare?rods=masterline_rod,tryhard_rod,santas_wishkeeper"
          className="flex min-h-[56px] flex-col justify-center rounded-xl border border-slate/25 bg-foam p-4 text-ocean-ink transition-colors duration-hover ease-harbor hover:border-harbor-teal"
        >
          <span className="font-display text-base font-bold">
            Side-by-Side Compare →
          </span>
          <span className="mt-0.5 text-xs text-slate">
            5 modes, pinned baseline deltas, mobile stacked cards
          </span>
        </Link>
      </section>

      {/* 6 Role-Based Meta Snapshot Cards (Never "Best Overall" without mode) */}
      <section aria-label="Role-separated meta snapshot">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
              Role-Separated Meta Snapshot (v2.14.2)
            </h2>
            <p className="text-xs text-slate">
              Rankings are strictly separated by role, input platform, and confidence
              grade — no single rod is declared &ldquo;Best Overall&rdquo; without mode context.
            </p>
          </div>
          <Link
            href="/rankings"
            className="font-mono text-xs font-semibold text-harbor-teal hover:underline"
          >
            All 6 Top-10 Tables &amp; Sensitivity →
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {roleCards.map(({ roleTitle, tab, leader, metricLabel }) => (
            <article
              key={tab}
              className="flex flex-col justify-between rounded-xl border border-slate/20 bg-foam p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate">
                    {roleTitle}
                  </span>
                  <ConfidenceBadge grade={leader.confidence_grade} />
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <Link
                    href={`/rods/${leader.rod_id}`}
                    className="font-display text-lg font-bold text-ocean-ink hover:text-harbor-teal"
                  >
                    #1 {leader.canonical_name}
                  </Link>
                  <span className="metric-tabular rounded border border-harbor-teal/35 bg-parchment px-2 py-0.5 font-mono text-xs font-bold text-ocean-ink">
                    {metricLabel}: {leader.primary_score.toFixed(1)}
                  </span>
                </div>
                <div className="mt-2">
                  <AvailabilityBadge state={leader.availability_state} />
                </div>
                <p className="mt-2.5 text-xs text-slate">
                  {leader.mechanism_pillar}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate/15 flex items-center justify-between text-xs font-semibold">
                <Link
                  href={`/rods/${leader.rod_id}`}
                  className="min-h-[36px] inline-flex items-center text-ocean-ink hover:text-harbor-teal"
                >
                  Rod Telemetry →
                </Link>
                <Link
                  href={`/rankings?tab=${tab}`}
                  className="min-h-[36px] inline-flex items-center text-harbor-teal hover:underline"
                >
                  Full Top 10 →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Recent Patch Deltas (v2.12.0 -> v2.14.2) */}
      <section aria-label="Recent patch deltas">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
            Recent Patch Deltas (v2.12.0 → v2.14.2)
          </h2>
          <Link
            href="/research"
            className="font-mono text-xs font-semibold text-harbor-teal hover:underline"
          >
            Full Changelog &amp; 8 Conflicts →
          </Link>
        </div>

        <div className="mt-3 space-y-3">
          {PATCH_TIMELINE_V212_TO_V2142.slice(0, 3).map((p) => (
            <article
              key={p.version}
              className="rounded-xl border border-slate/20 bg-foam p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded border border-harbor-teal/40 bg-parchment px-2.5 py-0.5 font-mono text-xs font-bold text-ocean-ink metric-tabular">
                  {p.version}
                </span>
                <span className="font-mono text-xs text-slate metric-tabular">
                  {p.released_utc} · {p.evidence_id}
                </span>
              </div>
              <p className="mt-2 text-sm text-ocean-ink">{p.core_changes}</p>
              <p className="mt-1 text-xs text-slate">
                <strong className="font-semibold text-ocean-ink">
                  Meta Impact:
                </strong>{" "}
                {p.meta_impact}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
