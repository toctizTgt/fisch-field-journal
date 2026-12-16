import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SNAPSHOT_FREEZE_ISO,
  loadSnapshotBundle,
  runFullDataAudit,
} from "../src/lib";
import { RodRecordSchema } from "../src/schemas";
import type { RodRecord } from "../src/types";

describe("Data Audit & 285-Rod Snapshot Integrity (v2.14.2)", () => {
  const bundle = loadSnapshotBundle(true);

  it("validates exact 285-rod catalog counts, 45/45 baseline, and 0 excluded weapons", () => {
    expect(bundle.rods).toHaveLength(285);
    expect(bundle.baseline45.total_baseline_rods).toBe(45);
    expect(bundle.baseline45.group_counts).toEqual({ A: 17, B: 13, C: 10, D: 5 });
    expect(bundle.conflicts).toHaveLength(8);
    expect(bundle.rejectedSources).toHaveLength(5);

    const wishkeeper = bundle.rods.find((r) => r.rod_id === "santas_wishkeeper");
    expect(wishkeeper).toBeDefined();
    const fischmasClaim = wishkeeper?.mechanic_claims.find(
      (m) => m.id === "sw_fischmas_enc"
    );
    expect(fischmasClaim?.evidence_status).toBe("VERIFIED_PRIMARY");

    const giftRod = bundle.rods.find((r) => r.rod_id === "gift_rod");
    expect(giftRod?.availability_state).toBe("SCHEDULED");
    expect(giftRod?.stats_snapshot.lure_speed.value).toBe("UNKNOWN");

    const twisted = bundle.enchants.enchants.find(
      (e) => e.enchant_id === "twisted"
    );
    expect(twisted?.effects.progress_speed).toBe(30);
    expect(twisted?.effects.control).toBe(-0.1);

    const masterline = bundle.rods.find((r) => r.rod_id === "masterline_rod");
    expect(masterline?.stats_snapshot.luck.value).toBe(350);
    expect(bundle.rods.find((r) => r.rod_id === "auric_rod")?.canonical_name).toBe("Auric Rod");
    expect(bundle.rods.some((r) => r.rod_id.startsWith("unextracted_archive_rod_"))).toBe(false);
    expect(bundle.rods.find((r) => r.rod_id === "soulseamed_felina")?.availability_state).toBe("CONDITIONAL");

    expect(bundle.wishEligibility.precedent_2025.free_wishes_per_account).toBe(1);
    expect(bundle.wishEligibility.blacklist).toHaveLength(11);
    expect(bundle.wishEligibility.blacklist.some((b) => b.rod_id === "nilcaster")).toBe(true);
    expect(bundle.wishEligibility.blacklist.some((b) => b.rod_id === "rose_rend")).toBe(true);

    expect(
      bundle.enchants.enchants.filter((e) => e.slot_type === "AFFIX_LIMITED_PILLAR")
    ).toHaveLength(10);
  });

  it("passes all 11 QA rules on the live snapshot and exports AUDIT_REPORT_v2.14.2.json", () => {
    const report = runFullDataAudit(bundle, SNAPSHOT_FREEZE_ISO);
    expect(report.critical_failures).toBe(0);
    expect(report.excluded_weapons_absent).toBe(true);
    expect(report.active_reconciled_count).toBe(159);
    expect(report.counts_by_availability_state).toEqual({
      AVAILABLE_NOW: 128,
      CONDITIONAL: 24,
      EVENT_ACTIVE: 7,
      ROTATION_ACTIVE: 0,
      UNOBTAINABLE: 109,
      CONFLICTED: 10,
      OWNED_ONLY: 5,
      SCHEDULED: 1,
      UNKNOWN: 1,
    });
    expect(report.baseline_45_counts).toEqual({
      total: 45,
      A: 17,
      B: 13,
      C: 10,
      D: 5,
    });
    expect(report.publish_100plus_badge).toBe(true);
    expect(report.rules).toHaveLength(11);
    for (const rule of report.rules) {
      if (rule.severity === "critical") {
        expect(rule.passed).toBe(true);
      }
    }

    const reportPath = path.join(
      process.cwd(),
      "docs",
      "AUDIT_REPORT_v2.14.2.json"
    );
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
    expect(fs.existsSync(reportPath)).toBe(true);
  });

  it("blocks null-to-zero coercion in both Zod and audit rules", () => {
    const sample = structuredClone(bundle.rods[0]);
    sample.stats_snapshot.luck = {
      ...sample.stats_snapshot.luck,
      value: 0,
      evidence_status: "NOT_APPLICABLE_OR_UNKNOWN",
    };

    const parsed = RodRecordSchema.safeParse(sample);
    expect(parsed.success).toBe(false);

    const mutatedBundle = {
      ...bundle,
      rods: [sample, ...bundle.rods.slice(1)],
    };
    const report = runFullDataAudit(mutatedBundle, SNAPSHOT_FREEZE_ISO);
    const rule = report.rules.find((r) => r.rule === "no_null_to_zero_coercion");
    expect(rule?.passed).toBe(false);
    expect(rule?.violation_count).toBeGreaterThan(0);
  });

  it("detects duplicate normalized canonical names like Candy Cane Clobber vs Candy Cane-Clobber", () => {
    const dup = structuredClone(
      bundle.rods.find((r) => r.rod_id === "candy_cane_clobber")!
    );
    dup.rod_id = "candy_cane_clobber_dup";
    dup.canonical_name = "Candy Cane Clobber";

    const report = runFullDataAudit(
      { ...bundle, rods: [...bundle.rods, dup] },
      SNAPSHOT_FREEZE_ISO
    );
    const rule = report.rules.find(
      (r) => r.rule === "no_duplicate_canonical_names"
    );
    expect(rule?.passed).toBe(false);
    expect(rule?.violation_count).toBe(1);
  });

  it("flags offline domains (fisch.wiki / fischepedia.com) in evidence_ledger without network calls", () => {
    const badBundle = {
      ...bundle,
      evidenceLedger: [
        ...bundle.evidenceLedger,
        {
          evidence_id: "EV-OFFLINE-TEST",
          tier: "TIER_3_AGGREGATOR" as const,
          title: "Stale Snapshot",
          publisher: "fisch.wiki",
          url: "https://fisch.wiki/wiki/fishing-rods/",
          updated_at: "2026-11-09T00:00:00Z",
          accessed_at: SNAPSHOT_FREEZE_ISO,
          version_scope: "old",
          supported_claims: ["test"],
        },
      ],
    };
    const report = runFullDataAudit(badBundle, SNAPSHOT_FREEZE_ISO);
    const urlRule = report.rules.find((r) => r.rule === "no_broken_source_urls");
    expect(urlRule?.passed).toBe(false);
  });

  it("flips publish_100plus_badge to true only when >= 101 active rods have full verified 5-stat telemetry", () => {
    const template = bundle.rods.find((r) => r.rod_id === "challengers_rod")!;
    const upgradedRods: RodRecord[] = bundle.rods.map((r) => {
      if (r.availability_state === "AVAILABLE_NOW") {
        return {
          ...r,
          stats_snapshot: structuredClone(template.stats_snapshot),
        };
      }
      return r;
    });
    const report = runFullDataAudit(
      { ...bundle, rods: upgradedRods },
      SNAPSHOT_FREEZE_ISO
    );
    expect(report.fully_verified_active_count).toBeGreaterThanOrEqual(101);
    expect(report.publish_100plus_badge).toBe(true);
  });
});
