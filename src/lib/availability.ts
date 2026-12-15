import type {
  AvailabilityState,
  PlayerReadiness,
  RodRecord,
} from "@/types";

export const ALL_AVAILABILITY_STATES: AvailabilityState[] = [
  "AVAILABLE_NOW",
  "EVENT_ACTIVE",
  "ROTATION_ACTIVE",
  "SCHEDULED",
  "CONDITIONAL",
  "OWNED_ONLY",
  "UNOBTAINABLE",
  "UNKNOWN",
  "CONFLICTED",
];

/**
 * Only these 4 states count toward the 101+ Active Obtainable counter.
 * Strictly excludes SCHEDULED, CONFLICTED, UNKNOWN, OWNED_ONLY, and UNOBTAINABLE.
 */
export const ACTIVE_COUNT_STATES = new Set<AvailabilityState>([
  "AVAILABLE_NOW",
  "CONDITIONAL",
  "EVENT_ACTIVE",
  "ROTATION_ACTIVE",
]);

export interface AvailabilityCountSummary {
  counts: Record<AvailabilityState, number>;
  activeTotal: number;
  total: number;
}

export function countByAvailabilityState(
  rods: RodRecord[]
): AvailabilityCountSummary {
  const counts: Record<AvailabilityState, number> = {
    AVAILABLE_NOW: 0,
    EVENT_ACTIVE: 0,
    ROTATION_ACTIVE: 0,
    SCHEDULED: 0,
    CONDITIONAL: 0,
    OWNED_ONLY: 0,
    UNOBTAINABLE: 0,
    UNKNOWN: 0,
    CONFLICTED: 0,
  };

  let activeTotal = 0;
  for (const rod of rods) {
    counts[rod.availability_state] += 1;
    if (ACTIVE_COUNT_STATES.has(rod.availability_state)) {
      activeTotal += 1;
    }
  }

  return { counts, activeTotal, total: rods.length };
}

export interface TransitionContext {
  patchEvidenceId?: string;
  reason?: string;
}

export interface TransitionValidationResult {
  allowed: boolean;
  from: AvailabilityState;
  to: AvailabilityState;
  reason: string | null;
}

/**
 * Enforces Blueprint Section 7.3 Rule 9 (valid_availability_transitions):
 * - Disallows transitioning from UNOBTAINABLE (or OWNED_ONLY) to an active state
 *   (AVAILABLE_NOW, CONDITIONAL, EVENT_ACTIVE, ROTATION_ACTIVE) without a new patch evidence_id.
 * - Disallows transitioning SCHEDULED -> AVAILABLE_NOW directly without patch evidence
 *   (Gift Rod unlocks as EVENT_ACTIVE or verified patch).
 */
export function validateAvailabilityTransition(
  from: AvailabilityState,
  to: AvailabilityState,
  context: TransitionContext = {}
): TransitionValidationResult {
  if (from === to) {
    return { allowed: true, from, to, reason: null };
  }

  const hasPatchEvidence =
    typeof context.patchEvidenceId === "string" &&
    context.patchEvidenceId.trim().length > 0;

  if (
    (from === "UNOBTAINABLE" || from === "OWNED_ONLY") &&
    ACTIVE_COUNT_STATES.has(to) &&
    !hasPatchEvidence
  ) {
    return {
      allowed: false,
      from,
      to,
      reason: `Cannot transition from ${from} to ${to} without a verified patch evidence_id.`,
    };
  }

  if (from === "SCHEDULED" && ACTIVE_COUNT_STATES.has(to) && !hasPatchEvidence) {
    return {
      allowed: false,
      from,
      to,
      reason: `Cannot activate SCHEDULED rod (${from} -> ${to}) without verified unlock evidence_id.`,
    };
  }

  return { allowed: true, from, to, reason: null };
}

export interface PlayerProfileInput {
  level?: number;
  currency?: number;
  peppermints?: number;
  completedQuests?: string[];
  completedBestiaries?: string[];
}

/**
 * Evaluates whether a player currently meets acquisition gates for a rod.
 */
export function evaluatePlayerReadiness(
  rod: RodRecord,
  profile?: PlayerProfileInput
): PlayerReadiness {
  if (!profile) return "NOT_CHECKED";
  const acq = rod.acquisitions[0];
  if (!acq) return "NOT_CHECKED";

  if (
    typeof acq.level_gate === "number" &&
    profile.level !== undefined &&
    profile.level < acq.level_gate
  ) {
    return "LEVEL_LOCKED";
  }

  if (acq.bestiary_gate && profile.completedBestiaries !== undefined) {
    const done = profile.completedBestiaries.some(
      (b) => b.toLowerCase() === acq.bestiary_gate!.toLowerCase()
    );
    if (!done) {
      return "BESTIARY_LOCKED";
    }
  }

  if (acq.quest_gate && profile.completedQuests !== undefined) {
    const done = profile.completedQuests.some(
      (q) => q.toLowerCase() === acq.quest_gate!.toLowerCase()
    );
    if (!done) {
      return "QUEST_LOCKED";
    }
  }

  if (typeof acq.cost === "number" && acq.cost > 0) {
    if (
      acq.currency === "C$" &&
      profile.currency !== undefined &&
      profile.currency < acq.cost
    ) {
      return "CURRENCY_SHORT";
    }
    if (
      acq.currency === "Peppermints" &&
      profile.peppermints !== undefined &&
      profile.peppermints < acq.cost
    ) {
      return "CURRENCY_SHORT";
    }
  }

  return "READY";
}
