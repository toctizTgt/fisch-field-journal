import type {
  AuditReport,
  AuditRuleResult,
  RodRecord,
  SourcedMetric,
} from "@/types";
import {
  ACTIVE_COUNT_STATES,
  countByAvailabilityState,
  validateAvailabilityTransition,
} from "./availability";
import { SNAPSHOT_FREEZE_ISO, SNAPSHOT_VERSION, type SnapshotBundle } from "./data";
import { checkStaleEventWindows, evaluateFreshness } from "./freshness";
import { normalizeSearchText } from "./search";

const KNOWN_OFFLINE_DOMAINS = ["fisch.wiki", "fischepedia.com"];
const EXCLUDED_WEAPON_NAMES = [
  "Ornament Launcher",
  "Snowman's Carrot Cannon",
  "Icicle Impaler",
  "Halibut Harpoon Gun",
];

function isKnownStatValue(metric: SourcedMetric<number | "inf"> | SourcedMetric<number>): boolean {
  return metric.value === "inf" || (typeof metric.value === "number" && Number.isFinite(metric.value));
}

function validateStatUnits(rod: RodRecord): string[] {
  const errs: string[] = [];
  const s = rod.stats_snapshot;
  if (s.lure_speed.unit !== "%") errs.push(`${rod.rod_id}.lure_speed unit '${s.lure_speed.unit}' !== '%'`);
  if (s.luck.unit !== "%") errs.push(`${rod.rod_id}.luck unit '${s.luck.unit}' !== '%'`);
  if (s.resilience.unit !== "%") errs.push(`${rod.rod_id}.resilience unit '${s.resilience.unit}' !== '%'`);
  if (s.control.unit !== "decimal") errs.push(`${rod.rod_id}.control unit '${s.control.unit}' !== 'decimal'`);
  if (s.max_weight.value === "inf") {
    if (s.max_weight.unit !== "infkg") errs.push(`${rod.rod_id}.max_weight inf unit '${s.max_weight.unit}' !== 'infkg'`);
  } else if (s.max_weight.unit !== "kg" && s.max_weight.unit !== "infkg") {
    errs.push(`${rod.rod_id}.max_weight unit '${s.max_weight.unit}' !== 'kg'/'infkg'`);
  }
  return errs;
}

function findNullToZeroCoercions(rod: RodRecord): string[] {
  const errs: string[] = [];
  const s = rod.stats_snapshot;
  const metrics: Array<[string, SourcedMetric<number | "inf"> | SourcedMetric<number> | undefined]> = [
    ["lure_speed", s.lure_speed],
    ["luck", s.luck],
    ["control", s.control],
    ["resilience", s.resilience],
    ["max_weight", s.max_weight],
    ["durability", s.durability],
    ["line_distance", s.line_distance],
    ["disturbance", s.disturbance],
  ];
  for (const [k, m] of metrics) {
    if (!m) continue;
    if (
      m.evidence_status === "NOT_APPLICABLE_OR_UNKNOWN" &&
      (m.value === 0 || (m.value as unknown) === "" || (m.value as unknown) === false)
    ) {
      errs.push(`${rod.rod_id}.${k} coerced NOT_APPLICABLE_OR_UNKNOWN to ${String(m.value)}`);
    }
  }
  return errs;
}

export function isRodFullyVerifiedFor101Badge(
  rod: RodRecord,
  validEvidenceIds: Set<string>
): boolean {
  if (!ACTIVE_COUNT_STATES.has(rod.availability_state)) return false;
  if (rod.acquisitions.length === 0) return false;
  const acq = rod.acquisitions[0];
  if (
    !acq.method ||
    (!acq.location && !acq.npc) ||
    !acq.checked_at ||
    acq.evidence_ids.length === 0 ||
    !acq.evidence_ids.every((id) => validEvidenceIds.has(id))
  ) {
    return false;
  }
  const s = rod.stats_snapshot;
  return (
    isKnownStatValue(s.lure_speed) &&
    isKnownStatValue(s.luck) &&
    isKnownStatValue(s.control) &&
    isKnownStatValue(s.resilience) &&
    isKnownStatValue(s.max_weight) &&
    validateStatUnits(rod).length === 0 &&
    findNullToZeroCoercions(rod).length === 0
  );
}

/**
 * Executes all 11 QA rules defined in Blueprint Section 7.3 (Pages 68-69).
 */
export function runFullDataAudit(
  bundle: SnapshotBundle,
  nowIso = SNAPSHOT_FREEZE_ISO
): AuditReport {
  const { rods, baseline45, evidenceLedger, rejectedSources } = bundle;
  const rules: AuditRuleResult[] = [];
  const validEvidenceIds = new Set(evidenceLedger.map((e) => e.evidence_id));

  // 1. no_duplicate_rod_ids
  const seenIds = new Set<string>();
  const dupIds: string[] = [];
  for (const r of rods) {
    if (seenIds.has(r.rod_id)) dupIds.push(r.rod_id);
    seenIds.add(r.rod_id);
  }
  rules.push({
    rule: "no_duplicate_rod_ids",
    passed: dupIds.length === 0,
    severity: "critical",
    checked_count: rods.length,
    violation_count: dupIds.length,
    details: dupIds,
  });

  // 2. no_duplicate_canonical_names
  const seenNames = new Map<string, string>();
  const dupNames: string[] = [];
  for (const r of rods) {
    const norm = normalizeSearchText(r.canonical_name);
    if (seenNames.has(norm)) {
      dupNames.push(`${r.canonical_name} conflicts with ${seenNames.get(norm)}`);
    } else {
      seenNames.set(norm, r.canonical_name);
    }
  }
  rules.push({
    rule: "no_duplicate_canonical_names",
    passed: dupNames.length === 0,
    severity: "critical",
    checked_count: rods.length,
    violation_count: dupNames.length,
    details: dupNames,
  });

  // 3. active_requires_acquisition_path
  const activeRods = rods.filter((r) => ACTIVE_COUNT_STATES.has(r.availability_state));
  const missingAcq: string[] = [];
  for (const r of activeRods) {
    if (r.acquisitions.length === 0) {
      missingAcq.push(`${r.rod_id}: no acquisition paths`);
      continue;
    }
    const a = r.acquisitions[0];
    if (!a.method || (!a.location && !a.npc) || !a.checked_at || a.evidence_ids.length === 0) {
      missingAcq.push(`${r.rod_id}: incomplete acquisition fields`);
    }
  }
  rules.push({
    rule: "active_requires_acquisition_path",
    passed: missingAcq.length === 0,
    severity: "critical",
    checked_count: activeRods.length,
    violation_count: missingAcq.length,
    details: missingAcq,
  });

  // 4. no_broken_source_urls (syntactic validation + offline-domain flagging without network calls)
  const badUrls: string[] = [];
  const offlineFlagged: string[] = [];
  for (const c of evidenceLedger) {
    try {
      const u = new URL(c.url);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        badUrls.push(`${c.evidence_id}: invalid protocol ${c.url}`);
      }
      if (KNOWN_OFFLINE_DOMAINS.some((d) => u.hostname.includes(d))) {
        badUrls.push(`${c.evidence_id}: uses known offline domain ${u.hostname}`);
      }
    } catch {
      badUrls.push(`${c.evidence_id}: malformed URL ${c.url}`);
    }
  }
  for (const rej of rejectedSources) {
    try {
      const u = new URL(rej.url);
      if (KNOWN_OFFLINE_DOMAINS.some((d) => u.hostname.includes(d))) {
        offlineFlagged.push(`${rej.source_id} (${u.hostname}) quarantined in rejected_sources`);
      }
    } catch {
      badUrls.push(`${rej.source_id}: malformed URL ${rej.url}`);
    }
  }
  rules.push({
    rule: "no_broken_source_urls",
    passed: badUrls.length === 0,
    severity: "critical",
    checked_count: evidenceLedger.length + rejectedSources.length,
    violation_count: badUrls.length,
    details: [...badUrls, ...offlineFlagged],
  });

  // 5. freshness_and_verification_dates
  const outdatedDetails: string[] = [];
  for (const r of rods) {
    const checkedAt = r.acquisitions[0]?.checked_at ?? SNAPSHOT_FREEZE_ISO;
    const f = evaluateFreshness(r.availability_state, checkedAt, nowIso);
    if (f.outdated && f.reason) {
      outdatedDetails.push(`${r.rod_id}: ${f.reason}`);
    }
  }
  rules.push({
    rule: "freshness_and_verification_dates",
    passed: outdatedDetails.length === 0,
    severity: "warning",
    checked_count: rods.length,
    violation_count: outdatedDetails.length,
    details: outdatedDetails,
  });

  // 6. strict_unit_validation
  const unitViolations: string[] = [];
  for (const r of rods) {
    unitViolations.push(...validateStatUnits(r));
  }
  rules.push({
    rule: "strict_unit_validation",
    passed: unitViolations.length === 0,
    severity: "critical",
    checked_count: rods.length,
    violation_count: unitViolations.length,
    details: unitViolations,
  });

  // 7. stale_event_window_check
  const staleWindows = checkStaleEventWindows(rods, nowIso);
  rules.push({
    rule: "stale_event_window_check",
    passed: staleWindows.length === 0,
    severity: "warning",
    checked_count: rods.length,
    violation_count: staleWindows.length,
    details: staleWindows.map((w) => w.message),
  });

  // 8. no_null_to_zero_coercion
  const coercions: string[] = [];
  for (const r of rods) {
    coercions.push(...findNullToZeroCoercions(r));
  }
  rules.push({
    rule: "no_null_to_zero_coercion",
    passed: coercions.length === 0,
    severity: "critical",
    checked_count: rods.length,
    violation_count: coercions.length,
    details: coercions,
  });

  // 9. valid_availability_transitions
  const transitionErrs: string[] = [];
  const blockedCheck = validateAvailabilityTransition("UNOBTAINABLE", "AVAILABLE_NOW");
  if (blockedCheck.allowed) {
    transitionErrs.push("State machine failed to block UNOBTAINABLE -> AVAILABLE_NOW without patch evidence");
  }
  const summary = countByAvailabilityState(rods);
  const expectedActive =
    summary.counts.AVAILABLE_NOW +
    summary.counts.CONDITIONAL +
    summary.counts.EVENT_ACTIVE +
    summary.counts.ROTATION_ACTIVE;
  if (summary.activeTotal !== expectedActive) {
    transitionErrs.push("Active counter leaked non-active states");
  }
  rules.push({
    rule: "valid_availability_transitions",
    passed: transitionErrs.length === 0,
    severity: "critical",
    checked_count: rods.length,
    violation_count: transitionErrs.length,
    details: transitionErrs,
  });

  // 10. baseline_45_retention_gate
  const rodMap = new Map(rods.map((r) => [r.rod_id, r]));
  const baselineErrs: string[] = [];
  if (baseline45.rods.length !== 45) {
    baselineErrs.push(`Expected 45 baseline rods, got ${baseline45.rods.length}`);
  }
  for (const bRod of baseline45.rods) {
    const cur = rodMap.get(bRod.rod_id);
    if (!cur) {
      baselineErrs.push(`Missing baseline rod_id '${bRod.rod_id}' in rods.json`);
      continue;
    }
    const keys = ["lure_speed", "luck", "control", "resilience", "max_weight"] as const;
    for (const k of keys) {
      if (
        cur.stats_snapshot[k].baseline_input_value !==
        bRod.stats_snapshot[k].baseline_input_value
      ) {
        baselineErrs.push(
          `Baseline input value mutated on ${bRod.rod_id}.${k}`
        );
      }
    }
  }
  rules.push({
    rule: "baseline_45_retention_gate",
    passed: baselineErrs.length === 0,
    severity: "critical",
    checked_count: baseline45.rods.length,
    violation_count: baselineErrs.length,
    details: baselineErrs,
  });

  // 11. badge_release_gate
  const fullyVerifiedActiveCount = rods.filter((r) =>
    isRodFullyVerifiedFor101Badge(r, validEvidenceIds)
  ).length;
  const publish100PlusBadge = fullyVerifiedActiveCount >= 101 && badUrls.length === 0;
  rules.push({
    rule: "badge_release_gate",
    passed: true,
    severity: "warning",
    checked_count: activeRods.length,
    violation_count: 0,
    details: [
      `active_reconciled_count=${summary.activeTotal}, fully_verified_active_count=${fullyVerifiedActiveCount}, publish_100plus_badge=${publish100PlusBadge}`,
    ],
  });

  const excludedWeaponsAbsent = EXCLUDED_WEAPON_NAMES.every(
    (w) => !seenNames.has(normalizeSearchText(w))
  );

  const criticalFailures = rules.filter(
    (r) => r.severity === "critical" && !r.passed
  ).length;
  const warningsCount = rules.filter(
    (r) => r.severity === "warning" && !r.passed
  ).length;

  return {
    snapshot_version: SNAPSHOT_VERSION,
    freeze_iso: SNAPSHOT_FREEZE_ISO,
    audited_at: nowIso,
    total_rods: rods.length,
    active_reconciled_count: summary.activeTotal,
    fully_verified_active_count: fullyVerifiedActiveCount,
    publish_100plus_badge: publish100PlusBadge,
    counts_by_availability_state: summary.counts,
    baseline_45_counts: {
      total: baseline45.rods.length,
      A: baseline45.group_counts.A,
      B: baseline45.group_counts.B,
      C: baseline45.group_counts.C,
      D: baseline45.group_counts.D,
    },
    excluded_weapons_absent: excludedWeaponsAbsent,
    critical_failures: criticalFailures,
    warnings_count: warningsCount,
    rules,
  };
}
