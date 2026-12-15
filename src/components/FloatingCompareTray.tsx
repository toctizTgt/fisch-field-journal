"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCompareTray } from "@/hooks/useCompareTray";

export interface MinimalRodDirectoryItem {
  rod_id: string;
  canonical_name: string;
}

export function FloatingCompareTray({
  directory,
}: {
  directory: MinimalRodDirectoryItem[];
}) {
  const pathname = usePathname();
  const { selectedIds, toggleRod, clearTray } = useCompareTray();

  if (selectedIds.length === 0 || pathname === "/compare") {
    return null;
  }

  const nameMap = new Map(directory.map((d) => [d.rod_id, d.canonical_name]));
  const compareHref = `/compare?rods=${encodeURIComponent(selectedIds.join(","))}`;

  return (
    <aside
      aria-label="Floating rod comparison tray"
      className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-4xl rounded-xl border-2 border-sea-glass/60 bg-abyss p-3 text-foam shadow-lg lg:bottom-4 lg:left-64 lg:right-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="metric-tabular font-mono text-xs font-semibold text-sea-glass">
            Compare ({selectedIds.length}/4):
          </span>
          {selectedIds.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-md border border-foam/25 bg-ocean-ink px-2 py-1 text-xs text-foam"
            >
              <span className="max-w-[130px] truncate">
                {nameMap.get(id) ?? id}
              </span>
              <button
                type="button"
                onClick={() => toggleRod(id)}
                className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded hover:text-coral"
                aria-label={`Remove ${nameMap.get(id) ?? id} from compare tray`}
              >
                ×
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearTray}
            className="min-h-[44px] rounded-lg border border-foam/30 px-3 py-2 text-xs font-medium text-foam hover:border-coral hover:text-coral"
          >
            Clear
          </button>
          <Link
            href={compareHref}
            className="inline-flex min-h-[44px] items-center rounded-lg bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-sea-glass hover:text-abyss"
          >
            Open Compare ({selectedIds.length})
          </Link>
        </div>
      </div>
    </aside>
  );
}
