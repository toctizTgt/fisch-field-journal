import React from "react";
import type { CitationRecord } from "@/types";

export function CitationRow({ citation }: { citation: CitationRecord }) {
  const tierLabel =
    citation.tier === "TIER_1_OFFICIAL_WIKI"
      ? "Tier 1 · Official Wiki"
      : citation.tier === "TIER_2_PRIMARY_PATCH"
      ? "Tier 2 · Primary Patch"
      : citation.tier === "TIER_3_AGGREGATOR"
      ? "Tier 3 · Cross-Check Guide"
      : "Tier 4 · Community";

  return (
    <article className="rounded-xl border border-slate/20 bg-foam p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded border border-harbor-teal/35 bg-parchment px-2 py-0.5 font-mono text-xs font-semibold text-harbor-teal">
          {citation.evidence_id} · {tierLabel}
        </span>
        <span className="metric-tabular font-mono text-xs text-slate">
          Updated {citation.updated_at.slice(0, 10)} · Scope {citation.version_scope}
        </span>
      </div>
      <h4 className="mt-2 text-sm font-semibold text-ocean-ink">
        {citation.title}{" "}
        <span className="font-normal text-slate">— {citation.publisher}</span>
      </h4>
      <a
        href={citation.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 inline-block break-all font-mono text-xs text-harbor-teal underline decoration-harbor-teal/50 hover:text-ocean-ink"
      >
        {citation.url}
      </a>
      {citation.supported_claims.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {citation.supported_claims.map((claim) => (
            <span
              key={claim}
              className="rounded border border-slate/20 bg-parchment px-2 py-0.5 text-xs text-slate"
            >
              {claim}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
