"use client";

import { useCallback, useEffect, useState } from "react";

export interface SavedBuildConfig {
  id: string;
  label: string;
  savedAt: string;
  rodId: string;
  rodName: string;
  primaryEnchantId: string;
  secondaryEnchantId: string;
  twistedAffixId: string;
  questAffixId: string;
  limitedAffixId: string;
  baitId: string;
  targetPoolId: string;
  weatherId: string;
  mode: "MANUAL_PC" | "MANUAL_MOBILE" | "AFK_PC" | "AFK_MOBILE" | "BOSS";
  effectiveControl: number | "UNKNOWN";
  effectiveWeightMultiplier: number;
  netCurrencyPerHour: number | null;
  calculationStatus: "COMPUTED" | "INSUFFICIENT_EVIDENCE";
}

const STORAGE_KEY = "ffj_saved_builds_v2142";

export function useSavedBuilds() {
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildConfig[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedBuilds(parsed);
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const saveBuild = useCallback((build: Omit<SavedBuildConfig, "id" | "savedAt">) => {
    setSavedBuilds((prev) => {
      const entry: SavedBuildConfig = {
        ...build,
        id: `bld_${Date.now()}`,
        savedAt: new Date().toISOString(),
      };
      const next = [entry, ...prev].slice(0, 12);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("ffj-local-change"));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const removeBuild = useCallback((id: string) => {
    setSavedBuilds((prev) => {
      const next = prev.filter((b) => b.id !== id);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("ffj-local-change"));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  return { savedBuilds, saveBuild, removeBuild };
}
