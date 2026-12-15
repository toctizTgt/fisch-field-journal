import type {
  AvailabilityState,
  ReleaseKind,
  RodCohort,
  RodRecord,
  SourcedMetric,
} from "@/types";

export type RodSortKey =
  | "progression_asc"
  | "name_asc"
  | "omi_desc"
  | "boss_desc"
  | "luck_desc"
  | "control_desc"
  | "wish_desc";

export type MetaRoleFilter =
  | "BOSS"
  | "MONEY"
  | "EVENT"
  | "AFK"
  | "XP"
  | "AESTHETICS"
  | "WISH";

export interface RodSearchFilters {
  availabilityStates?: AvailabilityState[];
  cohorts?: RodCohort[];
  releaseKinds?: ReleaseKind[];
  maxLevelGate?: number;
  minLevelGate?: number;
  location?: string;
  npc?: string;
  acquisitionMethod?: string;
  minPrice?: number;
  maxPrice?: number;
  minLuck?: number;
  maxLuck?: number;
  minControl?: number;
  maxControl?: number;
  minResilience?: number;
  maxResilience?: number;
  minLureSpeed?: number;
  maxLureSpeed?: number;
  minMaxWeight?: number;
  metaRole?: MetaRoleFilter;
  includeOwnedOnly?: boolean;
}

export interface SearchPagination {
  page?: number;
  pageSize?: number;
}

export interface RodSearchResult {
  items: RodRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IndexedRodRecord {
  rod: RodRecord;
  blob: string;
  normalizedName: string;
  locations: string[];
  npcs: string[];
  methods: string[];
  minLevelGate: number | null;
  numericCost: number | null;
  lureNumeric: number | null;
  luckNumeric: number | null;
  controlNumeric: number | null;
  resilienceNumeric: number | null;
  maxWeightNumeric: number | null;
  progressionRank: number;
}

/**
 * Normalizes text for resilient matching across hyphens, apostrophes, accents, and casing.
 * Ensures "Candy Cane Clobber" matches "Candy Cane-Clobber" and "Santas Wishkeeper" matches "Santa's Wishkeeper".
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’\-_:./()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function numericMetricValue(
  metric: SourcedMetric<number | "inf"> | SourcedMetric<number> | undefined
): number | null {
  if (!metric) return null;
  if (metric.value === "inf") return Number.POSITIVE_INFINITY;
  if (typeof metric.value === "number" && Number.isFinite(metric.value)) {
    return metric.value;
  }
  return null;
}

function formatStatTokens(rod: RodRecord): string[] {
  const s = rod.stats_snapshot;
  const tokens: string[] = [];
  if (typeof s.control.value === "number") {
    tokens.push(`control ${s.control.value}`);
  }
  if (s.lure_speed.value === "inf" || typeof s.lure_speed.value === "number") {
    tokens.push(`lure ${s.lure_speed.value}${s.lure_speed.value === "inf" ? "" : "%"}`);
  }
  if (typeof s.luck.value === "number") {
    tokens.push(`luck ${s.luck.value}%`);
  }
  if (typeof s.resilience.value === "number") {
    tokens.push(`resilience ${s.resilience.value}%`);
  }
  if (s.max_weight.value === "inf" || typeof s.max_weight.value === "number") {
    tokens.push(`max weight ${s.max_weight.value}`);
  }
  return tokens;
}

/**
 * Builds a pre-normalized multi-field search string covering name, aliases, NPC,
 * location, mutations, mechanics/enchants, and explicit stat tokens like "Control -0.37".
 */
export function buildSearchBlob(rod: RodRecord): string {
  const parts: string[] = [
    rod.canonical_name,
    rod.rod_id,
    ...rod.aliases,
    rod.availability_state,
    rod.cohort,
    rod.release_kind,
    ...rod.acquisitions.flatMap((a) => [
      a.method,
      a.location,
      a.npc,
      a.quest_gate ?? "",
      a.bestiary_gate ?? "",
      a.notes ?? "",
    ]),
    ...rod.mutations.map((m) => m.mutation_name),
    ...rod.mechanic_claims.map((c) => `${c.category} ${c.summary}`),
    ...formatStatTokens(rod),
    rod.delta_summary ?? "",
    rod.notes ?? "",
  ];
  return parts
    .map((p) => normalizeSearchText(p))
    .filter(Boolean)
    .join(" ");
}

function computeProgressionRank(rod: RodRecord): number {
  const stateWeight: Record<AvailabilityState, number> = {
    AVAILABLE_NOW: 1,
    EVENT_ACTIVE: 2,
    ROTATION_ACTIVE: 3,
    CONDITIONAL: 4,
    SCHEDULED: 5,
    CONFLICTED: 6,
    UNKNOWN: 7,
    OWNED_ONLY: 8,
    UNOBTAINABLE: 9,
  };
  const base = stateWeight[rod.availability_state] * 10000;
  const lvl = rod.acquisitions[0]?.level_gate;
  const lvlNum = typeof lvl === "number" ? lvl : 5000;
  return base + lvlNum;
}

export function createSearchIndex(rods: RodRecord[]): IndexedRodRecord[] {
  return rods.map((rod) => {
    const firstAcq = rod.acquisitions[0];
    const minLevelGate =
      firstAcq && typeof firstAcq.level_gate === "number"
        ? firstAcq.level_gate
        : null;
    const numericCost =
      firstAcq && typeof firstAcq.cost === "number" ? firstAcq.cost : null;

    return {
      rod,
      blob: rod.search_blob
        ? normalizeSearchText(rod.search_blob)
        : buildSearchBlob(rod),
      normalizedName: normalizeSearchText(rod.canonical_name),
      locations: rod.acquisitions.map((a) => normalizeSearchText(a.location)),
      npcs: rod.acquisitions.map((a) => normalizeSearchText(a.npc)),
      methods: rod.acquisitions.map((a) => normalizeSearchText(a.method)),
      minLevelGate,
      numericCost,
      lureNumeric: numericMetricValue(rod.stats_snapshot.lure_speed),
      luckNumeric: numericMetricValue(rod.stats_snapshot.luck),
      controlNumeric: numericMetricValue(rod.stats_snapshot.control),
      resilienceNumeric: numericMetricValue(rod.stats_snapshot.resilience),
      maxWeightNumeric: numericMetricValue(rod.stats_snapshot.max_weight),
      progressionRank: computeProgressionRank(rod),
    };
  });
}

function matchesMetaRole(rod: RodRecord, role: MetaRoleFilter): boolean {
  const pc = rod.scores_by_mode.MANUAL_PC;
  switch (role) {
    case "BOSS":
      return (rod.scores_by_mode.BOSS?.boss_hunt ?? pc?.boss_hunt ?? 0) > 0;
    case "MONEY":
      return (pc?.money_farm ?? 0) > 0;
    case "EVENT":
      return (pc?.event_farm ?? 0) > 0;
    case "AFK":
      return (
        (rod.scores_by_mode.AFK_PC?.afk_macro ?? pc?.afk_macro ?? 0) > 0
      );
    case "XP":
      return (pc?.xp_progression ?? 0) > 0;
    case "AESTHETICS":
      return (pc?.aesthetics ?? 0) > 0;
    case "WISH":
      return (
        typeof rod.wish_value_score?.value === "number" &&
        rod.wish_value_score.value > 0
      );
  }
}

export function searchAndFilterIndexedRods(
  index: IndexedRodRecord[],
  query = "",
  filters: RodSearchFilters = {},
  sort: RodSortKey = "progression_asc",
  pagination: SearchPagination = {}
): RodSearchResult {
  const normQuery = normalizeSearchText(query);
  const queryTerms = normQuery ? normQuery.split(" ") : [];

  const normLoc = filters.location
    ? normalizeSearchText(filters.location)
    : null;
  const normNpc = filters.npc ? normalizeSearchText(filters.npc) : null;
  const normMethod = filters.acquisitionMethod
    ? normalizeSearchText(filters.acquisitionMethod)
    : null;

  const availSet = filters.availabilityStates
    ? new Set(filters.availabilityStates)
    : null;
  const cohortSet = filters.cohorts ? new Set(filters.cohorts) : null;
  const releaseSet = filters.releaseKinds
    ? new Set(filters.releaseKinds)
    : null;

  const allowOwnedOnly =
    filters.includeOwnedOnly === true ||
    (availSet !== null && availSet.has("OWNED_ONLY"));

  const matched: IndexedRodRecord[] = [];

  for (let i = 0; i < index.length; i++) {
    const entry = index[i];
    const rod = entry.rod;

    // Exclude Admin/Tester/Merch (OWNED_ONLY) from default view unless explicitly requested
    if (!allowOwnedOnly && rod.availability_state === "OWNED_ONLY") {
      continue;
    }

    if (availSet && !availSet.has(rod.availability_state)) continue;
    if (cohortSet && !cohortSet.has(rod.cohort)) continue;
    if (releaseSet && !releaseSet.has(rod.release_kind)) continue;

    if (filters.maxLevelGate !== undefined) {
      if (entry.minLevelGate === null || entry.minLevelGate > filters.maxLevelGate) {
        continue;
      }
    }
    if (filters.minLevelGate !== undefined) {
      if (entry.minLevelGate === null || entry.minLevelGate < filters.minLevelGate) {
        continue;
      }
    }
    if (normLoc && !entry.locations.some((l) => l.includes(normLoc))) {
      continue;
    }
    if (normNpc && !entry.npcs.some((n) => n.includes(normNpc))) {
      continue;
    }
    if (normMethod && !entry.methods.some((m) => m.includes(normMethod))) {
      continue;
    }
    if (filters.minPrice !== undefined) {
      if (entry.numericCost === null || entry.numericCost < filters.minPrice) {
        continue;
      }
    }
    if (filters.maxPrice !== undefined) {
      if (entry.numericCost === null || entry.numericCost > filters.maxPrice) {
        continue;
      }
    }
    if (filters.minLuck !== undefined) {
      if (entry.luckNumeric === null || entry.luckNumeric < filters.minLuck) {
        continue;
      }
    }
    if (filters.maxLuck !== undefined) {
      if (entry.luckNumeric === null || entry.luckNumeric > filters.maxLuck) {
        continue;
      }
    }
    if (filters.minControl !== undefined) {
      if (entry.controlNumeric === null || entry.controlNumeric < filters.minControl) {
        continue;
      }
    }
    if (filters.maxControl !== undefined) {
      if (entry.controlNumeric === null || entry.controlNumeric > filters.maxControl) {
        continue;
      }
    }
    if (filters.minResilience !== undefined) {
      if (
        entry.resilienceNumeric === null ||
        entry.resilienceNumeric < filters.minResilience
      ) {
        continue;
      }
    }
    if (filters.maxResilience !== undefined) {
      if (
        entry.resilienceNumeric === null ||
        entry.resilienceNumeric > filters.maxResilience
      ) {
        continue;
      }
    }
    if (filters.minLureSpeed !== undefined) {
      if (entry.lureNumeric === null || entry.lureNumeric < filters.minLureSpeed) {
        continue;
      }
    }
    if (filters.maxLureSpeed !== undefined) {
      if (entry.lureNumeric === null || entry.lureNumeric > filters.maxLureSpeed) {
        continue;
      }
    }
    if (filters.minMaxWeight !== undefined) {
      if (
        entry.maxWeightNumeric === null ||
        entry.maxWeightNumeric < filters.minMaxWeight
      ) {
        continue;
      }
    }
    if (filters.metaRole && !matchesMetaRole(rod, filters.metaRole)) {
      continue;
    }

    if (queryTerms.length > 0) {
      // Support exact negative stat tokens like "control -0.37" -> normalized "control 0.37"
      // AND raw negative match inside raw stat tokens if query contains '-'
      let ok = true;
      for (let t = 0; t < queryTerms.length; t++) {
        if (!entry.blob.includes(queryTerms[t])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      // Extra precision when user explicitly types a negative number token like "-0.37" or "-500%"
      const negMatches = query.match(/-\d+(?:\.\d+)?/g);
      if (negMatches) {
        const rawStats = [
          rod.stats_snapshot.control.value,
          rod.stats_snapshot.resilience.value,
          rod.stats_snapshot.lure_speed.value,
        ]
          .map(String)
          .join(" ");
        for (const nm of negMatches) {
          if (!rawStats.includes(nm) && !rod.canonical_name.toLowerCase().includes(nm)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
      }
    }

    matched.push(entry);
  }

  matched.sort((a, b) => {
    switch (sort) {
      case "name_asc":
        return a.normalizedName.localeCompare(b.normalizedName);
      case "omi_desc": {
        const sa = a.rod.scores_by_mode.MANUAL_PC?.omi ?? -1;
        const sb = b.rod.scores_by_mode.MANUAL_PC?.omi ?? -1;
        if (sb !== sa) return sb - sa;
        return a.normalizedName.localeCompare(b.normalizedName);
      }
      case "boss_desc": {
        const sa =
          a.rod.scores_by_mode.BOSS?.boss_hunt ??
          a.rod.scores_by_mode.MANUAL_PC?.boss_hunt ??
          -1;
        const sb =
          b.rod.scores_by_mode.BOSS?.boss_hunt ??
          b.rod.scores_by_mode.MANUAL_PC?.boss_hunt ??
          -1;
        if (sb !== sa) return sb - sa;
        return a.normalizedName.localeCompare(b.normalizedName);
      }
      case "luck_desc": {
        const la = a.luckNumeric ?? -Infinity;
        const lb = b.luckNumeric ?? -Infinity;
        if (lb !== la) return lb - la;
        return a.normalizedName.localeCompare(b.normalizedName);
      }
      case "control_desc": {
        const ca = a.controlNumeric ?? -Infinity;
        const cb = b.controlNumeric ?? -Infinity;
        if (cb !== ca) return cb - ca;
        return a.normalizedName.localeCompare(b.normalizedName);
      }
      case "wish_desc": {
        const wa =
          typeof a.rod.wish_value_score?.value === "number"
            ? a.rod.wish_value_score.value
            : -1;
        const wb =
          typeof b.rod.wish_value_score?.value === "number"
            ? b.rod.wish_value_score.value
            : -1;
        if (wb !== wa) return wb - wa;
        return a.normalizedName.localeCompare(b.normalizedName);
      }
      case "progression_asc":
      default: {
        if (a.progressionRank !== b.progressionRank) {
          return a.progressionRank - b.progressionRank;
        }
        return a.normalizedName.localeCompare(b.normalizedName);
      }
    }
  });

  const pageSize = Math.max(1, pagination.pageSize ?? 25);
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, pagination.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;
  const items = matched.slice(start, start + pageSize).map((e) => e.rod);

  return { items, total, page, pageSize, totalPages };
}

export function searchAndFilterRods(
  rods: RodRecord[],
  query = "",
  filters: RodSearchFilters = {},
  sort: RodSortKey = "progression_asc",
  pagination: SearchPagination = {}
): RodSearchResult {
  const index = createSearchIndex(rods);
  return searchAndFilterIndexedRods(index, query, filters, sort, pagination);
}
