"use client";

import React, { useState } from "react";
import Link from "next/link";
import type {
  AuditReport,
  CitationRecord,
  ConflictRecord,
  RejectedSourceRecord,
} from "@/types";
import { SNAPSHOT_FREEZE_DISPLAY } from "@/lib/constants";
import { useLanguage } from "@/hooks/useLanguage";
import { ConflictDiffBox } from "./ConflictDiffBox";
import { CitationRow } from "./CitationRow";

export function ResearchClient({
  audit,
  conflicts,
  citations,
  rejectedSources,
}: {
  audit: AuditReport;
  conflicts: ConflictRecord[];
  citations: CitationRecord[];
  rejectedSources: RejectedSourceRecord[];
}) {
  const { t } = useLanguage();
  const [tierFilter, setTierFilter] = useState("ALL");

  const filteredCitations = citations.filter(
    (c) => tierFilter === "ALL" || c.tier === tierFilter
  );

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate/20 bg-foam p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-harbor-teal">
            {t("Nguồn gốc dữ liệu & Kiểm định", "Data Provenance & Automated QA")}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ocean-ink sm:text-3xl">
            {t("Nguồn Trích Dẫn & Báo Cáo Kiểm Định", "Research Sources & QA Report")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate">
            {t(
              `Dữ liệu chuẩn hóa theo Official Fisch Wiki (đóng băng ${SNAPSHOT_FREEZE_DISPLAY}). Mọi xung đột giữa các trang web hướng dẫn đều được ghi nhận minh bạch.`,
              `Audited against Official Fisch Wiki (snapshot ${SNAPSHOT_FREEZE_DISPLAY}). Any cross-source conflict is surfaced transparently.`
            )}
          </p>
        </div>
        <Link
          href="/updates"
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-harbor-teal px-4 py-2 text-xs font-semibold text-foam hover:bg-ocean-ink"
        >
          {t("Xem Nhật ký Update →", "View Update Log →")}
        </Link>
      </header>

      {/* Automated 11-Rule QA Scorecard */}
      <section
        id="qa-scorecard"
        className="rounded-2xl border border-slate/20 bg-foam p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ocean-ink">
              {t("Kiểm định tự động 11 quy tắc QA", "11-Rule Automated QA Scorecard")}
            </h2>
            <p className="metric-tabular text-xs text-slate">
              {t(
                `Lỗi nghiêm trọng: ${audit.critical_failures} · Cần đang mở đã xác minh 5 chỉ số: ${audit.fully_verified_active_count}/${audit.active_reconciled_count}`,
                `Critical Failures: ${audit.critical_failures} · 5-Stat Verified Active Rods: ${audit.fully_verified_active_count}/${audit.active_reconciled_count}`
              )}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              audit.publish_100plus_badge
                ? "bg-harbor-teal text-foam"
                : "bg-brass/20 text-ocean-ink"
            }`}
          >
            {audit.publish_100plus_badge
              ? t(`✓ Đạt chuẩn (${audit.fully_verified_active_count} cần verified)`, `✓ Verified (${audit.fully_verified_active_count} rods)`)
              : `${audit.fully_verified_active_count}/101`}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {audit.rules.map((r, i) => (
            <div
              key={r.rule}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate/15 bg-parchment p-3.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-mono font-bold text-ocean-ink">
                  {i + 1}. {r.rule}
                </p>
                <p className="metric-tabular mt-0.5 text-slate">
                  {t("Kiểm tra:", "Checked:")} {r.checked_count} · {t("Vi phạm:", "Violations:")} {r.violation_count}
                </p>
                {r.details.length > 0 && (
                  <p className="mt-1 break-words font-mono text-[11px] text-slate">
                    {r.details.join(" | ")}
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                  r.passed ? "bg-harbor-teal/15 text-harbor-teal" : "bg-coral/15 text-coral"
                }`}
              >
                {r.passed ? "PASS" : "FAIL"}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Conflicts */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t(`Các điểm lệch giữa nguồn Wiki & Hướng dẫn (${conflicts.length})`, `Documented Source Conflicts (${conflicts.length})`)}
          </h2>
          <p className="text-xs text-slate">
            {t(
              "Khi Wiki chính thức và các trang hướng dẫn ghi khác nhau, hệ thống ưu tiên Official Wiki và giữ đối chiếu bên dưới.",
              "Official Fisch Wiki takes precedence while differences remain documented below."
            )}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {conflicts.map((cf) => (
            <ConflictDiffBox key={cf.conflict_id} conflict={cf} />
          ))}
        </div>
      </section>

      {/* Citations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ocean-ink">
            {t(`Danh sách nguồn tham chiếu (${filteredCitations.length}/${citations.length})`, `Citation Ledger (${filteredCitations.length}/${citations.length})`)}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ALL", label: t("Tất cả", "All") },
              { id: "TIER_1_OFFICIAL_WIKI", label: "Official Wiki" },
              { id: "TIER_3_AGGREGATOR", label: t("Trang hướng dẫn", "Guides") },
              { id: "TIER_4_COMMUNITY", label: t("Cộng đồng", "Community") },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTierFilter(tb.id)}
                className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold ${
                  tierFilter === tb.id
                    ? "bg-harbor-teal text-foam"
                    : "border border-slate/25 bg-foam text-ocean-ink"
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredCitations.map((cit) => (
            <CitationRow key={cit.evidence_id} citation={cit} />
          ))}
        </div>
      </section>

      {/* Rejected Sources */}
      <section className="rounded-2xl border border-coral/60 bg-foam p-5">
        <h2 className="font-display text-lg font-bold text-ocean-ink">
          {t(`Nguồn bị loại bỏ (${rejectedSources.length})`, `Rejected Sources (${rejectedSources.length})`)}
        </h2>
        <p className="mt-1 text-xs text-slate">
          {t(
            "Các trang web đưa thông tin sai lệch hoặc domain đã chết sẽ không được dùng để tính số liệu.",
            "Stale or inaccurate aggregators excluded from counts and calculations."
          )}
        </p>
        <div className="mt-4 space-y-3">
          {rejectedSources.map((rej) => (
            <article key={rej.source_id} className="rounded-xl border border-coral/35 bg-parchment p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-ocean-ink">✕ {rej.name}</span>
                <span className="rounded-full bg-coral/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-ocean-ink">
                  {rej.reason_code}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-slate">{rej.url}</p>
              <p className="mt-1.5 text-xs text-ocean-ink">{rej.reason_detail}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
