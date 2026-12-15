import { describe, expect, it } from "vitest";
import {
  SNAPSHOT_FREEZE_ISO,
  checkStaleEventWindows,
  countByAvailabilityState,
  evaluateFreshness,
  evaluatePlayerReadiness,
  loadSnapshotBundle,
  validateAvailabilityTransition,
} from "../src/lib";

describe("Availability State Machine, Freshness & Readiness", () => {
  const bundle = loadSnapshotBundle();
  const rodById = new Map(bundle.rods.map((r) => [r.rod_id, r]));

  it("blocks UNOBTAINABLE -> AVAILABLE_NOW without patchEvidenceId and allows with evidence", () => {
    const blocked = validateAvailabilityTransition("UNOBTAINABLE", "AVAILABLE_NOW");
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain("patch evidence_id");

    const allowed = validateAvailabilityTransition(
      "UNOBTAINABLE",
      "AVAILABLE_NOW",
      { patchEvidenceId: "EV-PATCH-215" }
    );
    expect(allowed.allowed).toBe(true);

    const scheduledBlocked = validateAvailabilityTransition(
      "SCHEDULED",
      "EVENT_ACTIVE"
    );
    expect(scheduledBlocked.allowed).toBe(false);
  });

  it("counts active states accurately while excluding SCHEDULED/CONFLICTED/UNKNOWN/OWNED_ONLY/UNOBTAINABLE", () => {
    const summary = countByAvailabilityState(bundle.rods);
    expect(summary.total).toBe(285);
    expect(summary.activeTotal).toBe(159);
    expect(summary.counts.SCHEDULED).toBe(1);
    expect(summary.counts.CONFLICTED).toBe(10);
    expect(summary.counts.UNKNOWN).toBe(1);
    expect(summary.counts.OWNED_ONLY).toBe(5);
    expect(summary.counts.UNOBTAINABLE).toBe(109);
  });

  it("enforces 24h Event/Rotation and 7d Permanent freshness thresholds", () => {
    // At snapshot freeze, everything checked at freeze is fresh
    expect(
      evaluateFreshness("EVENT_ACTIVE", SNAPSHOT_FREEZE_ISO, SNAPSHOT_FREEZE_ISO)
        .outdated
    ).toBe(false);

    // 25 hours later -> EVENT_ACTIVE is outdated, AVAILABLE_NOW is still fresh
    const plus25h = "2026-12-16T09:45:00+07:00";
    expect(
      evaluateFreshness("EVENT_ACTIVE", SNAPSHOT_FREEZE_ISO, plus25h).outdated
    ).toBe(true);
    expect(
      evaluateFreshness("AVAILABLE_NOW", SNAPSHOT_FREEZE_ISO, plus25h).outdated
    ).toBe(false);

    // 8 days later -> AVAILABLE_NOW is outdated
    const plus8d = "2026-12-23T09:45:00+07:00";
    expect(
      evaluateFreshness("AVAILABLE_NOW", SNAPSHOT_FREEZE_ISO, plus8d).outdated
    ).toBe(true);
  });

  it("flags stale event windows for Soulseamed Felina, Gift Rod, and Fischmas 3", () => {
    // At freeze (2026-12-15), 0 stale windows
    expect(checkStaleEventWindows(bundle.rods, SNAPSHOT_FREEZE_ISO)).toHaveLength(
      0
    );

    // On 2026-12-20 -> Soulseamed Felina ended (~19/12)
    const dec20 = checkStaleEventWindows(bundle.rods, "2026-12-20T12:00:00Z");
    expect(dec20.some((w) => w.rod_id === "soulseamed_felina")).toBe(true);

    // On 2026-12-25 -> Gift Rod scheduled unlock reached
    const dec25 = checkStaleEventWindows(bundle.rods, "2026-12-25T12:00:00Z");
    expect(
      dec25.some(
        (w) =>
          w.rod_id === "gift_rod" && w.type === "SCHEDULED_UNLOCK_REACHED"
      )
    ).toBe(true);

    // On 2027-01-10 -> Fischmas 3 ended (2027-01-09 17:00 UTC)
    const jan10 = checkStaleEventWindows(bundle.rods, "2027-01-10T00:00:00Z");
    expect(jan10.some((w) => w.rod_id === "santas_wishkeeper")).toBe(true);
  });

  it("evaluates player readiness gates accurately", () => {
    const northstar = rodById.get("northstar_line")!;
    expect(evaluatePlayerReadiness(northstar)).toBe("NOT_CHECKED");
    expect(
      evaluatePlayerReadiness(northstar, { level: 300, peppermints: 15_000 })
    ).toBe("LEVEL_LOCKED");
    expect(
      evaluatePlayerReadiness(northstar, { level: 600, peppermints: 5_000 })
    ).toBe("CURRENCY_SHORT");
    expect(
      evaluatePlayerReadiness(northstar, { level: 600, peppermints: 15_000 })
    ).toBe("READY");
  });
});
