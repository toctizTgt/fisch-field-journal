import { describe, expect, it } from "vitest";
import {
  computeAttributeExpectedMultiplier,
  computeEffectiveBiteWait,
  computeOMI,
  computeOutcomeTreeHourlyNet,
  computeSensitivityBand,
  evaluateBuildCompatibility,
  getWishValue,
  loadSnapshotBundle,
  normalizeMutuallyExclusiveMutations,
} from "../src/lib";

describe("Scoring, Economy Outcome-Tree & Build Lab Engines", () => {
  const bundle = loadSnapshotBundle();
  const rodById = new Map(bundle.rods.map((r) => [r.rod_id, r]));
  const enchantById = new Map(
    bundle.enchants.enchants.map((e) => [e.enchant_id, e])
  );

  it("computes exact OMI and sensitivity presets without re-weighting missing components", () => {
    const res = computeOMI({
      bossHunt: 9.3,
      moneyFarm: 9.2,
      eventFarm: 8.9,
      afkMacro: 9.2,
      aesthetics: 8.2,
    });
    expect(res.status).toBe("COMPUTED");
    if (res.status === "COMPUTED") {
      // 0.32*9.3 + 0.30*(0.65*9.2 + 0.35*8.9) + 0.23*9.2 + 0.15*8.2 = 9.0505 -> 9.05
      expect(res.omi).toBe(9.05);
    }

    const band = computeSensitivityBand({
      bossHunt: 9.3,
      moneyFarm: 9.2,
      eventFarm: 8.9,
      afkMacro: 9.2,
      aesthetics: 8.2,
    });
    expect(band.status).toBe("COMPUTED");
    expect(band.omi_65_35).toBe(9.05);
    expect(band.omi_50_50).toBe(9.04);
    expect(band.omi_80_20).toBe(9.06);
    expect(band.min).toBeLessThan(band.max!);

    const missing = computeOMI({
      bossHunt: 9.0,
      moneyFarm: 8.5,
      eventFarm: null,
      afkMacro: 8.0,
      aesthetics: 8.0,
    });
    expect(missing.status).toBe("INSUFFICIENT_EVIDENCE");
    if (missing.status === "INSUFFICIENT_EVIDENCE") {
      expect(missing.label).toBe("Insufficient evidence");
      expect(missing.omi).toBeNull();
      expect(missing.missingComponents).toEqual(["eventFarm"]);
    }

    const masterline = rodById.get("masterline_rod")!;
    expect(getWishValue(masterline).score).toBe(0.0);
    expect(getWishValue(masterline).label).toBe("CONFIRMED_BLACKLISTED");
  });

  it("computes non-double-counting Outcome-Tree C$/h with Priority trimming, Shiny/Sparkling, and 99% Lure cap", () => {
    // Priority trimming: total > 100% trims lowest priority (higher priority number) first
    const trimmed = normalizeMutuallyExclusiveMutations([
      { name: "PrimaryTop", probability: 0.6, multiplier: 10, priority: 0 },
      { name: "MidMut", probability: 0.3, multiplier: 8, priority: 1 },
      { name: "LowMut", probability: 0.4, multiplier: 5, priority: 2 },
    ]);
    const totalProb = trimmed.normalized.reduce(
      (a, b) => a + b.effectiveProbability,
      0
    );
    expect(totalProb).toBeCloseTo(1.0, 8);
    expect(trimmed.unmutatedProbability).toBe(0);
    expect(trimmed.normalized[2].effectiveProbability).toBeCloseTo(0.1, 8);
    expect(trimmed.normalized[2].trimmedAmount).toBeCloseTo(0.3, 8);

    // Independent Shiny/Sparkling (1.85x) formula at base p0 = 0.01
    const attrMult = computeAttributeExpectedMultiplier(0.01, 0.01);
    expect(attrMult).toBeCloseTo(1.0085 * 1.0085, 8);

    // Lure cap at 99%
    expect(computeEffectiveBiteWait(10, 188)).toBeCloseTo(
      computeEffectiveBiteWait(10, 99),
      8
    );
    expect(computeEffectiveBiteWait(10, 1000)).toBeCloseTo(0.1, 8);
    expect(computeEffectiveBiteWait(10, -50)).toBeCloseTo(15, 8);

    const tree = computeOutcomeTreeHourlyNet({
      baseFishValue: 10_000,
      baseWeightMultiplier: 1.65,
      mutations: [
        { name: "Purgatorial", probability: 0.2, multiplier: 11.2, priority: 0 },
        { name: "Otherworldly", probability: 0.25, multiplier: 8.0, priority: 1 },
        { name: "Guiltbound", probability: 0.3, multiplier: 6.0, priority: 2 },
      ],
      pShiny: 0.01,
      pSparkling: 0.01,
      sidePayoutExpected: 15_000,
      baitCostPerCast: 1_000,
      cycleTimeSeconds: 6.8,
    });
    expect(tree.netCurrencyPerHour).toBeGreaterThan(0);
    expect(tree.cyclesPerHour).toBeCloseTo(3600 / 6.8, 6);
  });

  it("enforces all 5 Build Lab cap and compatibility rules", () => {
    const tryhard = rodById.get("tryhard_rod")!;
    const magnitudeMight = enchantById.get("magnitude_might")!;
    const propensitySpirit = enchantById.get("propensity_spirit")!;
    const starforged = enchantById.get("starforged_spirit")!;
    const seaOverlord = enchantById.get("sea_overlord")!;
    const seaPrince = enchantById.get("sea_prince")!;

    // 1. Tryhard Rod: -0.13 Control cap + 25% external slash & stun disabled
    const tryBuild = evaluateBuildCompatibility(tryhard, {
      enchants: [magnitudeMight, propensitySpirit],
      mode: "AFK_PC",
    });
    expect(tryBuild.effectiveControl).toBe(-0.13);
    expect(tryBuild.externalSlashMultiplier).toBe(0.25);
    expect(tryBuild.externalSlashStunDisabled).toBe(true);
    expect(tryBuild.warnings.some((w) => w.code === "CAP_CLIPPED")).toBe(true);
    expect(tryBuild.warnings.some((w) => w.code === "AFK_NOT_RECOMMENDED")).toBe(true);

    // 2. Masterline Rod: 2.25x base weight cap
    const masterline = rodById.get("masterline_rod")!;
    const mlBuild = evaluateBuildCompatibility(masterline, {
      enchants: [starforged, seaOverlord, seaPrince],
      baitWeightMultiplier: 1.25,
    });
    expect(mlBuild.effectiveWeightMultiplier).toBe(2.25);
    expect(mlBuild.warnings.some((w) => w.code === "CAP_CLIPPED")).toBe(true);

    // 3. Halibut Harpoon & Oppressor: 0.15 Control cap (except Snail Bait on Halibut)
    const halibut = rodById.get("halibut_harpoon")!;
    const halBuild = evaluateBuildCompatibility(halibut, {
      enchants: [magnitudeMight],
    });
    expect(halBuild.effectiveControl).toBe(0.15);

    const halSnail = evaluateBuildCompatibility(halibut, {
      enchants: [magnitudeMight],
      baitName: "Snail Bait",
    });
    expect(halSnail.effectiveControl).toBeCloseTo(0.35, 4);

    const oppressor = rodById.get("oppressor")!;
    const oppBuild = evaluateBuildCompatibility(oppressor, {
      enchants: [magnitudeMight],
      mode: "AFK_MOBILE",
    });
    expect(oppBuild.effectiveControl).toBe(0.15);
    expect(oppBuild.warnings.some((w) => w.code === "AFK_NOT_RECOMMENDED")).toBe(true);

    // 4. Verdant Oath: locked 0.10 Control immune to Fractured/Tryhard
    const verdant = rodById.get("verdant_oath")!;
    const verdantBuild = evaluateBuildCompatibility(verdant, {
      enchants: [
        {
          ...enchantById.get("steady")!,
          enchant_id: "fractured",
          name: "Fractured",
          effects: { control: -0.2, summary: "-0.20 Control" },
        },
      ],
    });
    expect(verdantBuild.effectiveControl).toBe(0.1);
    expect(verdantBuild.controlPenaltyImmune).toBe(true);

    // 5. Santa's Wishkeeper + Fischmas enchant -> "Not enough evidence to calculate"
    const wishkeeper = rodById.get("santas_wishkeeper")!;
    const holiday = enchantById.get("holiday")!;
    const swBuild = evaluateBuildCompatibility(wishkeeper, {
      enchants: [holiday],
    });
    expect(swBuild.calculationStatus).toBe("INSUFFICIENT_EVIDENCE");
    expect(swBuild.calculationMessage).toBe("Not enough evidence to calculate");
  });
});
