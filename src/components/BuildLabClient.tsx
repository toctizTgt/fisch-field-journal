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
import { useLanguage } from "@/hooks/useLanguage";
import { MODE_LABELS } from "@/lib/i18n";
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
    name: "Northstar Bait (+40% Lure, +5% FPS/PS, 30% Northstar 10×)",
    costPerCast: 1_500,
    lureBonus: 40,
    controlBonus: 0,
    weightMult: 1.0,
    fpsBonus: 5,
    extraMutation: {
      name: "Northstar (Bait)",
      probability: 0.3,
      multiplier: 10.0,
      priority: 1,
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
    name: "Snail Bait (+0.10 Control, -20% Lure — Halibut Exception)",
    costPerCast: 500,
    lureBonus: -20,
    controlBonus: 0.1,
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
  fischmasRecommended: boolean;
}

const TARGET_PRESETS: TargetPoolPreset[] = [
  {
    id: "benchmark_10k",
    name: "Standard Pool (10,000 C$ avg · 6.8s cycle)",
    baseValue: 10_000,
    cycleSeconds: 6.8,
    maxRequiredKg: 500,
    fischmasRecommended: false,
  },
  {
    id: "krampus_kraken",
    name: "Krampus Kraken (-85% PL, Max 67,200 kg)",
    baseValue: 40_625,
    cycleSeconds: 18.0,
    maxRequiredKg: 67_200,
    fischmasRecommended: false,
  },
  {
    id: "hollyfrost_serpent",
    name: "Hollyfrost Serpent (Avg 52,361 C$, Max 18,900 kg, -90% PL)",
    baseValue: 52_361.1,
    cycleSeconds: 22.0,
    maxRequiredKg: 18_900,
    fischmasRecommended: true,
  },
  {
    id: "northstar_shark",
    name: "Northstar Shark (Avg 34,258 C$, Max 32,550 kg, -90% PL)",
    baseValue: 34_258.1,
    cycleSeconds: 16.0,
    maxRequiredKg: 32_550,
    fischmasRecommended: false,
  },
];

const WEATHER_PRESETS = [
  { id: "clear", name: "Clear / Neutral Weather" },
  { id: "northstar_borealis", name: "Northstar Borealis (10× Luck, Event Mutations)" },
  { id: "winter_weekend", name: "Winter Weekend Festival (+15% Event Boost)" },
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

// Extra penalty test enchants documented for Verdant Oath immunity
const EXTRA_PENALTY_ENCHANTS: EnchantRecord[] = [
  {
    enchant_id: "fractured",
    name: "Fractured (Control Penalty Test)",
    slot_type: "PRIMARY",
    relic_source: "Twisted Relic",
    effects: {
      control: -0.1,
      progress_speed: 50,
      summary: "+50% Progress Speed, -0.10 Control (Verdant Oath immune)",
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
  const { lang, t } = useLanguage();
  const [buildLabel, setBuildLabel] = useState("");
  const [showBreakdown, setShowBreakdown] = useState(false);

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
    () => TARGET_PRESETS.find((tp) => tp.id === targetId) ?? TARGET_PRESETS[0],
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

  const targetTrapWarnings = useMemo(() => {
    const list: string[] = [];
    const maxW = rod.stats_snapshot.max_weight.value;
    if (typeof maxW === "number" && maxW < target.maxRequiredKg) {
      list.push(
        t(
          `Giới hạn Max Kg (v2.14.2): ${rod.canonical_name} (${maxW.toLocaleString("en-US")} kg) nhỏ hơn trọng lượng tối đa của ${target.name} (${target.maxRequiredKg.toLocaleString("en-US")} kg).`,
          `v2.14.2 Boss Max Kg Fix: ${rod.canonical_name} (${maxW.toLocaleString("en-US")} kg) is below ${target.name} max weight (${target.maxRequiredKg.toLocaleString("en-US")} kg).`
        )
      );
    }
    if (target.fischmasRecommended && !FISCHMAS_ROD_IDS.has(rod.rod_id)) {
      list.push(
        t(
          `Lưu ý Hollyfrost Serpent: Cần bạn chọn chưa thuộc nhóm Fischmas. Một số hướng dẫn cho biết nên dùng cần Fischmas (như Santa's Wishkeeper) dù Wiki không khóa cứng điều kiện này.`,
          `Hollyfrost Serpent note: ${rod.canonical_name} is not a Fischmas rod (recommended in Santa Q15, though Wiki notes general rod use).`
        )
      );
    }
    return list;
  }, [rod, t, target]);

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
        { name: "Northstar (Weather)", probability: 0.02, multiplier: 10.0, priority: 1 },
        { name: "Candied (Weather)", probability: 0.02, multiplier: 7.8, priority: 0 },
        { name: "Holiday (Weather)", probability: 0.06, multiplier: 7.0, priority: 0 },
        { name: "Snowman (Weather)", probability: 0.05, multiplier: 6.0, priority: 0 },
        { name: "Ribboned (Weather)", probability: 0.05, multiplier: 5.5, priority: 0 },
        { name: "Nice (Weather)", probability: 0.03, multiplier: 5.2, priority: 0 },
        { name: "Icicled (Weather)", probability: 0.03, multiplier: 5.0, priority: 1 },
        { name: "Frosty the (Weather)", probability: 0.05, multiplier: 5.0, priority: 0 },
        { name: "Baubled (Weather)", probability: 0.05, multiplier: 5.0, priority: 0 },
        { name: "Cookie (Weather)", probability: 0.03, multiplier: 5.0, priority: 0 },
        { name: "Naughty (Weather)", probability: 0.04, multiplier: 2.5, priority: 0 }
      );
    }

    const weatherAttrBonus = weatherId === "northstar_borealis" ? 0.05 : 0;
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

    // Innate rod weight passive: Black Fairy/Oppressor +65%, Halibut +20% (1.2x)
    let rodWeightMult = 1.0;
    if (rod.rod_id === "black_fairy" || rod.rod_id === "oppressor")
      rodWeightMult = 1.65;
    if (rod.rod_id === "halibut_harpoon") rodWeightMult = 1.2;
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
      pShiny: 0.01 + shinyBonus + weatherAttrBonus,
      pSparkling: 0.01 + sparklingBonus + weatherAttrBonus,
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
  const limitedAffixes = allEnchants.filter(
    (e) => e.slot_type === "AFFIX_LIMITED_PILLAR"
  );

  const handleSaveBuild = () => {
    const label = buildLabel.trim() || `${rod.canonical_name} (${mode})`;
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
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
          {t("Phòng thử Build & Giới hạn chỉ số", "Build Lab & Stat Cap Checker")}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
          {t("Phòng Build & Tính Lãi C$/giờ", "Build Lab & Profit Simulator")}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate">
          {t(
            "Ghép Cần + Sovereign/Enchant + 3 Trụ Affix + Mồi để kiểm tra các giới hạn cứng (Tryhard -0.13, Masterline 2.25×, Halibut/Oppressor 0.15) và ước tính thu nhập thực tế.",
            "Combine Rods, Enchants, 3 Keeperbound Affix Pillars, and Bait to validate hard stat caps and non-double-counting hourly C$."
          )}
        </p>
      </header>

      {/* Quick Cap Presets */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate/20 bg-foam p-3.5">
        <span className="text-xs font-semibold text-slate">
          {t("Thử nhanh:", "Quick Presets:")}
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
              limited: "affix_santa",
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
            label: "Verdant Oath 0.10 Immune",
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
            className="min-h-[36px] rounded-xl border border-slate/25 bg-parchment px-3 py-1.5 text-xs font-medium text-ocean-ink hover:border-harbor-teal"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Clean Step-by-Step Form */}
        <section
          aria-label={t("Cấu hình trang bị", "Build configuration")}
          className="space-y-5 rounded-2xl border border-slate/20 bg-foam p-5 lg:col-span-7"
        >
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-harbor-teal">
              {t("Bước 1 · Chọn Cần & Lối chơi", "Step 1 · Rod & Play Mode")}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Cần câu (285 cây)", "Fishing Rod (285)")}</span>
                <select
                  value={rod.rod_id}
                  onChange={(e) => updateUrl({ rod: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  {rods.map((r) => (
                    <option key={r.rod_id} value={r.rod_id}>
                      {r.canonical_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Chế độ chơi", "Play Mode")}</span>
                <select
                  value={mode}
                  onChange={(e) => updateUrl({ mode: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  {(Object.keys(MODE_LABELS) as ScoreMode[]).map((mId) => (
                    <option key={mId} value={mId}>
                      {MODE_LABELS[mId][lang]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate/15 pt-4">
            <h2 className="text-sm font-bold text-harbor-teal">
              {t("Bước 2 · Enchant & 3 Trụ Affix (Keeper Lv 4)", "Step 2 · Enchants & 3 Affix Pillars")}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Enchant Chính / Sovereign", "Primary / Sovereign")}</span>
                <select
                  value={primaryId}
                  onChange={(e) => updateUrl({ primary: e.target.value || null })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  <option value="">{t("— Không chọn —", "— None —")}</option>
                  {primaryEnchants.map((e) => (
                    <option key={e.enchant_id} value={e.enchant_id}>
                      {e.name} ({e.effects.summary})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Enchant Phụ (Cosmic / Limited)", "Secondary Enchant")}</span>
                <select
                  value={secondaryId}
                  onChange={(e) => updateUrl({ secondary: e.target.value || null })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  <option value="">{t("— Không chọn —", "— None —")}</option>
                  {secondaryEnchants.map((e) => (
                    <option key={e.enchant_id} value={e.enchant_id}>
                      {e.name} ({e.effects.summary})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Trụ Twisted", "Twisted Pillar Affix")}</span>
                <select
                  value={twistedId}
                  onChange={(e) => updateUrl({ twisted: e.target.value || null })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  <option value="">{t("— Không chọn —", "— None —")}</option>
                  {twistedEnchants.map((e) => (
                    <option key={e.enchant_id} value={e.enchant_id}>
                      {e.name} ({e.effects.summary})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Trụ Quest (Song of Deep...)", "Quest Pillar Affix")}</span>
                <select
                  value={questId}
                  onChange={(e) => updateUrl({ quest: e.target.value || null })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  <option value="">{t("— Không chọn —", "— None —")}</option>
                  {questEnchants.map((e) => (
                    <option key={e.enchant_id} value={e.enchant_id}>
                      {e.name} ({e.effects.summary})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink sm:col-span-2">
                <span>{t("Trụ Limited (Keeper Lv 4)", "Limited Pillar Affix")}</span>
                <select
                  value={limitedId}
                  onChange={(e) => updateUrl({ limited: e.target.value || null })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  <option value="">{t("— Không chọn —", "— None —")}</option>
                  {limitedAffixes.map((e) => (
                    <option key={e.enchant_id} value={e.enchant_id}>
                      {e.name} ({e.effects.summary})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate/15 pt-4">
            <h2 className="text-sm font-bold text-harbor-teal">
              {t("Bước 3 · Mồi, Thời tiết & Cá mục tiêu", "Step 3 · Bait, Weather & Target")}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Mồi (Bait)", "Bait")}</span>
                <select
                  value={bait.id}
                  onChange={(e) => updateUrl({ bait: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  {BAIT_PRESETS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Thời tiết / Sự kiện", "Weather")}</span>
                <select
                  value={weatherId}
                  onChange={(e) => updateUrl({ weather: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  {WEATHER_PRESETS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-ocean-ink">
                <span>{t("Mục tiêu farm", "Target Pool")}</span>
                <select
                  value={target.id}
                  onChange={(e) => updateUrl({ target: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
                >
                  {TARGET_PRESETS.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </section>

        {/* Right: Clean Output Verdict */}
        <section
          aria-label={t("Kết quả kiểm định", "Build results")}
          className="space-y-4 lg:col-span-5"
        >
          <div className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm">
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Kết quả Build:", "Build Output:")} {compat.rodName}
            </h2>

            {/* Warnings */}
            <div data-testid="build-lab-warnings" className="mt-3 space-y-2">
              {compat.warnings.map((w, idx) => (
                <div
                  key={`${w.code}-${idx}`}
                  className={`rounded-xl border p-3 text-xs ${
                    w.severity === "error"
                      ? "border-coral bg-coral/12 text-ocean-ink"
                      : w.severity === "warning"
                      ? "border-brass/50 bg-brass/15 text-ocean-ink"
                      : "border-harbor-teal/35 bg-parchment text-ocean-ink"
                  }`}
                >
                  <p className="font-semibold">{w.message}</p>
                </div>
              ))}
              {targetTrapWarnings.map((tw, idx) => (
                <div
                  key={`trap-${idx}`}
                  className="rounded-xl border border-coral/70 bg-coral/10 p-3 text-xs font-medium text-ocean-ink"
                >
                  {tw}
                </div>
              ))}
            </div>

            {/* Expected Profit Headline */}
            <div className="mt-4 rounded-xl border border-harbor-teal/30 bg-parchment p-4">
              <p className="text-xs font-semibold text-harbor-teal">
                {t("Thu nhập ròng ước tính / giờ", "Estimated Net C$ / Hour")}
              </p>

              {simulation.status === "READY" ? (
                <div className="mt-2">
                  <p className="metric-tabular font-display text-3xl font-bold text-ocean-ink">
                    {Math.round(simulation.tree.netCurrencyPerHour).toLocaleString("en-US")}{" "}
                    <span className="text-base font-semibold text-slate">C$/h</span>
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate/15 pt-3 text-xs">
                    <div>
                      <span className="text-slate">Control</span>
                      <p className="metric-tabular font-mono font-bold text-ocean-ink">
                        {compat.effectiveControl ?? "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate">{t("Hệ số Kg", "Weight")}</span>
                      <p className="metric-tabular font-mono font-bold text-ocean-ink">
                        {simulation.finalWeightMult.toFixed(2)}×
                      </p>
                    </div>
                    <div>
                      <span className="text-slate">{t("Nhịp câu", "Cycle")}</span>
                      <p className="metric-tabular font-mono font-bold text-ocean-ink">
                        {(target.cycleSeconds + simulation.biteWaitSec).toFixed(1)}s
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowBreakdown((v) => !v)}
                    className="mt-3 text-xs font-semibold text-harbor-teal hover:underline"
                  >
                    {showBreakdown
                      ? t("Ẩn chi tiết công thức ▲", "Hide math details ▲")
                      : t("Xem chi tiết công thức Mutation & Lure ▼", "Show math details ▼")}
                  </button>

                  {showBreakdown && (
                    <div className="mt-3 space-y-1.5 border-t border-slate/15 pt-2.5 text-xs text-slate">
                      <p>
                        {t("Tổng Lure:", "Effective Lure:")}{" "}
                        <strong className="text-ocean-ink">
                          {formatMetricValue(simulation.totalLure, "%")}
                        </strong>{" "}
                        ({t("đợi cắn câu", "bite wait")} {simulation.biteWaitSec.toFixed(2)}s)
                      </p>
                      <p>
                        {t("Trung bình Mutation:", "Expected Mutation:")}{" "}
                        <strong className="text-ocean-ink">
                          {simulation.tree.expectedMutationMultiplier.toFixed(2)}×
                        </strong>{" "}
                        · {t("Shiny/Sparkling:", "Shiny/Sparkling:")}{" "}
                        <strong className="text-ocean-ink">
                          {simulation.tree.expectedAttributeMultiplier.toFixed(3)}×
                        </strong>
                      </p>
                      {simulation.tree.normalizedMutations.slice(0, 5).map((m) => (
                        <p key={m.name} className="flex justify-between font-mono text-[11px]">
                          <span>
                            {m.name} ({m.multiplier}×)
                          </span>
                          <span>{(m.effectiveProbability * 100).toFixed(1)}%</span>
                        </p>
                      ))}
                    </div>
                  )}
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

            {/* Save Build */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={buildLabel}
                onChange={(e) => setBuildLabel(e.target.value)}
                placeholder={t("Đặt tên build (tùy chọn)...", "Label this build...")}
                aria-label="Build label"
                className="min-h-[42px] flex-1 rounded-xl border border-slate/25 bg-parchment px-3 py-2 text-sm text-ocean-ink"
              />
              <button
                type="button"
                onClick={handleSaveBuild}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
              >
                {t("Lưu Build", "Save Build")}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Saved Builds */}
      {savedBuilds.length > 0 && (
        <section className="rounded-2xl border border-slate/20 bg-foam p-5">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t(`Build đã lưu (${savedBuilds.length})`, `Saved Builds (${savedBuilds.length})`)}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {savedBuilds.map((b) => (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-xl border border-slate/20 bg-parchment p-4 text-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <strong className="font-display text-sm text-ocean-ink">{b.label}</strong>
                    <button
                      type="button"
                      onClick={() => removeBuild(b.id)}
                      className="rounded px-2 text-slate hover:text-coral"
                      aria-label={`Delete ${b.label}`}
                    >
                      ×
                    </button>
                  </div>
                  <p className="mt-1 text-slate">
                    {b.rodName} · {b.mode}
                  </p>
                  <p className="metric-tabular mt-2 font-mono font-bold text-ocean-ink">
                    Ctrl: {b.effectiveControl ?? "—"} · Kg: {b.effectiveWeightMultiplier}× ·{" "}
                    {b.netCurrencyPerHour !== null
                      ? `${b.netCurrencyPerHour.toLocaleString("en-US")} C$/h`
                      : t("Thiếu dữ liệu", "Insufficient evidence")}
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
                  className="mt-3 min-h-[38px] rounded-xl border border-harbor-teal/40 bg-foam px-3 py-1.5 font-semibold text-harbor-teal hover:bg-harbor-teal hover:text-foam"
                >
                  {t("Nạp lại cấu hình", "Load Build")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
