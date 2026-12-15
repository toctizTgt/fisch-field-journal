import React from "react";
import { notFound } from "next/navigation";
import { loadRodsSnapshot, loadSnapshotBundle } from "@/lib/data";
import { RodDetailClient } from "@/components/RodDetailClient";

export function generateStaticParams() {
  return loadRodsSnapshot().map((rod) => ({
    rod_id: rod.rod_id,
  }));
}

export default async function RodDetailPage({
  params,
}: {
  params: Promise<{ rod_id: string }>;
}) {
  const { rod_id } = await params;
  const bundle = loadSnapshotBundle();
  const rod = bundle.rods.find((r) => r.rod_id === rod_id);

  if (!rod) {
    notFound();
  }

  // Gather all cited evidence_ids across acquisitions, stats, mechanics, mutations
  const citedIds = new Set<string>();
  for (const a of rod.acquisitions) a.evidence_ids.forEach((id) => citedIds.add(id));
  rod.stats_snapshot.lure_speed.evidence_ids.forEach((id) => citedIds.add(id));
  rod.stats_snapshot.control.evidence_ids.forEach((id) => citedIds.add(id));
  for (const m of rod.mechanic_claims) m.evidence_ids.forEach((id) => citedIds.add(id));
  for (const mut of rod.mutations) mut.evidence_ids.forEach((id) => citedIds.add(id));
  rod.wish_value_score?.evidence_ids.forEach((id) => citedIds.add(id));

  const citations = bundle.evidenceLedger.filter((c) =>
    citedIds.has(c.evidence_id)
  );

  // Match any ConflictRecord mentioning this rod's canonical name
  const rodConflicts = bundle.conflicts.filter((cf) =>
    cf.entity.toLowerCase().includes(rod.canonical_name.toLowerCase())
  );

  // Pick contextual enchants (Sovereign Tier 2-3 + Sanctified + Clever)
  const priorityEnchantIds =
    rod.rod_id === "tryhard_rod"
      ? ["magnitude_might", "sanctified", "crested", "propensity_spirit"]
      : rod.rod_id === "santas_wishkeeper"
      ? ["holiday", "ribboned", "northstar", "starforged_spirit"]
      : ["starforged_spirit", "magnitude_might", "sanctified", "clever"];

  const recommendedEnchants = bundle.enchants.enchants.filter((e) =>
    priorityEnchantIds.includes(e.enchant_id)
  );

  return (
    <RodDetailClient
      rod={rod}
      citations={citations}
      conflicts={rodConflicts}
      recommendedEnchants={recommendedEnchants}
    />
  );
}
