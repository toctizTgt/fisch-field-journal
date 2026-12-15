import fs from "node:fs";
import path from "node:path";
import type {
  AuditReport,
  BaselineAnchorSnapshot,
  CitationRecord,
  ConflictRecord,
  EnchantsSnapshot,
  MutationsSnapshot,
  RankingsSnapshot,
  RejectedSourceRecord,
  RodRecord,
  WishEligibilitySnapshot,
} from "@/types";
import {
  BaselineAnchorSnapshotSchema,
  ConflictsSnapshotSchema,
  EnchantsSnapshotSchema,
  EvidenceLedgerSchema,
  MutationsSnapshotSchema,
  RankingsSnapshotSchema,
  RejectedSourcesSchema,
  RodsSnapshotSchema,
  WishEligibilitySnapshotSchema,
} from "@/schemas";
import { SNAPSHOT_FREEZE_ISO, SNAPSHOT_VERSION } from "./constants";

export { SNAPSHOT_FREEZE_ISO, SNAPSHOT_VERSION };

export interface SnapshotBundle {
  baseline45: BaselineAnchorSnapshot;
  rods: RodRecord[];
  mutations: MutationsSnapshot;
  enchants: EnchantsSnapshot;
  wishEligibility: WishEligibilitySnapshot;
  conflicts: ConflictRecord[];
  evidenceLedger: CitationRecord[];
  rejectedSources: RejectedSourceRecord[];
  rankings: RankingsSnapshot;
}

function resolveDataRoot(): string {
  return process.cwd();
}

function readJsonFile<T>(relativePath: string): T {
  const fullPath = path.join(resolveDataRoot(), relativePath);
  const raw = fs.readFileSync(fullPath, "utf8");
  return JSON.parse(raw) as T;
}

let cachedBundle: SnapshotBundle | null = null;

export function loadBaseline45(): BaselineAnchorSnapshot {
  const data = readJsonFile<unknown>("data/baseline/45_anchor_rods.json");
  return BaselineAnchorSnapshotSchema.parse(data);
}

export function loadRodsSnapshot(version = SNAPSHOT_VERSION): RodRecord[] {
  const data = readJsonFile<unknown>(`data/snapshots/v${version}/rods.json`);
  return RodsSnapshotSchema.parse(data);
}

export function loadMutationsSnapshot(
  version = SNAPSHOT_VERSION
): MutationsSnapshot {
  const data = readJsonFile<unknown>(`data/snapshots/v${version}/mutations.json`);
  return MutationsSnapshotSchema.parse(data);
}

export function loadEnchantsSnapshot(
  version = SNAPSHOT_VERSION
): EnchantsSnapshot {
  const data = readJsonFile<unknown>(`data/snapshots/v${version}/enchants.json`);
  return EnchantsSnapshotSchema.parse(data);
}

export function loadWishEligibilitySnapshot(
  version = SNAPSHOT_VERSION
): WishEligibilitySnapshot {
  const data = readJsonFile<unknown>(
    `data/snapshots/v${version}/wish_eligibility.json`
  );
  return WishEligibilitySnapshotSchema.parse(data);
}

export function loadConflictsSnapshot(
  version = SNAPSHOT_VERSION
): ConflictRecord[] {
  const data = readJsonFile<unknown>(`data/snapshots/v${version}/conflicts.json`);
  return ConflictsSnapshotSchema.parse(data);
}

export function loadEvidenceLedger(
  version = SNAPSHOT_VERSION
): CitationRecord[] {
  const data = readJsonFile<unknown>(
    `data/snapshots/v${version}/evidence_ledger.json`
  );
  return EvidenceLedgerSchema.parse(data);
}

export function loadRejectedSources(
  version = SNAPSHOT_VERSION
): RejectedSourceRecord[] {
  const data = readJsonFile<unknown>(
    `data/snapshots/v${version}/rejected_sources.json`
  );
  return RejectedSourcesSchema.parse(data);
}

export function loadRankingsSnapshot(
  version = SNAPSHOT_VERSION
): RankingsSnapshot {
  const data = readJsonFile<unknown>(`data/snapshots/v${version}/rankings.json`);
  return RankingsSnapshotSchema.parse(data);
}

export function loadAuditReport(version = SNAPSHOT_VERSION): AuditReport {
  return readJsonFile<AuditReport>(`docs/AUDIT_REPORT_v${version}.json`);
}

export function loadSnapshotBundle(forceReload = false): SnapshotBundle {
  if (cachedBundle && !forceReload) {
    return cachedBundle;
  }
  const bundle: SnapshotBundle = {
    baseline45: loadBaseline45(),
    rods: loadRodsSnapshot(),
    mutations: loadMutationsSnapshot(),
    enchants: loadEnchantsSnapshot(),
    wishEligibility: loadWishEligibilitySnapshot(),
    conflicts: loadConflictsSnapshot(),
    evidenceLedger: loadEvidenceLedger(),
    rejectedSources: loadRejectedSources(),
    rankings: loadRankingsSnapshot(),
  };
  cachedBundle = bundle;
  return bundle;
}
