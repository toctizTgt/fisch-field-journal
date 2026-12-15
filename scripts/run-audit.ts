import fs from "node:fs";
import path from "node:path";
import { loadSnapshotBundle, runFullDataAudit } from "../src/lib";

function main(): void {
  const bundle = loadSnapshotBundle(true);
  const report = runFullDataAudit(bundle);

  const docsDir = path.join(process.cwd(), "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const outPath = path.join(docsDir, "AUDIT_REPORT_v2.14.2.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log("Audit Report written to:", outPath);
  console.log("Total Rods:", report.total_rods);
  console.log("Active Reconciled:", report.active_reconciled_count);
  console.log("Fully Verified Active (5-stat):", report.fully_verified_active_count);
  console.log("publish_100plus_badge:", report.publish_100plus_badge);
  console.log("Counts by State:", JSON.stringify(report.counts_by_availability_state));
  console.log("Critical Failures:", report.critical_failures);

  if (report.critical_failures > 0 || !report.excluded_weapons_absent) {
    console.error("Audit failed with critical errors!");
    process.exit(1);
  }
}

main();
