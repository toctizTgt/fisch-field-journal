import React, { Suspense } from "react";
import {
  loadEnchantsSnapshot,
  loadMutationsSnapshot,
  loadRodsSnapshot,
} from "@/lib/data";
import { BuildLabClient } from "@/components/BuildLabClient";
import { LoadingSkeleton } from "@/components/SystemStates";

export default function BuildLabPage() {
  const rods = loadRodsSnapshot();
  const enchantsSnap = loadEnchantsSnapshot();
  const mutationsSnap = loadMutationsSnapshot();
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <BuildLabClient
        rods={rods}
        enchantsSnap={enchantsSnap}
        mutationsSnap={mutationsSnap}
      />
    </Suspense>
  );
}
