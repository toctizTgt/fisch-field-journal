import React from "react";
import { loadAuditReport, loadSnapshotBundle } from "@/lib/data";
import { ResearchClient } from "@/components/ResearchClient";

export default function ResearchPage() {
  const bundle = loadSnapshotBundle();
  const audit = loadAuditReport();
  return (
    <ResearchClient
      audit={audit}
      conflicts={bundle.conflicts}
      citations={bundle.evidenceLedger}
      rejectedSources={bundle.rejectedSources}
    />
  );
}
