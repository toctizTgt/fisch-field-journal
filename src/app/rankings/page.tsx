import React, { Suspense } from "react";
import { loadRankingsSnapshot, loadRodsSnapshot } from "@/lib/data";
import { RankingsClient } from "@/components/RankingsClient";
import { LoadingSkeleton } from "@/components/SystemStates";

export default function RankingsPage() {
  const rankings = loadRankingsSnapshot();
  const rods = loadRodsSnapshot();
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <RankingsClient rankings={rankings} rods={rods} />
    </Suspense>
  );
}
