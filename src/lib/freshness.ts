import type { AvailabilityState, RodRecord } from "@/types";
import { SNAPSHOT_FREEZE_ISO } from "./constants";

const HOUR_MS = 60 * 60 * 1000;
export const EVENT_FRESHNESS_TTL_MS = 24 * HOUR_MS;
export const PERMANENT_FRESHNESS_TTL_MS = 7 * 24 * HOUR_MS;

export interface FreshnessStatus {
  outdated: boolean;
  reason: string | null;
  ageHours: number;
  thresholdHours: number | null;
}

export interface StaleWindowWarning {
  rod_id: string;
  canonical_name: string;
  type: "EVENT_ENDED" | "SCHEDULED_UNLOCK_REACHED";
  boundary_iso: string;
  message: string;
}

/**
 * Evaluates data freshness per Blueprint Section 7.3 Rule 5:
 * - EVENT_ACTIVE / ROTATION_ACTIVE: Outdated if > 24 hours since checked_at
 * - AVAILABLE_NOW / CONDITIONAL: Outdated if > 7 days since checked_at
 */
export function evaluateFreshness(
  availabilityState: AvailabilityState,
  checkedAtIso: string,
  nowIso = SNAPSHOT_FREEZE_ISO
): FreshnessStatus {
  const checkedMs = Date.parse(checkedAtIso);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(checkedMs) || Number.isNaN(nowMs)) {
    return {
      outdated: true,
      reason: "Invalid ISO timestamp",
      ageHours: Number.POSITIVE_INFINITY,
      thresholdHours: null,
    };
  }

  const ageMs = Math.max(0, nowMs - checkedMs);
  const ageHours = Number((ageMs / HOUR_MS).toFixed(2));

  if (
    availabilityState === "EVENT_ACTIVE" ||
    availabilityState === "ROTATION_ACTIVE"
  ) {
    const outdated = ageMs > EVENT_FRESHNESS_TTL_MS;
    return {
      outdated,
      reason: outdated
        ? `${availabilityState} record is ${ageHours}h old (>24h threshold)`
        : null,
      ageHours,
      thresholdHours: 24,
    };
  }

  if (
    availabilityState === "AVAILABLE_NOW" ||
    availabilityState === "CONDITIONAL"
  ) {
    const outdated = ageMs > PERMANENT_FRESHNESS_TTL_MS;
    return {
      outdated,
      reason: outdated
        ? `${availabilityState} record is ${ageHours}h old (>168h / 7d threshold)`
        : null,
      ageHours,
      thresholdHours: 168,
    };
  }

  return {
    outdated: false,
    reason: null,
    ageHours,
    thresholdHours: null,
  };
}

/**
 * Checks Blueprint Section 7.3 Rule 7 (stale_event_window_check):
 * - Flags EVENT_ACTIVE rods when system time exceeds acquisition window.end_at
 *   (e.g., Soulseamed Felina ~2026-12-19, Fischmas 3 2027-01-09T17:00:00Z).
 * - Flags SCHEDULED rods (e.g., Gift Rod) once system time reaches window.start_at (2026-12-25).
 */
export function checkStaleEventWindows(
  rods: RodRecord[],
  nowIso = SNAPSHOT_FREEZE_ISO
): StaleWindowWarning[] {
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) return [];
  const warnings: StaleWindowWarning[] = [];

  for (const rod of rods) {
    for (const acq of rod.acquisitions) {
      if (!acq.window) continue;
      if (
        (rod.availability_state === "EVENT_ACTIVE" ||
          rod.availability_state === "CONDITIONAL" ||
          rod.availability_state === "ROTATION_ACTIVE") &&
        acq.window.end_at
      ) {
        const endMs = Date.parse(acq.window.end_at);
        if (!Number.isNaN(endMs) && nowMs > endMs) {
          warnings.push({
            rod_id: rod.rod_id,
            canonical_name: rod.canonical_name,
            type: "EVENT_ENDED",
            boundary_iso: acq.window.end_at,
            message: `${rod.canonical_name} event window ended at ${acq.window.end_at}; re-verify transition to UNOBTAINABLE.`,
          });
        }
      }
      if (rod.availability_state === "SCHEDULED" && acq.window.start_at) {
        const startMs = Date.parse(acq.window.start_at);
        if (!Number.isNaN(startMs) && nowMs >= startMs) {
          warnings.push({
            rod_id: rod.rod_id,
            canonical_name: rod.canonical_name,
            type: "SCHEDULED_UNLOCK_REACHED",
            boundary_iso: acq.window.start_at,
            message: `${rod.canonical_name} scheduled unlock (${acq.window.start_at}) reached; verify transition to EVENT_ACTIVE.`,
          });
        }
      }
    }
  }

  return warnings;
}
