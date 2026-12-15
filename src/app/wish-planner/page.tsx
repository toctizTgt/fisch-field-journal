import React, { Suspense } from "react";
import { loadSnapshotBundle } from "@/lib/data";
import { WishPlannerClient } from "@/components/WishPlannerClient";
import { LoadingSkeleton } from "@/components/SystemStates";

export default function WishPlannerPage() {
  const bundle = loadSnapshotBundle();
  const cf08 = bundle.conflicts.find((c) => c.conflict_id === "CF-08");
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <WishPlannerClient
        wish={bundle.wishEligibility}
        rods={bundle.rods}
        cf08={cf08}
      />
    </Suspense>
  );
}
