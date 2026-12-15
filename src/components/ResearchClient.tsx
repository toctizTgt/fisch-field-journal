"use client";

import React, { useState } from "react";
import type {
  AuditReport,
  CitationRecord,
  ConflictRecord,
  RejectedSourceRecord,
} from "@/types";
import {
  PATCH_TIMELINE_V212_TO_V2142,
  SNAPSHOT_FREEZE_DISPLAY,
} from "@/lib/constants";
import { VersionChip } from "./badges";
import { ConflictDiffBox } from "./ConflictDiffBox";
import { CitationRow } from "./CitationRow";

export function ResearchClient({
  audit,
  conflicts,
  citations,
  rejectedSources,
}: {
  audit: AuditReport;
  conflicts: ConflictRecord[];
  citations: CitationRecord[];
  rejectedSources: RejectedSourceRecord[];
}) {
  const [selectedSnapshot, setSelectedSnapshot] = useState("v2.14.2");
  const [tierFilter, setTierFilter] = useState("ALL");

  const filteredCitations = citations.filter(
    (c) => tierFilter === "ALL" || c.tier === tierFilter
  );

  return (
    <div className="space-y-8">
      {/* Header + Immutable Snapshot Selector */}
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate/25 bg-foam p-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
            Provenance, Source Reconciliation &amp; Automated QA
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
            Research Ledgers, Changelog &amp; QA Scorecard
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate">
            Snapshots are strictly versioned and immutable: updating to future
            patches preserves <code>data/snapshots/v2.14.2/*.json</code> and{" "}
            <code>data/baseline/45_anchor_rods.json</code> untouched.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="snapshot-selector"
            className="block font-mono text-xs font-semibold uppercase text-slate"
          >
            Immutable Snapshot
          </label>
          <select
            id="snapshot-selector"
            value={selectedSnapshot}
            onChange={(e) => setSelectedSnapshot(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate/35 bg-parchment px-3 py-2 font-mono text-xs font-semibold text-ocean-ink metric-tabular"
          >
            <option value="v2.14.2">
              v2.14.2 · {SNAPSHOT_FREEZE_DISPLAY} (Active)
            </option>
            <option value="baseline_45">
              45_anchor_rods (v2.12.0 Anchor Baseline)
            </option>
          </select>
        </div>
      </header>

      {selectedSnapshot === "baseline_45" && (
        <div className="rounded-xl border border-sea-glass bg-foam p-4 text-xs text-ocean-ink">
          <VersionChip version="2.12.0-anchor" label="45/45 Immutable Baseline" />
          <p className="mt-2">
            All 45 Anchor Baseline rods (Group A: {audit.baseline_45_counts.A}, B:{" "}
            {audit.baseline_45_counts.B}, C: {audit.baseline_45_counts.C}, D:{" "}
            {audit.baseline_45_counts.D}) retain their original{" "}
            <code>baseline_input_value</code> fields alongside verified v2.14.2
            deltas inside <code>data/baseline/45_anchor_rods.json</code>.
          </p>
        </div>
      )}

      {/* Live Automated 11-Rule QA Scorecard from AUDIT_REPORT_v2.14.2.json */}
      <section
        id="qa-scorecard"
        className="rounded-2xl border border-slate/25 bg-foam p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
              Automated 11-Rule QA Scorecard (AUDIT_REPORT_v{audit.snapshot_version}.json)
            </h2>
            <p className="metric-tabular font-mono text-xs text-slate">
              Audited at {audit.audited_at} · Critical Failures:{" "}
              <strong>{audit.critical_failures}</strong> · Excluded Weapons
              Absent: <strong>{String(audit.excluded_weapons_absent)}</strong>
            </p>
          </div>
          <span
            className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold metric-tabular ${
              audit.publish_100plus_badge
                ? "border-harbor-teal bg-harbor-teal text-foam"
                : "border-brass bg-brass/15 text-ocean-ink"
            }`}
          >
            publish_100plus_badge: {String(audit.publish_100plus_badge)} (
            {audit.fully_verified_active_count}/101 5-stat verified)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {audit.rules.map((r, i) => (
            <div
              key={r.rule}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate/20 bg-parchment p-3.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-mono font-bold text-ocean-ink">
                  {i + 1}. {r.rule}
                </p>
                <p className="metric-tabular mt-0.5 font-mono text-slate">
                  Checked: {r.checked_count} · Violations: {r.violation_count} ·
                  Severity: {r.severity}
                </p>
                {r.details.length > 0 && (
                  <p className="mt-1 break-words font-mono text-slate">
                    {r.details.join(" | ")}
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded border px-2 py-0.5 font-mono font-bold ${
                  r.passed
                    ? "border-harbor-teal/40 bg-harbor-teal/10 text-harbor-teal"
                    : "border-coral bg-coral/15 text-coral"
                }`}
              >
                {r.passed ? "✓ PASS" : "✕ FAIL"}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Patch Timeline (v2.12.0 -> v2.14.2) */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
          Executive Patch Delta Timeline (v2.12.0 → v2.14.2)
        </h2>
        <div className="space-y-3">
          {PATCH_TIMELINE_V212_TO_V2142.map((entry) => (
            <article
              key={entry.version}
              className="rounded-xl border border-slate/20 bg-foam p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded border border-harbor-teal/40 bg-parchment px-2.5 py-0.5 font-mono text-xs font-bold text-ocean-ink metric-tabular">
                  {entry.version}
                </span>
                <span className="metric-tabular font-mono text-xs text-slate">
                  {entry.released_utc} · {entry.evidence_id}
                </span>
              </div>
              <p className="mt-2 text-sm text-ocean-ink">{entry.core_changes}</p>
              <p className="mt-1 text-xs text-slate">
                <strong className="text-ocean-ink">Meta &amp; Audit Impact:</strong>{" "}
                {entry.meta_impact}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Source Conflict Ledger (All 8 Conflicts CF-01..CF-08) */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
            Source Conflict Ledger ({conflicts.length} Documented Conflicts: CF-01 to CF-08)
          </h2>
          <p className="text-xs text-slate">
            Discrepancies between primary wiki pages, older templates, and
            community guides are never silently overwritten.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {conflicts.map((cf) => (
            <ConflictDiffBox key={cf.conflict_id} conflict={cf} />
          ))}
        </div>
      </section>

      {/* Citation Ledger */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
            Verified Citation Ledger ({filteredCitations.length} of{" "}
            {citations.length} Sources)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ALL", label: "All Tiers" },
              { id: "TIER_1_OFFICIAL_WIKI", label: "Tier 1 Wiki" },
              { id: "TIER_3_AGGREGATOR", label: "Tier 3 Guides" },
              { id: "TIER_4_COMMUNITY", label: "Tier 4 Community" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTierFilter(t.id)}
                className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tierFilter === t.id
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/30 bg-foam text-ocean-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredCitations.map((cit) => (
            <CitationRow key={cit.evidence_id} citation={cit} />
          ))}
        </div>
      </section>

      {/* Rejected-Source Ledger */}
      <section className="rounded-2xl border-2 border-coral bg-foam p-5">
        <h2 className="font-display text-lg font-bold text-ocean-ink sm:text-xl">
          Rejected-Source Quarantine Ledger ({rejectedSources.length})
        </h2>
        <p className="mt-1 text-xs text-slate">
          Sources excluded from active rod counts, Wish ticket rules, and
          economic benchmarks due to staleness, unreachable domains, false
          obtainability claims, or Policy 6.5 violations.
        </p>
        <div className="mt-4 space-y-3">
          {rejectedSources.map((rej) => (
            <article
              key={rej.source_id}
              className="rounded-xl border border-coral/50 bg-parchment p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-ocean-ink">
                  ✕ {rej.name}
                </span>
                <span className="rounded border border-coral bg-coral/15 px-2 py-0.5 font-mono text-xs font-semibold text-ocean-ink">
                  {rej.reason_code}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-slate">
                {rej.url}
              </p>
              <p className="mt-1.5 text-xs text-ocean-ink">{rej.reason_detail}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
