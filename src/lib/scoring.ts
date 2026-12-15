import type { MissingSentinel, RodRecord } from "@/types";

export type MoneyEventWeightPreset = "65/35" | "50/50" | "80/20";

export const WEIGHT_PRESETS: Record<
  MoneyEventWeightPreset,
  { moneyShare: number; eventShare: number }
> = {
  "65/35": { moneyShare: 0.65, eventShare: 0.35 },
  "50/50": { moneyShare: 0.5, eventShare: 0.5 },
  "80/20": { moneyShare: 0.8, eventShare: 0.2 },
};

export interface OmiComponentsInput {
  bossHunt?: number | MissingSentinel | null;
  moneyFarm?: number | MissingSentinel | null;
  eventFarm?: number | MissingSentinel | null;
  afkMacro?: number | MissingSentinel | null;
  aesthetics?: number | MissingSentinel | null;
}

export interface ComputeOmiOptions {
  preset?: MoneyEventWeightPreset;
  moneyDeltaPct?: number; // e.g., -0.10 to +0.10
}

export type OmiCalculationResult =
  | {
      status: "COMPUTED";
      omi: number;
      omiExact: number;
      moneyEvent: number;
      preset: MoneyEventWeightPreset;
    }
  | {
      status: "INSUFFICIENT_EVIDENCE";
      label: "Insufficient evidence";
      omi: null;
      moneyEvent: null;
      missingComponents: Array<keyof OmiComponentsInput>;
    };

export interface SensitivityBandResult {
  status: "COMPUTED" | "INSUFFICIENT_EVIDENCE";
  omi_65_35: number | null;
  omi_50_50: number | null;
  omi_80_20: number | null;
  min: number | null;
  max: number | null;
}

function isValidScore(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function clampScore(v: number): number {
  return Math.min(10, Math.max(0, v));
}

/**
 * Computes Overall Meta Index (OMI) strictly per Blueprint Section 5.1:
 *   OMI = 0.32 * BossHunt + 0.30 * MoneyEvent + 0.23 * AfkMacro + 0.15 * Aesthetics
 *   MoneyEvent = wMoney * MoneyFarm + wEvent * EventFarm
 * Never re-weights missing components: returns "Insufficient evidence" if any pillar is absent.
 */
export function computeOMI(
  components: OmiComponentsInput,
  options: ComputeOmiOptions = {}
): OmiCalculationResult {
  const keys: Array<keyof OmiComponentsInput> = [
    "bossHunt",
    "moneyFarm",
    "eventFarm",
    "afkMacro",
    "aesthetics",
  ];
  const missingComponents = keys.filter((k) => !isValidScore(components[k]));

  if (missingComponents.length > 0) {
    return {
      status: "INSUFFICIENT_EVIDENCE",
      label: "Insufficient evidence",
      omi: null,
      moneyEvent: null,
      missingComponents,
    };
  }

  const preset = options.preset ?? "65/35";
  const { moneyShare, eventShare } = WEIGHT_PRESETS[preset];
  const delta = options.moneyDeltaPct ?? 0;

  const bossHunt = components.bossHunt as number;
  const adjustedMoney = clampScore((components.moneyFarm as number) * (1 + delta));
  const eventFarm = components.eventFarm as number;
  const afkMacro = components.afkMacro as number;
  const aesthetics = components.aesthetics as number;

  const moneyEvent = moneyShare * adjustedMoney + eventShare * eventFarm;
  const omiExact =
    0.32 * bossHunt +
    0.3 * moneyEvent +
    0.23 * afkMacro +
    0.15 * aesthetics;

  return {
    status: "COMPUTED",
    omi: Number(omiExact.toFixed(2)),
    omiExact,
    moneyEvent: Number(moneyEvent.toFixed(4)),
    preset,
  };
}

export function computeSensitivityBand(
  components: OmiComponentsInput
): SensitivityBandResult {
  const r65 = computeOMI(components, { preset: "65/35" });
  const r50 = computeOMI(components, { preset: "50/50" });
  const r80 = computeOMI(components, { preset: "80/20" });
  const rLow = computeOMI(components, { preset: "65/35", moneyDeltaPct: -0.1 });
  const rHigh = computeOMI(components, { preset: "65/35", moneyDeltaPct: 0.1 });

  if (
    r65.status !== "COMPUTED" ||
    r50.status !== "COMPUTED" ||
    r80.status !== "COMPUTED" ||
    rLow.status !== "COMPUTED" ||
    rHigh.status !== "COMPUTED"
  ) {
    return {
      status: "INSUFFICIENT_EVIDENCE",
      omi_65_35: null,
      omi_50_50: null,
      omi_80_20: null,
      min: null,
      max: null,
    };
  }

  const all = [r65.omi, r50.omi, r80.omi, rLow.omi, rHigh.omi];
  return {
    status: "COMPUTED",
    omi_65_35: r65.omi,
    omi_50_50: r50.omi,
    omi_80_20: r80.omi,
    min: Math.min(...all),
    max: Math.max(...all),
  };
}

/**
 * WishValue is strictly separate from OMI. Blacklisted rods (e.g., Masterline Rod) always evaluate to 0.0.
 */
export function getWishValue(rod: RodRecord): {
  score: number | null;
  label: string;
} {
  if (rod.wish_eligibility === "CONFIRMED_BLACKLISTED") {
    return { score: 0.0, label: "CONFIRMED_BLACKLISTED" };
  }
  if (rod.wish_value_score && typeof rod.wish_value_score.value === "number") {
    return {
      score: rod.wish_value_score.value,
      label: rod.wish_eligibility,
    };
  }
  return { score: null, label: "Insufficient evidence" };
}

/**
 * XP / Progression is strictly separate from OMI.
 */
export function getXpProgressionScore(rod: RodRecord): number | null {
  const xp = rod.scores_by_mode.MANUAL_PC?.xp_progression;
  return typeof xp === "number" && Number.isFinite(xp) ? xp : null;
}
