"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "ffj_compare_rods_v2142";
export const MAX_COMPARE_RODS = 4;

interface CompareTrayContextValue {
  selectedIds: string[];
  isSelected: (rodId: string) => boolean;
  toggleRod: (rodId: string) => void;
  setRodIds: (ids: string[]) => void;
  clearTray: () => void;
}

const CompareTrayContext = createContext<CompareTrayContextValue | null>(null);

export function CompareTrayProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSelectedIds(
            parsed
              .filter((x): x is string => typeof x === "string" && x.length > 0)
              .slice(0, MAX_COMPARE_RODS)
          );
        }
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, []);

  const persist = useCallback((next: string[]) => {
    setSelectedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const toggleRod = useCallback((rodId: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(rodId);
      let next: string[];
      if (exists) {
        next = prev.filter((id) => id !== rodId);
      } else if (prev.length >= MAX_COMPARE_RODS) {
        next = [...prev.slice(1), rodId];
      } else {
        next = [...prev, rodId];
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const setRodIds = useCallback(
    (ids: string[]) => {
      const dedup = Array.from(new Set(ids.filter(Boolean))).slice(
        0,
        MAX_COMPARE_RODS
      );
      persist(dedup);
    },
    [persist]
  );

  const clearTray = useCallback(() => {
    persist([]);
  }, [persist]);

  const isSelected = useCallback(
    (rodId: string) => selectedIds.includes(rodId),
    [selectedIds]
  );

  const value = useMemo(
    () => ({ selectedIds, isSelected, toggleRod, setRodIds, clearTray }),
    [selectedIds, isSelected, toggleRod, setRodIds, clearTray]
  );

  return (
    <CompareTrayContext.Provider value={value}>
      {children}
    </CompareTrayContext.Provider>
  );
}

export function useCompareTray(): CompareTrayContextValue {
  const ctx = useContext(CompareTrayContext);
  if (!ctx) {
    throw new Error("useCompareTray must be used inside CompareTrayProvider");
  }
  return ctx;
}
