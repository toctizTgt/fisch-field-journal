import React from "react";
import { loadAuditReport, loadSnapshotBundle } from "@/lib/data";
import { HomeClient } from "@/components/HomeClient";

export default function HomePage() {
  const bundle = loadSnapshotBundle();
  const audit = loadAuditReport();
  return <HomeClient audit={audit} rankings={bundle.rankings} />;
}
