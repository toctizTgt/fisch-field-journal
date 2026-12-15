import type { EnchantRecord, RodRecord } from "@/types";

export interface BuildSelection {
  enchants: EnchantRecord[];
  baitName?: string;
  baitWeightMultiplier?: number;
  baitControlBonus?: number;
  mode?: "MANUAL_PC" | "MANUAL_MOBILE" | "AFK_PC" | "AFK_MOBILE" | "BOSS";
}

export interface BuildWarning {
  code:
    | "CAP_CLIPPED"
    | "EXTERNAL_SLASH_NERFED"
    | "PENALTY_IMMUNE"
    | "UNVERIFIED_SYNERGY"
    | "RATE_CONFLICT"
    | "AFK_NOT_RECOMMENDED"
    | "MISSING_CONTROL_ENCHANT";
  severity: "info" | "warning" | "error";
  message: string;
}

export interface BuildCompatibilityResult {
  rodId: string;
  rodName: string;
  calculationStatus: "COMPUTED" | "INSUFFICIENT_EVIDENCE";
  calculationMessage: string | null;
  effectiveControl: number | "UNKNOWN";
  effectiveWeightMultiplier: number;
  externalSlashMultiplier: number;
  externalSlashStunDisabled: boolean;
  controlPenaltyImmune: boolean;
  warnings: BuildWarning[];
}

const FISCHMAS_ENCHANT_IDS = new Set([
  "holiday",
  "ribboned",
  "northstar",
  "holiday_relic",
  "ribboned_relic",
  "northstar_relic",
]);

const SLASH_ENCHANT_IDS = new Set([
  "propensity_spirit",
  "menacing_spirit",
  "empyrean",
  "peppermint",
  "spooky",
  "tropical",
]);

const CONTROL_PENALTY_ENCHANT_IDS = new Set(["fractured", "tryhard"]);

/**
 * Evaluates Build Lab compatibility, hard stat caps, and unverified synergy blocks
 * per Blueprint Sections 4.1, 4.5, and 7.
 */
export function evaluateBuildCompatibility(
  rod: RodRecord,
  selection: BuildSelection
): BuildCompatibilityResult {
  const warnings: BuildWarning[] = [];
  const rodId = rod.rod_id;
  const baseControl =
    typeof rod.stats_snapshot.control.value === "number"
      ? rod.stats_snapshot.control.value
      : null;

  let effectiveControl: number | "UNKNOWN" =
    baseControl !== null ? baseControl : "UNKNOWN";
  let effectiveWeightMultiplier = 1.0;
  let externalSlashMultiplier = 1.0;
  let externalSlashStunDisabled = false;
  let controlPenaltyImmune = false;

  // 1. Check Santa's Wishkeeper + any Fischmas enchant -> Insufficient Evidence block
  const hasFischmasEnchant = selection.enchants.some(
    (e) =>
      FISCHMAS_ENCHANT_IDS.has(e.enchant_id) ||
      /holiday|ribboned|northstar/i.test(e.name)
  );
  if (rodId === "santas_wishkeeper" && hasFischmasEnchant) {
    warnings.push({
      code: "UNVERIFIED_SYNERGY",
      severity: "warning",
      message:
        "Santa's Wishkeeper +50% Fischmas enchant buff is UNVERIFIED_COMMUNITY_EST with unknown target parameter; never multiplied by 1.5x.",
    });
    return {
      rodId,
      rodName: rod.canonical_name,
      calculationStatus: "INSUFFICIENT_EVIDENCE",
      calculationMessage: "Not enough evidence to calculate",
      effectiveControl,
      effectiveWeightMultiplier,
      externalSlashMultiplier,
      externalSlashStunDisabled,
      controlPenaltyImmune,
      warnings,
    };
  }

  // Flag Holiday Relic rate conflict (CF-04) whenever equipped
  if (
    selection.enchants.some(
      (e) => e.enchant_id === "holiday" || e.enchant_id === "holiday_relic"
    )
  ) {
    warnings.push({
      code: "RATE_CONFLICT",
      severity: "warning",
      message:
        "CF-04 Conflict: Holiday Enchant mutation rate is 10%+10% on Official Wiki vs 20%+20% on Beebom; conservative 10%/10% applied.",
    });
  }

  // Sum enchant deltas
  let controlDelta = selection.baitControlBonus ?? 0;
  let weightPctSum = 0;

  for (const enc of selection.enchants) {
    if (typeof enc.effects.control === "number") {
      controlDelta += enc.effects.control;
    }
    if (typeof enc.effects.weight_pct === "number") {
      weightPctSum += enc.effects.weight_pct;
    }
    if (CONTROL_PENALTY_ENCHANT_IDS.has(enc.enchant_id) && !enc.effects.control) {
      // Fractured / Tryhard enchants apply negative Control unless immune
      controlDelta -= 0.1;
    }
  }

  effectiveWeightMultiplier =
    (1 + weightPctSum / 100) * (selection.baitWeightMultiplier ?? 1.0);

  if (typeof effectiveControl === "number") {
    effectiveControl = Number((effectiveControl + controlDelta).toFixed(4));
  }

  // 2. Tryhard Rod rules
  if (rodId === "tryhard_rod") {
    if (typeof effectiveControl === "number" && effectiveControl > -0.13) {
      effectiveControl = -0.13;
      warnings.push({
        code: "CAP_CLIPPED",
        severity: "warning",
        message:
          "Tryhard Rod Control hard-capped at -0.13 (max 17% catch bar).",
      });
    }
    const hasControlEnchant = selection.enchants.some(
      (e) =>
        e.enchant_id === "magnitude_might" ||
        e.enchant_id === "steady" ||
        e.enchant_id === "herculean" ||
        (typeof e.effects.control === "number" && e.effects.control > 0)
    );
    if (!hasControlEnchant) {
      warnings.push({
        code: "MISSING_CONTROL_ENCHANT",
        severity: "warning",
        message:
          "Tryhard Rod strongly recommends Magnitude Might or Herculean to reach the -0.13 Control cap.",
      });
    }
    if (
      selection.mode === "AFK_PC" ||
      selection.mode === "AFK_MOBILE"
    ) {
      warnings.push({
        code: "AFK_NOT_RECOMMENDED",
        severity: "error",
        message:
          "Tryhard Rod (-0.13 Control cap, -500% Resilience) is NOT recommended for AFK/Macro.",
      });
    }
    const hasExternalSlash = selection.enchants.some(
      (e) =>
        SLASH_ENCHANT_IDS.has(e.enchant_id) ||
        /slash/i.test(e.effects.summary)
    );
    externalSlashMultiplier = 0.25;
    externalSlashStunDisabled = true;
    if (hasExternalSlash) {
      warnings.push({
        code: "EXTERNAL_SLASH_NERFED",
        severity: "warning",
        message:
          "Tryhard Rod limits external slash enchants to 25% progress and disables external slash stun.",
      });
    }
  }

  // 3. Masterline Rod: 2.25x base weight cap (v2.03)
  if (rodId === "masterline_rod") {
    if (effectiveWeightMultiplier > 2.25) {
      effectiveWeightMultiplier = 2.25;
      warnings.push({
        code: "CAP_CLIPPED",
        severity: "warning",
        message:
          "Masterline Rod caps fish weight multiplier at 2.25x (v2.03); excess Weight enchants are clipped.",
      });
    }
  }

  // 4. Halibut Harpoon & Oppressor: 0.15 Control cap (except Snail Bait on Halibut Harpoon)
  if (rodId === "halibut_harpoon" || rodId === "oppressor") {
    const isSnailBaitException =
      rodId === "halibut_harpoon" &&
      selection.baitName !== undefined &&
      /snail/i.test(selection.baitName);

    if (
      !isSnailBaitException &&
      typeof effectiveControl === "number" &&
      effectiveControl > 0.15
    ) {
      effectiveControl = 0.15;
      warnings.push({
        code: "CAP_CLIPPED",
        severity: "warning",
        message: `${rod.canonical_name} hard-caps Control at 0.15; excess Control buffs (e.g. Magnitude Might +0.25) are clipped.`,
      });
    }
    if (
      rodId === "oppressor" &&
      (selection.mode === "AFK_PC" || selection.mode === "AFK_MOBILE")
    ) {
      warnings.push({
        code: "AFK_NOT_RECOMMENDED",
        severity: "error",
        message:
          "Oppressor is NOT recommended for AFK: missed Parry stuns bar for 2s and disables rod mutations.",
      });
    }
  }

  // 5. Verdant Oath: locked 0.10 Control immune to Fractured / Tryhard Control penalties
  if (rodId === "verdant_oath") {
    effectiveControl = 0.1;
    controlPenaltyImmune = true;
    const hasPenaltyEnchant = selection.enchants.some(
      (e) =>
        CONTROL_PENALTY_ENCHANT_IDS.has(e.enchant_id) ||
        /fractured|tryhard/i.test(e.name)
    );
    if (hasPenaltyEnchant) {
      warnings.push({
        code: "PENALTY_IMMUNE",
        severity: "info",
        message:
          "Verdant Oath locks Control at 0.10 and is immune to Fractured/Tryhard Control penalties.",
      });
    }
  }

  return {
    rodId,
    rodName: rod.canonical_name,
    calculationStatus: "COMPUTED",
    calculationMessage: null,
    effectiveControl,
    effectiveWeightMultiplier: Number(effectiveWeightMultiplier.toFixed(4)),
    externalSlashMultiplier,
    externalSlashStunDisabled,
    controlPenaltyImmune,
    warnings,
  };
}
