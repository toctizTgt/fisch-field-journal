"use client";

import React from "react";
import { useLanguage } from "@/hooks/useLanguage";

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switch"
      className="inline-flex shrink-0 items-center rounded-lg border border-slate/30 bg-parchment p-0.5 text-xs font-semibold"
    >
      <button
        type="button"
        onClick={() => setLang("vi")}
        aria-pressed={lang === "vi"}
        className={`min-h-[34px] rounded-md px-2.5 py-1 transition-colors duration-hover ease-harbor ${
          lang === "vi"
            ? "bg-harbor-teal text-foam shadow-sm"
            : "text-slate hover:text-ocean-ink"
        }`}
      >
        {compact ? "VI" : "Tiếng Việt"}
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`min-h-[34px] rounded-md px-2.5 py-1 transition-colors duration-hover ease-harbor ${
          lang === "en"
            ? "bg-harbor-teal text-foam shadow-sm"
            : "text-slate hover:text-ocean-ink"
        }`}
      >
        {compact ? "EN" : "English"}
      </button>
    </div>
  );
}
