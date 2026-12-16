"use client";

import React from "react";
import type {
  AvailabilityState,
  ConfidenceGrade,
  EvidenceStatus,
  PlayerReadiness,
  WishEligibility,
} from "@/types";
import { useLanguage } from "@/hooks/useLanguage";
import {
  AVAILABILITY_LABELS,
  EVIDENCE_LABELS,
  READINESS_LABELS,
  WISH_LABELS,
} from "@/lib/i18n";

const AVAILABILITY_STYLE: Record<
  AvailabilityState,
  { classes: string; icon: "check" | "star" | "lock" | "clock" | "warn" | "archive" | "help" }
> = {
  AVAILABLE_NOW: {
    classes: "border-harbor-teal/35 bg-harbor-teal/10 text-harbor-teal",
    icon: "check",
  },
  EVENT_ACTIVE: {
    classes: "border-brass/45 bg-brass/15 text-ocean-ink",
    icon: "star",
  },
  ROTATION_ACTIVE: {
    classes: "border-brass/45 bg-brass/15 text-ocean-ink",
    icon: "clock",
  },
  CONDITIONAL: {
    classes: "border-harbor-teal/30 bg-parchment text-ocean-ink",
    icon: "lock",
  },
  SCHEDULED: {
    classes: "border-brass/40 bg-parchment text-ocean-ink",
    icon: "clock",
  },
  CONFLICTED: {
    classes: "border-coral/70 bg-coral/12 text-ocean-ink",
    icon: "warn",
  },
  OWNED_ONLY: {
    classes: "border-slate/30 bg-parchment text-slate",
    icon: "lock",
  },
  UNOBTAINABLE: {
    classes: "border-slate/25 bg-parchment text-slate",
    icon: "archive",
  },
  UNKNOWN: {
    classes: "border-slate/30 bg-parchment text-slate",
    icon: "help",
  },
};

function StatusIcon({ kind }: { kind: string }) {
  switch (kind) {
    case "check":
      return (
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z" />
        </svg>
      );
    case "star":
      return (
        <svg className="h-3.5 w-3.5 shrink-0 text-brass" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.25l2.06 4.18 4.61.67-3.34 3.25.79 4.6L8 11.78l-4.12 2.17.79-4.6L1.33 6.1l4.61-.67L8 1.25z" />
        </svg>
      );
    case "lock":
      return (
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M4.5 6V4.5a3.5 3.5 0 017 0V6h.75A1.75 1.75 0 0114 7.75v5.5A1.75 1.75 0 0112.25 15h-8.5A1.75 1.75 0 012 13.25v-5.5A1.75 1.75 0 013.75 6H4.5zm1.5 0h4V4.5a2 2 0 10-4 0V6z" />
        </svg>
      );
    case "clock":
      return (
        <svg className="h-3.5 w-3.5 shrink-0 text-brass" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8.75 4.75v3.19l2.28 1.32-.75 1.3-2.66-1.54A.75.75 0 017.25 8.37V4.75h1.5z" />
        </svg>
      );
    case "warn":
      return (
        <svg className="h-3.5 w-3.5 shrink-0 text-coral" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M7.13 2.02a1 1 0 011.74 0l5.86 10.48A1 1 0 0113.86 14H2.14a1 1 0 01-.87-1.5L7.13 2.02zM8 5.5a.75.75 0 00-.75.75v2.75a.75.75 0 001.5 0V6.25A.75.75 0 008 5.5zm0 6.5a.88.88 0 100-1.75.88.88 0 000 1.75z" />
        </svg>
      );
    case "archive":
      return (
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M2 3.25C2 2.56 2.56 2 3.25 2h9.5c.69 0 1.25.56 1.25 1.25v1.5c0 .69-.56 1.25-1.25 1.25h-.25v6.75c0 .69-.56 1.25-1.25 1.25h-6.5c-.69 0-1.25-.56-1.25-1.25V6h-.25C2.56 6 2 5.44 2 4.75v-1.5zm4.25 5.25a.75.75 0 000 1.5h3.5a.75.75 0 000-1.5h-3.5z" />
        </svg>
      );
    default:
      return (
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zm0 9.75a.88.88 0 110 1.75.88.88 0 010-1.75zm-.05-6.75c1.38 0 2.3.82 2.3 2.02 0 .9-.48 1.46-1.22 1.88-.43.25-.53.44-.53.85v.25H7.1v-.38c0-.76.33-1.2 1.04-1.61.48-.28.74-.56.74-.99 0-.47-.39-.77-.95-.77-.57 0-.96.32-1.03.85H5.5c.09-1.25 1.05-2.1 2.45-2.1z" />
        </svg>
      );
  }
}

export function AvailabilityBadge({ state }: { state: AvailabilityState }) {
  const { lang } = useLanguage();
  const style = AVAILABILITY_STYLE[state];
  const label = AVAILABILITY_LABELS[state][lang];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.classes}`}
    >
      <StatusIcon kind={style.icon} />
      <span>{label}</span>
    </span>
  );
}

export function WishBadge({ eligibility }: { eligibility: WishEligibility }) {
  const { lang } = useLanguage();
  const label = WISH_LABELS[eligibility][lang];

  if (eligibility === "CONFIRMED_BLACKLISTED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-coral/70 bg-coral/12 px-2.5 py-0.5 text-xs font-semibold text-ocean-ink">
        <StatusIcon kind="warn" />
        <span>{label}</span>
      </span>
    );
  }
  if (eligibility === "CONFIRMED_ELIGIBLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-harbor-teal/35 bg-harbor-teal/10 px-2.5 py-0.5 text-xs font-semibold text-harbor-teal">
        <StatusIcon kind="check" />
        <span>{label}</span>
      </span>
    );
  }
  if (eligibility === "PROBABLE_ELIGIBLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-brass/45 bg-brass/15 px-2.5 py-0.5 text-xs font-semibold text-ocean-ink">
        <StatusIcon kind="star" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate/25 bg-parchment px-2.5 py-0.5 text-xs font-medium text-slate">
      <StatusIcon kind="help" />
      <span>{label}</span>
    </span>
  );
}

const EVIDENCE_STYLE: Record<
  EvidenceStatus,
  { classes: string; icon: string }
> = {
  VERIFIED_PRIMARY: {
    classes: "border-harbor-teal/35 bg-harbor-teal/10 text-harbor-teal",
    icon: "check",
  },
  VERIFIED_CROSS_SOURCE: {
    classes: "border-harbor-teal/30 bg-parchment text-ocean-ink",
    icon: "check",
  },
  COMMUNITY_TEST: {
    classes: "border-brass/45 bg-brass/10 text-ocean-ink",
    icon: "clock",
  },
  UNVERIFIED_COMMUNITY_EST: {
    classes: "border-coral/60 bg-coral/10 text-ocean-ink",
    icon: "warn",
  },
  CONFLICTED: {
    classes: "border-coral bg-coral/15 text-ocean-ink",
    icon: "warn",
  },
  NOT_APPLICABLE_OR_UNKNOWN: {
    classes: "border-slate/25 bg-parchment text-slate",
    icon: "help",
  },
};

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  const { lang } = useLanguage();
  const style = EVIDENCE_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.classes}`}
    >
      <StatusIcon kind={style.icon} />
      <span>{EVIDENCE_LABELS[status][lang]}</span>
    </span>
  );
}

export function ConfidenceBadge({ grade }: { grade: ConfidenceGrade }) {
  const { t } = useLanguage();
  const classes =
    grade === "A"
      ? "border-harbor-teal/40 bg-harbor-teal/15 text-ocean-ink"
      : grade === "B"
      ? "border-harbor-teal/25 bg-parchment text-ocean-ink"
      : grade === "C"
      ? "border-brass/45 bg-brass/10 text-ocean-ink"
      : "border-slate/30 bg-parchment text-slate";
  return (
    <span
      title={t(`Độ tin cậy dữ liệu mức ${grade}`, `Data confidence grade ${grade}`)}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-semibold metric-tabular ${classes}`}
    >
      <span>{grade}</span>
    </span>
  );
}

export function VersionChip({
  version,
  label,
}: {
  version: string;
  label?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-sea-glass/50 bg-abyss px-2.5 py-1 font-mono text-xs font-medium text-foam metric-tabular">
      <span className="h-2 w-2 rounded-full bg-sea-glass" aria-hidden="true" />
      <span>v{version}</span>
      {label ? <span className="text-sea-glass">· {label}</span> : null}
    </span>
  );
}

export function ReadinessBadge({ readiness }: { readiness: PlayerReadiness }) {
  const { lang } = useLanguage();
  const styleMap: Record<PlayerReadiness, { classes: string; icon: string }> = {
    NOT_CHECKED: { classes: "border-slate/25 bg-parchment text-slate", icon: "help" },
    READY: { classes: "border-harbor-teal/40 bg-harbor-teal/10 text-harbor-teal", icon: "check" },
    LEVEL_LOCKED: { classes: "border-coral/60 bg-coral/10 text-ocean-ink", icon: "lock" },
    QUEST_LOCKED: { classes: "border-brass/45 bg-brass/10 text-ocean-ink", icon: "lock" },
    CURRENCY_SHORT: { classes: "border-coral/60 bg-coral/10 text-ocean-ink", icon: "warn" },
    BESTIARY_LOCKED: { classes: "border-brass/45 bg-brass/10 text-ocean-ink", icon: "lock" },
  };
  const meta = styleMap[readiness];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}
    >
      <StatusIcon kind={meta.icon} />
      <span>{READINESS_LABELS[readiness][lang]}</span>
    </span>
  );
}
