import React, { Suspense } from "react";
import { loadRodsSnapshot } from "@/lib/data";
import { RodCompareClient } from "@/components/RodCompareClient";
import { LoadingSkeleton } from "@/components/SystemStates";

export default function ComparePage() {
  const rods = loadRodsSnapshot();
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <RodCompareClient allRods={rods} />
    </Suspense>
  );
}
