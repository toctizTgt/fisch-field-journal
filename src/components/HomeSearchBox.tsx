"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/hooks/useLanguage";

const QUICK_TOKENS = [
  "Masterline Rod",
  "Santa's Wishkeeper",
  "Control -0.37",
  "Candy Cane Clobber",
  "Miraculous",
];

export function HomeSearchBox() {
  const router = useRouter();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/rods?q=${encodeURIComponent(q)}` : "/rods");
  };

  return (
    <div>
      <form onSubmit={onSubmit} className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="home-hero-search" className="sr-only">
          {t("Tìm trong 285 cần câu", "Search 285 rods")}
        </label>
        <input
          id="home-hero-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            'Nhập tên cần, NPC, vùng, mutation hoặc chỉ số (vd: "Masterline", "Control -0.37")...',
            'Find rod, NPC, region, mutation, or exact stat token (e.g. "Control -0.37")...'
          )}
          className="min-h-[46px] w-full min-w-0 flex-1 rounded-xl border border-slate/25 bg-parchment px-4 py-2.5 text-sm text-ocean-ink placeholder:text-slate"
        />
        <button
          type="submit"
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-xl bg-harbor-teal px-6 py-2.5 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
        >
          {t("Tra cứu ngay", "Search")}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate">
          {t("Gợi ý nhanh:", "Quick searches:")}
        </span>
        {QUICK_TOKENS.map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() => router.push(`/rods?q=${encodeURIComponent(tok)}`)}
            className="inline-flex min-h-[34px] items-center rounded-lg border border-slate/20 bg-parchment px-2.5 py-1 text-xs font-medium text-ocean-ink hover:border-harbor-teal hover:text-harbor-teal"
          >
            {tok}
          </button>
        ))}
      </div>
    </div>
  );
}
