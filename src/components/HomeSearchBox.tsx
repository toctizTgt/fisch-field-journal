"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

const QUICK_TOKENS = [
  "Control -0.37",
  "Santa's Wishkeeper",
  "Masterline Rod",
  "Candy Cane Clobber",
  "Miraculous",
];

export function HomeSearchBox() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/rods?q=${encodeURIComponent(q)}` : "/rods");
  };

  return (
    <div className="rounded-xl border border-slate/25 bg-foam p-4 sm:p-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="home-hero-search" className="sr-only">
          Search 285 documented rods
        </label>
        <input
          id="home-hero-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Find rod, NPC, region, mutation, or exact stat token (e.g. "Control -0.37")...'
          className="min-h-[46px] w-full min-w-0 flex-1 rounded-lg border border-slate/35 bg-parchment px-4 py-2.5 text-sm text-ocean-ink placeholder:text-slate"
        />
        <button
          type="submit"
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-lg bg-harbor-teal px-6 py-2.5 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
        >
          Search Ledger
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate">Quick tokens:</span>
        {QUICK_TOKENS.map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() => router.push(`/rods?q=${encodeURIComponent(tok)}`)}
            className="inline-flex min-h-[36px] items-center rounded-md border border-slate/25 bg-parchment px-2.5 py-1 font-mono text-xs text-ocean-ink hover:border-harbor-teal hover:text-harbor-teal"
          >
            {tok}
          </button>
        ))}
      </div>
    </div>
  );
}
