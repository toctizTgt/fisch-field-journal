import React, { Suspense } from "react";
import { loadRodsSnapshot } from "@/lib/data";
import { RodIndexClient } from "@/components/RodIndexClient";
import { LoadingSkeleton } from "@/components/SystemStates";

export default function RodsIndexPage() {
  const rods = loadRodsSnapshot();
  return (
    <Suspense fallback={<LoadingSkeleton rows={8} />}>
      <RodIndexClient rods={rods} />
    </Suspense>
  );
}
