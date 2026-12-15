import React from "react";

export function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-harbor-teal/40 bg-foam px-3 py-1.5 text-xs font-medium text-ocean-ink transition-colors duration-hover ease-harbor hover:border-coral hover:bg-coral/10"
      aria-label={`Remove filter ${label}`}
    >
      <span>{label}</span>
      <span className="font-mono text-sm font-bold text-slate" aria-hidden="true">
        ×
      </span>
    </button>
  );
}
