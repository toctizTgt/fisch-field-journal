"use client";

import React, { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  EnchantRecord,
  EnchantsSnapshot,
  MutationsSnapshot,
  RodRecord,
  ScoreMode,
} from "@/types";
import { evaluateBuildCompatibility } from "@/lib/build-lab";
import {
  computeEffectiveBiteWait,
  computeOutcomeTreeHourlyNet,
  type MutationOutcomeInput,
} from "@/lib/economy";
import { useSavedBuilds } from "@/hooks/useBuildLab";
import { formatMetricValue } from "./MetricTile";

interface BaitPreset {
  id: string;
  name: string;
  costPerCast: number;
  lureBonus: number;
  controlBonus: number;
  weightMult: number;
  fpsBonus: number;
  extraMutation?: MutationOutcomeInput;
}

const BAIT_PRESETS: BaitPreset[] = [
  {
    id: "standard",
    name: "Standard Bait (1,000 C$/cast)",
    costPerCast: 1_000,
    lureBonus: 15,
    controlBonus: 0,
    weightMult: 1.0,
    fpsBonus: 0,
  },
  {
    id: "northstar_bait",
    name: "Northstar Bait (+5% FPS, 30% Northstar 10×)",
    costPerCast: 1_500,
    lureBonus: 20,
    controlBonus: 0,
    weightMult: 1.0,
    fpsBonus: 5,
    extraMutation: {
      name: "Northstar (Bait)",
      probability: 0.3,
      multiplier: 10.0,
      priority: 2,
    },
  },
  {
    id: "rare_bait",
    name: "Rare Bait (1.25× Weight on Halibut Harpoon)",
    costPerCast: 800,
    lureBonus: 15,
    controlBonus: 0,
    weightMult: 1.25,
    fpsBonus: 0,
  },
  {
    id: "exotic_bait",
    name: "Exotic / Secret Bait (Boss Harpoon +2%/hit)",
    costPerCast: 2_000,
    lureBonus: 25,
    controlBonus: 0,
    weightMult: 1.0,
    fpsBonus: 0,
  },
  {
    id: "snail_bait",
    name: "Snail Bait (+0.20 Control — Halibut Cap Exception)",
    costPerCast: 500,
    lureBonus: -30,
    controlBonus: 0.2,
    weightMult: 1.0,
    fpsBonus: 0,
  },
  {
    id: "heavy_weight_bait",
    name: "Heavy Weight Bait (1.15× Fish Weight)",
    costPerCast: 1_200,
    lureBonus: 10,
    controlBonus: 0,
    weightMult: 1.15,
    fpsBonus: 0,
  },
];

interface TargetPoolPreset {
  id: string;
  name: string;
  baseValue: number;
  cycleSeconds: number;
  maxRequiredKg: number;
  requiresFischmasRod: boolean;
}

const TARGET_PRESETS: TargetPoolPreset[] = [
  {
    id: "benchmark_10k",
    name: "Standard Benchmark Pool (10,000 C$ base · 6.8s cycle)",
    baseValue: 10_000,
    cycleSeconds: 6.8,
    maxRequiredKg: 500,
    requiresFischmasRod: false,
  },
  {
    id: "krampus_kraken",
    name: "Krampus Kraken — North Pole (-85% PL, PB2, Max 67,200 kg)",
    baseValue: 40_625,
    cycleSeconds: 18.0,
    maxRequiredKg: 67_200,
    requiresFischmasRod: false,
  },
  {
    id: "hollyfrost_serpent",
    name: "Hollyfrost Serpent — Northstar Castle (-90% PL, Fischmas Rod Only)",
    baseValue: 65_000,
    cycleSeconds: 22.0,
    maxRequiredKg: 80_000,
    requiresFischmasRod: true,
  },
  {
    id: "northstar_shark",
    name: "Northstar Shark — Borealis Hunt (-90% PL)",
    baseValue: 35_000,
    cycleSeconds: 16.0,
    maxRequiredKg: 45_000,
    requiresFischmasRod: false,
  },
];

const WEATHER_PRESETS = [
  { id: "clear", name: "Clear / Neutral Weather" },
  { id: "northstar_borealis", name: "Northstar Borealis (Fischmas 3 Weather Pool)" },
  { id: "winter_weekend", name: "Winter Weekend Festival (Event Boost)" },
  { id: "night_cycle", name: "Night Cycle (Dreambreaker +50% W / Wingripper FPS)" },
];

const FISCHMAS_ROD_IDS = new Set([
  "santas_wishkeeper",
  "krampus_kutter",
  "candy_cane_clobber",
  "northstar_line",
  "snowman_rod",
  "milk_rod",
  "cookie_caster",
  "nutcracker_caster",
  "gift_rod",
]);

// Extra penalty test enchants documented on Page 47 (Verdant Oath Fractured/Tryhard immunity)
const EXTRA_PENALTY_ENCHANTS: EnchantRecord[] = [
  {
    enchant_id: "fractured",
    name: "Fractured (Penalty Synergy Test)",
    slot_type: "PRIMARY",
    relic_source: "Enchant Relic",
    effects: {
      control: -0.1,
      progress_speed: 55,
      summary: "+55% Progress Speed, -0.10 Control (Verdant Oath immune)",
    },
    conflicts_or_warnings: ["Reduces Control by -0.10 unless locked"],
    evidence_status: "VERIFIED_PRIMARY",
    confidence_grade: "B",
    evidence_ids: ["EV-WIKI-VERDANT"],
  },
];

export function BuildLabClient({
  rods,
  enchantsSnap,
}: {
  rods: RodRecord[];
  enchantsSnap: EnchantsSnapshot;
  mutationsSnap: MutationsSnapshot;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { savedBuilds, saveBuild, removeBuild } = useSavedBuilds();
  const [buildLabel, setBuildLabel] = useState("");

  const allEnchants = useMemo(
    () => [...enchantsSnap.enchants, ...EXTRA_PENALTY_ENCHANTS],
    [enchantsSnap.enchants]
  );
  const enchantMap = useMemo(
    () => new Map(allEnchants.map((e) => [e.enchant_id, e])),
    [allEnchants]
  );

  const rodId = searchParams.get("rod") ?? "masterline_rod";
  const primaryId = searchParams.get("primary") ?? "starforged_spirit";
  const secondaryId = searchParams.get("secondary") ?? "";
  const twistedId = searchParams.get("twisted") ?? "";
  const questId = searchParams.get("quest") ?? "sanctified";
  const limitedId = searchParams.get("limited") ?? "";
  const baitId = searchParams.get("bait") ?? "standard";
  const targetId = searchParams.get("target") ?? "benchmark_10k";
  const weatherId = searchParams.get("weather") ?? "clear";
  const mode = (searchParams.get("mode") ?? "MANUAL_PC") as ScoreMode;

  const updateUrl = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const applyPreset = useCallback(
    (params: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v) next.set(k, v);
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router]
  );

  const rod = useMemo(
    () => rods.find((r) => r.rod_id === rodId) ?? rods[0],
    [rodId, rods]
  );
  const bait = useMemo(
    () => BAIT_PRESETS.find((b) => b.id === baitId) ?? BAIT_PRESETS[0],
    [baitId]
  );
  const target = useMemo(
    () => TARGET_PRESETS.find((t) => t.id === targetId) ?? TARGET_PRESETS[0],
    [targetId]
  );

  const selectedEnchants = useMemo(() => {
    return [primaryId, secondaryId, twistedId, questId, limitedId]
      .map((id) => enchantMap.get(id))
      .filter((e): e is EnchantRecord => Boolean(e));
  }, [enchantMap, limitedId, primaryId, questId, secondaryId, twistedId]);

  const effectiveBaitWeight =
    bait.id === "rare_bait" && rod.rod_id !== "halibut_harpoon"
      ? 1.0
      : bait.weightMult;

  const compat = useMemo(
    () =>
      evaluateBuildCompatibility(rod, {
        enchants: selectedEnchants,
        baitName: bait.name,
        baitWeightMultiplier: effectiveBaitWeight,
        baitControlBonus: bait.controlBonus,
        mode,
      }),
    [bait.controlBonus, bait.name, effectiveBaitWeight, mode, rod, selectedEnchants]
  );

  // Additional target / Max Kg / Hollyfrost Fischmas-rod traps (v2.14.2 patch)
  const targetTrapWarnings = useMemo(() => {
    const list: string[] = [];
    const maxW = rod.stats_snapshot.max_weight.value;
    if (typeof maxW === "number" && maxW < target.maxRequiredKg) {
      list.push(
        `v2.14.2 Boss Max Kg Fix: ${rod.canonical_name} Max Weight (${maxW.toLocaleString(
          "en-US"
        )} kg) is below ${target.name} peak weight (${target.maxRequiredKg.toLocaleString(
          "en-US"
        )} kg) and cannot land full-size spawns.`
      );
    }
    if (target.requiresFischmasRod && !FISCHMAS_ROD_IDS.has(rod.rod_id)) {
      list.push(
        `Hollyfrost Serpent Requirement: ${rod.canonical_name} is NOT a Fischmas rod — Hollyfrost Serpent requires a Fischmas rod (e.g., Santa's Wishkeeper or Krampus-Kutter) to bite.`
      );
    }
    return list;
  }, [rod, target]);

  // Compute live Lure wait & Outcome-Tree C$/h when telemetry is verified
  const simulation = useMemo(() => {
    if (compat.calculationStatus === "INSUFFICIENT_EVIDENCE") {
      return { status: "BLOCKED" as const, reason: compat.calculationMessage };
    }
    const s = rod.stats_snapshot;
    if (
      s.lure_speed.value === "UNKNOWN" ||
      s.luck.value === "UNKNOWN" ||
      s.control.value === "UNKNOWN"
    ) {
      return {
        status: "UNKNOWN_STATS" as const,
        reason: "Not enough evidence to calculate (rod base stats are UNKNOWN)",
      };
    }

    const enchantLure = selectedEnchants.reduce(
      (sum, e) =>
        sum + (typeof e.effects.lure_speed === "number" ? e.effects.lure_speed : 0),
      0
    );
    const totalLure: number | "inf" =
      s.lure_speed.value === "inf"
        ? "inf"
        : (s.lure_speed.value as number) + enchantLure + bait.lureBonus;
    const biteWaitSec = computeEffectiveBiteWait(4.0, totalLure);

    const mutInputs: MutationOutcomeInput[] = rod.mutations
      .filter(
        (m) =>
          typeof m.probability === "number" && typeof m.multiplier === "number"
      )
      .map((m, idx) => ({
        name: m.mutation_name,
        probability: m.probability as number,
        multiplier: m.multiplier as number,
        priority: typeof m.priority === "number" ? m.priority : idx + 1,
      }));

    if (bait.extraMutation) {
      mutInputs.push(bait.extraMutation);
    }
    if (weatherId === "northstar_borealis") {
      mutInputs.push(
        { name: "Northstarry (Weather)", probability: 0.01, multiplier: 12.0, priority: 1 },
        { name: "Holiday (Weather)", probability: 0.06, multiplier: 7.0, priority: 4 },
        { name: "Ribboned (Weather)", probability: 0.05, multiplier: 5.5, priority: 0 }
      );
    }

    const shinyBonus =
      selectedEnchants.reduce(
        (sum, e) =>
          sum + (typeof e.effects.shiny_pct === "number" ? e.effects.shiny_pct : 0),
        0
      ) / 100;
    const sparklingBonus =
      selectedEnchants.reduce(
        (sum, e) =>
          sum +
          (typeof e.effects.sparkling_pct === "number"
            ? e.effects.sparkling_pct
            : 0),
        0
      ) / 100;

    // Innate rod weight passive (e.g., Black Fairy +65%, Halibut +20%)
    let rodWeightMult = 1.0;
    if (rod.rod_id === "black_fairy" || rod.rod_id === "oppressor")
      rodWeightMult = 1.65;
    if (rod.rod_id === "halibut_harpoon") rodWeightMult = 1.7;
    if (rod.rod_id === "dreambreaker")
      rodWeightMult = weatherId === "night_cycle" ? 1.5 : 0.5;

    let finalWeightMult = rodWeightMult * compat.effectiveWeightMultiplier;
    if (rod.rod_id === "masterline_rod" && finalWeightMult > 2.25) {
      finalWeightMult = 2.25;
    }

    const tree = computeOutcomeTreeHourlyNet({
      baseFishValue:
        weatherId === "winter_weekend"
          ? Math.round(target.baseValue * 1.15)
          : target.baseValue,
      baseWeightMultiplier: finalWeightMult,
      mutations: mutInputs,
      pShiny: 0.01 + shinyBonus,
      pSparkling: 0.01 + sparklingBonus,
      baitCostPerCast: bait.costPerCast,
      cycleTimeSeconds: target.cycleSeconds + biteWaitSec,
    });

    return {
      status: "READY" as const,
      totalLure,
      biteWaitSec,
      finalWeightMult,
      tree,
    };
  }, [bait, compat, rod, selectedEnchants, target, weatherId]);

  const primaryEnchants = allEnchants.filter((e) =>
    [
      "SOVEREIGN_TIER_1",
      "SOVEREIGN_TIER_2",
      "SOVEREIGN_TIER_3",
      "PRIMARY",
      "EXALTED_PRIMARY",
      "LIMITED_PRIMARY",
    ].includes(e.slot_type)
  );
  const secondaryEnchants = allEnchants.filter((e) =>
    ["COSMIC_SECONDARY", "LIMITED_SECONDARY"].includes(e.slot_type)
  );
  const twistedEnchants = allEnchants.filter(
    (e) => e.slot_type === "AFFIX_TWISTED_PILLAR"
  );
  const questEnchants = allEnchants.filter(
    (e) => e.slot_type === "AFFIX_QUEST_PILLAR"
  );
  const limitedAffixes = allEnchants.filter((e) =>
    ["LIMITED_PRIMARY", "LIMITED_SECONDARY"].includes(e.slot_type)
  );

  const handleSaveBuild = () => {
    const label =
      buildLabel.trim() ||
      `${rod.canonical_name} (${mode})`;
    saveBuild({
      label,
      rodId: rod.rod_id,
      rodName: rod.canonical_name,
      primaryEnchantId: primaryId,
      secondaryEnchantId: secondaryId,
      twistedAffixId: twistedId,
      questAffixId: questId,
      limitedAffixId: limitedId,
      baitId,
      targetPoolId: targetId,
      weatherId,
      mode,
      effectiveControl: compat.effectiveControl,
      effectiveWeightMultiplier: compat.effectiveWeightMultiplier,
      netCurrencyPerHour:
        simulation.status === "READY"
          ? Math.round(simulation.tree.netCurrencyPerHour)
          : null,
      calculationStatus: compat.calculationStatus,
    });
    setBuildLabel("");
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-harbor-teal">
          Keeperbound Lv 4 Configurator · Hard Stat-Cap Validator
        </p>
        <h1 className="mt-1 font-display text-[28px] font-bold text-ocean-ink sm:text-[32px]">
          Build Lab &amp; Outcome-Tree Simulator
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate">
          Validates Sovereign Enchants, 3 Affix Pillars, and Baits against
          verified v2.14.2 hard stat caps (Tryhard -0.13 Ctrl &amp; 25% slash,
          Masterline 2.25× Weight, Halibut/Oppressor 0.15 Ctrl, Verdant Oath
          locked 0.10 Ctrl, and Santa&apos;s Wishkeeper unverified +50% block).
        </p>
      </div>

      {/* Quick Trap-Verification Presets */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate/20 bg-foam p-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate">
          Quick Cap Presets:
        </span>
        {[
          {
            label: "Tryhard Cap (-0.13 & Slash 25%)",
            params: {
              rod: "tryhard_rod",
              primary: "magnitude_might",
              secondary: "peppermint",
              quest: "sanctified",
              mode: "BOSS",
            },
          },
          {
            label: "Masterline 2.25× Weight Trap",
            params: {
              rod: "masterline_rod",
              primary: "starforged_spirit",
              secondary: "sea_prince",
              limited: "holiday",
              bait: "heavy_weight_bait",
              mode: "MANUAL_PC",
            },
          },
          {
            label: "Halibut 0.15 Ctrl Cap",
            params: {
              rod: "halibut_harpoon",
              primary: "magnitude_might",
              bait: "rare_bait",
              mode: "MANUAL_PC",
            },
          },
          {
            label: "Verdant Oath 0.10 Penalty Immune",
            params: {
              rod: "verdant_oath",
              primary: "fractured",
              quest: "sanctified",
              mode: "MANUAL_PC",
            },
          },
          {
            label: "Wishkeeper +50% Unverified Block",
            params: {
              rod: "santas_wishkeeper",
              primary: "holiday",
              secondary: "ribboned",
              mode: "MANUAL_PC",
            },
          },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset.params)}
            className="min-h-[40px] rounded-lg border border-slate/30 bg-parchment px-3 py-1.5 font-mono text-xs font-medium text-ocean-ink hover:border-harbor-teal"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Configurator Form (lg:col-span-7) */}
        <section
          aria-label="Build loadout selectors"
          className="space-y-4 rounded-2xl border border-slate/25 bg-foam p-5 lg:col-span-7"
        >
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            Loadout Configuration
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate sm:col-span-2">
              1. Fishing Rod (All 285 Documented Rods)
              <select
                aria-label="Select fishing rod"
                value={rod.rod_id}
                onChange={(e) => updateUrl({ rod: e.target.value })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm font-semibold text-ocean-ink"
              >
                {rods.map((r) => (
                  <option key={r.rod_id} value={r.rod_id}>
                    {r.canonical_name} ({r.availability_state})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              2. Primary / Sovereign Enchant
              <select
                aria-label="Primary or Sovereign Enchant"
                value={primaryId}
                onChange={(e) => updateUrl({ primary: e.target.value || null })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="">None</option>
                {primaryEnchants.map((e) => (
                  <option key={e.enchant_id} value={e.enchant_id}>
                    {e.name} ({e.slot_type})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              3. Secondary / Cosmic Enchant
              <select
                aria-label="Secondary or Cosmic Enchant"
                value={secondaryId}
                onChange={(e) =>
                  updateUrl({ secondary: e.target.value || null })
                }
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="">None</option>
                {secondaryEnchants.map((e) => (
                  <option key={e.enchant_id} value={e.enchant_id}>
                    {e.name} ({e.slot_type})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              4a. Twisted Pillar Affix (Keeper Lv 4)
              <select
                aria-label="Twisted Pillar Affix"
                value={twistedId}
                onChange={(e) => updateUrl({ twisted: e.target.value || null })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="">None</option>
                {twistedEnchants.map((e) => (
                  <option key={e.enchant_id} value={e.enchant_id}>
                    {e.name} (Stats NOT_PUBLISHED)
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              4b. Quest Pillar Affix (Keeper Lv 4)
              <select
                aria-label="Quest Pillar Affix"
                value={questId}
                onChange={(e) => updateUrl({ quest: e.target.value || null })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="">None</option>
                {questEnchants.map((e) => (
                  <option key={e.enchant_id} value={e.enchant_id}>
                    {e.name} (+10% PS, +10% TPS)
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              4c. Limited Pillar Affix (Keeper Lv 4)
              <select
                aria-label="Limited Pillar Affix"
                value={limitedId}
                onChange={(e) => updateUrl({ limited: e.target.value || null })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="">None</option>
                {limitedAffixes.map((e) => (
                  <option key={e.enchant_id} value={e.enchant_id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              5. Bait Selection
              <select
                aria-label="Bait Selection"
                value={baitId}
                onChange={(e) => updateUrl({ bait: e.target.value })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                {BAIT_PRESETS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate sm:col-span-2">
              6. Target Pool &amp; Location
              <select
                aria-label="Target Pool and Location"
                value={targetId}
                onChange={(e) => updateUrl({ target: e.target.value })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                {TARGET_PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              7. Weather &amp; Cycle
              <select
                aria-label="Weather and Cycle"
                value={weatherId}
                onChange={(e) => updateUrl({ weather: e.target.value })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                {WEATHER_PRESETS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate">
              8. Input Mode
              <select
                aria-label="Input Mode"
                value={mode}
                onChange={(e) => updateUrl({ mode: e.target.value })}
                className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate/35 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              >
                <option value="MANUAL_PC">Manual PC</option>
                <option value="MANUAL_MOBILE">Manual Mobile</option>
                <option value="AFK_PC">AFK PC</option>
                <option value="AFK_MOBILE">AFK Mobile</option>
                <option value="BOSS">Boss Hunt</option>
              </select>
            </label>
          </div>
        </section>

        {/* Right Live Output & Coral Trap Warnings (lg:col-span-5) */}
        <section
          aria-label="Computed build output and warnings"
          className="space-y-4 lg:col-span-5"
        >
          {/* Automatic Coral Trap Warnings */}
          {(compat.warnings.length > 0 || targetTrapWarnings.length > 0) && (
            <div
              role="alert"
              data-testid="build-lab-warnings"
              className="space-y-2 rounded-2xl border-2 border-coral bg-coral/15 p-4 text-xs text-ocean-ink"
            >
              <p className="font-mono font-bold uppercase tracking-wider text-coral">
                ⚠ Stat-Cap &amp; Compatibility Warnings (
                {compat.warnings.length + targetTrapWarnings.length})
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                {compat.warnings.map((w, i) => (
                  <li key={`${w.code}-${i}`}>
                    <strong className="font-mono">[{w.code}]</strong> {w.message}
                  </li>
                ))}
                {targetTrapWarnings.map((tw, i) => (
                  <li key={`target-${i}`}>{tw}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Computed Effective Telemetry Card */}
          <div className="rounded-2xl border border-slate/25 bg-foam p-5">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              Effective Loadout Output
            </h2>

            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate/20 bg-parchment p-3">
                <dt className="text-slate">Effective Control</dt>
                <dd className="metric-tabular mt-1 font-mono text-base font-bold text-ocean-ink">
                  {typeof compat.effectiveControl === "number"
                    ? compat.effectiveControl.toFixed(2)
                    : compat.effectiveControl}
                  {compat.controlPenaltyImmune ? " (Locked)" : ""}
                </dd>
              </div>
              <div className="rounded-lg border border-slate/20 bg-parchment p-3">
                <dt className="text-slate">Enchant Weight Mult</dt>
                <dd className="metric-tabular mt-1 font-mono text-base font-bold text-ocean-ink">
                  {compat.effectiveWeightMultiplier.toFixed(2)}×
                </dd>
              </div>
              <div className="rounded-lg border border-slate/20 bg-parchment p-3">
                <dt className="text-slate">External Slash Power</dt>
                <dd className="metric-tabular mt-1 font-mono text-base font-bold text-ocean-ink">
                  {Math.round(compat.externalSlashMultiplier * 100)}%
                  {compat.externalSlashStunDisabled ? " (No Stun)" : ""}
                </dd>
              </div>
              <div className="rounded-lg border border-slate/20 bg-parchment p-3">
                <dt className="text-slate">Max Weight Limit</dt>
                <dd className="metric-tabular mt-1 font-mono text-base font-bold text-ocean-ink">
                  {formatMetricValue(
                    rod.stats_snapshot.max_weight.value,
                    rod.stats_snapshot.max_weight.unit
                  )}
                </dd>
              </div>
            </dl>

            {/* Outcome-Tree C$/h or Insufficient Evidence */}
            <div className="mt-4 rounded-xl border border-slate/25 bg-parchment p-4">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-slate">
                Non-Double-Counting Outcome-Tree Yield
              </p>
              {simulation.status === "READY" ? (
                <div className="mt-2 space-y-1.5">
                  <p className="metric-tabular font-mono text-2xl font-bold text-harbor-teal">
                    {Math.round(
                      simulation.tree.netCurrencyPerHour
                    ).toLocaleString("en-US")}{" "}
                    C$/h
                  </p>
                  <p className="metric-tabular font-mono text-xs text-slate">
                    E[Mult]:{" "}
                    {simulation.tree.expectedMutationMultiplier.toFixed(3)}× ·
                    E[Attr]:{" "}
                    {simulation.tree.expectedAttributeMultiplier.toFixed(4)}× ·
                    Weight: {simulation.finalWeightMult.toFixed(2)}×
                  </p>
                  <p className="metric-tabular font-mono text-xs text-slate">
                    Bite Wait (99% Lure Cap):{" "}
                    {simulation.biteWaitSec.toFixed(2)}s ·{" "}
                    {simulation.tree.cyclesPerHour.toFixed(1)} casts/h
                  </p>
                </div>
              ) : (
                <p
                  data-testid="build-insufficient-evidence"
                  className="mt-2 font-mono text-sm font-bold text-coral"
                >
                  {simulation.reason ?? "Not enough evidence to calculate"}
                </p>
              )}
            </div>

            {/* Save Build to localStorage */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={buildLabel}
                onChange={(e) => setBuildLabel(e.target.value)}
                placeholder="Label this build (optional)..."
                aria-label="Build label"
                className="min-h-[44px] flex-1 rounded-lg border border-slate/30 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              />
              <button
                type="button"
                onClick={handleSaveBuild}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
              >
                Save Build
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Saved Builds Comparison Drawer (localStorage) */}
      {savedBuilds.length > 0 && (
        <section className="rounded-2xl border border-slate/25 bg-foam p-5">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            Saved Local Builds ({savedBuilds.length})
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {savedBuilds.map((b) => (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-xl border border-slate/20 bg-parchment p-4 text-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <strong className="font-display text-sm text-ocean-ink">
                      {b.label}
                    </strong>
                    <button
                      type="button"
                      onClick={() => removeBuild(b.id)}
                      className="min-h-[32px] rounded px-2 font-mono text-slate hover:text-coral"
                      aria-label={`Delete saved build ${b.label}`}
                    >
                      ×
                    </button>
                  </div>
                  <p className="mt-1 text-slate">
                    {b.rodName} · Mode: {b.mode}
                  </p>
                  <p className="metric-tabular mt-2 font-mono font-bold text-ocean-ink">
                    Ctrl: {b.effectiveControl} · Weight:{" "}
                    {b.effectiveWeightMultiplier}× ·{" "}
                    {b.netCurrencyPerHour !== null
                      ? `${b.netCurrencyPerHour.toLocaleString("en-US")} C$/h`
                      : "Not enough evidence"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateUrl({
                      rod: b.rodId,
                      primary: b.primaryEnchantId || null,
                      secondary: b.secondaryEnchantId || null,
                      twisted: b.twistedAffixId || null,
                      quest: b.questAffixId || null,
                      limited: b.limitedAffixId || null,
                      bait: b.baitId,
                      target: b.targetPoolId,
                      weather: b.weatherId,
                      mode: b.mode,
                    })
                  }
                  className="mt-3 min-h-[40px] rounded-lg border border-harbor-teal/45 bg-foam px-3 py-1.5 font-semibold text-harbor-teal hover:bg-harbor-teal hover:text-foam"
                >
                  Load into Configurator
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
