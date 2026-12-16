"use client";

import React from "react";
import type { AvailabilityState } from "@/types";
import { evaluateFreshness } from "@/lib/freshness";
import { SNAPSHOT_FREEZE_ISO } from "@/lib/constants";
import { useLanguage } from "@/hooks/useLanguage";

export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading view" className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-20 animate-pulse rounded-xl border border-slate/15 bg-foam p-4"
        />
      ))}
    </div>
  );
}

export function UnknownDataNotice({
  missingFields,
  checkedAt,
  contextNote,
}: {
  missingFields: string[];
  checkedAt: string;
  contextNote?: string;
}) {
  const { t } = useLanguage();
  if (missingFields.length === 0) return null;
  return (
    <div
      role="note"
      className="rounded-2xl border border-slate/30 bg-parchment p-4 text-ocean-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">
          {t(
            "Chưa có dữ liệu đủ tin cậy từ Wiki cho các chỉ số sau",
            "Missing verified telemetry on Official Wiki"
          )}
        </span>
        <span className="metric-tabular font-mono text-xs text-slate">
          {checkedAt.slice(0, 10)}
        </span>
      </div>
      <p className="mt-1.5 text-sm text-slate">
        {t(
          "Các ô chưa được Wiki công bố chính thức sẽ giữ nguyên trạng thái trống (không bịa số).",
          "Unpublished fields are preserved rather than guessed."
        )}
        {contextNote ? ` ${contextNote}` : ""}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {missingFields.map((field) => (
          <span
            key={field}
            className="rounded-full border border-slate/25 bg-foam px-2.5 py-0.5 text-xs text-slate"
          >
            {field}
          </span>
        ))}
      </div>
    </div>
  );
}

export function OutdatedBanner({
  availabilityState,
  checkedAt = SNAPSHOT_FREEZE_ISO,
  referenceNowIso,
}: {
  availabilityState: AvailabilityState;
  checkedAt?: string;
  referenceNowIso?: string;
}) {
  const { t } = useLanguage();
  const effectiveNow = referenceNowIso ?? new Date().toISOString();
  const status = evaluateFreshness(availabilityState, checkedAt, effectiveNow);

  if (!status.outdated) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brass/50 bg-brass/10 px-4 py-3 text-sm text-ocean-ink"
    >
      <div>
        <span className="font-semibold">
          {t("Lưu ý thời điểm kiểm tra:", "Snapshot notice:")}
        </span>{" "}
        <span className="text-slate">
          {t(
            "Dữ liệu sự kiện có thể thay đổi sau ngày đóng băng snapshot.",
            status.reason ?? "Event data may change after snapshot freeze."
          )}
        </span>
      </div>
      <span className="metric-tabular font-mono text-xs text-slate">
        {checkedAt.slice(0, 10)}
      </span>
    </div>
  );
}

export function ErrorFallbackBox({
  message,
  cachedTimestamp = SNAPSHOT_FREEZE_ISO,
  onRetry,
}: {
  message: string;
  cachedTimestamp?: string;
  onRetry?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="alert"
      className="rounded-2xl border-2 border-coral bg-foam p-5 text-ocean-ink"
    >
      <p className="text-xs font-bold uppercase tracking-wider text-coral">
        {t("Sự cố hiển thị · Dữ liệu dự phòng", "Fallback Mode")}
      </p>
      <p className="mt-1 text-sm">{message}</p>
      <p className="mt-1 font-mono text-xs text-slate metric-tabular">
        Snapshot: {cachedTimestamp}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex min-h-[42px] items-center rounded-xl bg-harbor-teal px-4 py-2 text-sm font-semibold text-foam hover:bg-ocean-ink"
        >
          {t("Thử lại", "Retry")}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  query,
  onReset,
  onQuickQuery,
}: {
  query?: string;
  onReset: () => void;
  onQuickQuery?: (q: string) => void;
}) {
  const { t } = useLanguage();
  const suggestions = [
    "Santa",
    "Control -0.37",
    "Masterline",
    "North Pole",
    "Miraculous",
  ];

  return (
    <div className="rounded-2xl border border-slate/20 bg-foam p-8 text-center">
      <h3 className="font-display text-xl font-bold text-ocean-ink">
        {query
          ? t(`Không tìm thấy cần nào khớp "${query}"`, `No rods matched "${query}"`)
          : t("Không có cần nào khớp bộ lọc", "No rods matched active filters")}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate">
        {t(
          "Thử xóa bớt bộ lọc hoặc tìm theo tên NPC, vùng, mutation, hay chỉ số.",
          "Clear active filters or search by NPC, region, mutation, or exact stat token."
        )}
      </p>
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[42px] items-center rounded-xl bg-harbor-teal px-5 py-2 text-sm font-semibold text-foam transition-colors duration-hover ease-harbor hover:bg-ocean-ink"
        >
          {t("Đặt lại bộ lọc", "Reset Filters")}
        </button>
      </div>
      {onQuickQuery && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-slate">{t("Thử nhanh:", "Try:")}</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onQuickQuery(s)}
              className="inline-flex min-h-[38px] items-center rounded-lg border border-slate/25 bg-parchment px-3 py-1 text-xs font-medium text-ocean-ink hover:border-harbor-teal"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
