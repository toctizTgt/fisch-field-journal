"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlayerProfileInput } from "@/lib/availability";

const STORAGE_KEY = "ffj_player_profile_v2142";

const DEFAULT_PROFILE: PlayerProfileInput = {
  level: 500,
  currency: 5_000_000,
  peppermints: 5_350,
  completedQuests: [],
  completedBestiaries: [],
};

export function usePlayerReadiness() {
  const [profile, setProfile] = useState<PlayerProfileInput>(DEFAULT_PROFILE);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          setProfile({ ...DEFAULT_PROFILE, ...parsed.profile });
          setEnabled(Boolean(parsed.enabled));
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<PlayerProfileInput>, nextEnabled = true) => {
      setProfile((prev) => {
        const merged = { ...prev, ...patch };
        setEnabled(nextEnabled);
        try {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ profile: merged, enabled: nextEnabled })
          );
          window.dispatchEvent(new Event("ffj-local-change"));
        } catch {
          // Ignore
        }
        return merged;
      });
    },
    []
  );

  const toggleEnabled = useCallback(
    (val: boolean) => {
      setEnabled(val);
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ profile, enabled: val })
        );
      } catch {
        // Ignore
      }
    },
    [profile]
  );

  return { profile, enabled, updateProfile, toggleEnabled };
}
