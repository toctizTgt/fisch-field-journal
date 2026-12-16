export type AvailabilityState =
  | "AVAILABLE_NOW"
  | "EVENT_ACTIVE"
  | "ROTATION_ACTIVE"
  | "SCHEDULED"
  | "CONDITIONAL"
  | "OWNED_ONLY"
  | "UNOBTAINABLE"
  | "UNKNOWN"
  | "CONFLICTED";

export type MissingSentinel =
  | "UNKNOWN"
  | "NOT_APPLICABLE"
  | "NOT_PUBLISHED"
  | "CONFLICTED";

export type ReleaseKind =
  | "PERMANENT"
  | "LIMITED_EVENT"
  | "LIMITED_QUEST"
  | "ROTATION"
  | "CODE"
  | "MERCH"
  | "SPECIAL";

export type PlayerReadiness =
  | "NOT_CHECKED"
  | "READY"
  | "LEVEL_LOCKED"
  | "QUEST_LOCKED"
  | "CURRENCY_SHORT"
  | "BESTIARY_LOCKED";

export type WishEligibility =
  | "CONFIRMED_ELIGIBLE"
  | "CONFIRMED_BLACKLISTED"
  | "PROBABLE_ELIGIBLE"
  | "UNKNOWN_NOT_TESTED";

export type EvidenceStatus =
  | "VERIFIED_PRIMARY"
  | "VERIFIED_CROSS_SOURCE"
  | "COMMUNITY_TEST"
  | "UNVERIFIED_COMMUNITY_EST"
  | "CONFLICTED"
  | "NOT_APPLICABLE_OR_UNKNOWN";

export type ConfidenceGrade = "A" | "B" | "C" | "D";

export type ScoreMode =
  | "MANUAL_PC"
  | "MANUAL_MOBILE"
  | "AFK_PC"
  | "AFK_MOBILE"
  | "BOSS";

export type RodCohort =
  | "ACTIVE_PERMANENT"
  | "LIVE_EVENT"
  | "ROTATION_CODE"
  | "HISTORICAL_ARCHIVE"
  | "NEEDS_REVIEW";

export interface ConflictAlternative<T = number | string> {
  value: T;
  version: string;
  checked_at: string;
  evidence_id: string;
}

export interface SourcedMetric<T = number | string> {
  value: T | MissingSentinel;
  unit: string;
  baseline_input_value?: T | MissingSentinel;
  version: string;
  checked_at: string;
  evidence_status: EvidenceStatus;
  confidence_grade: ConfidenceGrade;
  evidence_ids: string[];
  conflict_alternatives?: Array<ConflictAlternative<T>>;
}

export interface AcquisitionWindow {
  start_at?: string;
  end_at?: string;
  notes?: string;
}

export interface AcquisitionPath {
  method: string;
  location: string;
  npc: string;
  gps?: string;
  cost: number | string | MissingSentinel;
  currency: string;
  level_gate: number | MissingSentinel;
  quest_gate?: string;
  bestiary_gate?: string;
  window?: AcquisitionWindow;
  notes?: string;
  checked_at: string;
  evidence_ids: string[];
}

export interface StatCaps {
  control_cap?: number;
  control_locked?: number;
  weight_multiplier_cap?: number;
  external_slash_multiplier?: number;
  external_slash_stun_disabled?: boolean;
  notes?: string;
}

export interface StatSnapshot {
  lure_speed: SourcedMetric<number | "inf">;
  luck: SourcedMetric<number>;
  control: SourcedMetric<number>;
  resilience: SourcedMetric<number | "inf">;
  max_weight: SourcedMetric<number | "inf">;
  durability?: SourcedMetric<number>;
  line_distance?: SourcedMetric<number>;
  disturbance?: SourcedMetric<number>;
  caps?: StatCaps;
}

export type MechanicCategory =
  | "PS"
  | "FPS"
  | "TPS"
  | "START_PROGRESS"
  | "INSTANT_CATCH"
  | "SLASH"
  | "STUN"
  | "PB_BYPASS"
  | "WEIGHT_MOD"
  | "PASSIVE"
  | "MASTERY"
  | "ENCHANT_SYNERGY";

export interface MechanicClaim {
  id: string;
  category: MechanicCategory;
  summary: string;
  numeric_value?: number | string | MissingSentinel;
  pb_level?: "PB1" | "PB2" | "PB3" | "PB4";
  evidence_status: EvidenceStatus;
  confidence_grade: ConfidenceGrade;
  evidence_ids: string[];
  notes?: string;
}

export interface MutationLink {
  mutation_name: string;
  probability: number | MissingSentinel;
  multiplier: number | MissingSentinel;
  priority: number | MissingSentinel;
  mutually_exclusive: boolean;
  condition?: string;
  evidence_status: EvidenceStatus;
  evidence_ids: string[];
}

export interface ModeScoreSnapshot {
  omi?: number | null;
  boss_hunt?: number | null;
  money_farm?: number | null;
  event_farm?: number | null;
  afk_macro?: number | null;
  aesthetics?: number | null;
  xp_progression?: number | null;
  confidence_grade: ConfidenceGrade;
  notes?: string;
}

export interface RodRecord {
  rod_id: string;
  canonical_name: string;
  aliases: string[];
  baseline_group: "A" | "B" | "C" | "D" | null;
  cohort: RodCohort;
  release_kind: ReleaseKind;
  availability_state: AvailabilityState;
  wish_eligibility: WishEligibility;
  acquisitions: AcquisitionPath[];
  stats_snapshot: StatSnapshot;
  mechanic_claims: MechanicClaim[];
  mutations: MutationLink[];
  scores_by_mode: Record<ScoreMode, ModeScoreSnapshot | null>;
  wish_value_score: SourcedMetric<number> | null;
  delta_summary?: string;
  notes?: string;
  search_blob?: string;
}

export interface MutationRecord {
  mutation_id: string;
  name: string;
  exact_game_spelling: string;
  multiplier: number | MissingSentinel;
  priority: number | MissingSentinel;
  appraisable: boolean | MissingSentinel;
  mutually_exclusive: boolean;
  release_version: string;
  sources: Array<{
    source_name: string;
    probability: number | MissingSentinel;
    condition?: string;
  }>;
  evidence_status: EvidenceStatus;
  confidence_grade: ConfidenceGrade;
  evidence_ids: string[];
  notes?: string;
}

export interface AttributeRecord {
  attribute_id: string;
  name: string;
  multiplier: number;
  base_probability: number;
  stacks_multiplicatively: boolean;
  mutually_exclusive_with_mutations: boolean;
  evidence_status: EvidenceStatus;
  evidence_ids: string[];
}

export interface MutationsSnapshot {
  version: string;
  freeze_iso: string;
  rules: {
    mutually_exclusive_mutations: boolean;
    excess_probability_trim_rule: string;
    attribute_formula: string;
  };
  attributes: AttributeRecord[];
  mutations: MutationRecord[];
}

export interface EnchantRecord {
  enchant_id: string;
  name: string;
  slot_type:
    | "SOVEREIGN_TIER_1"
    | "SOVEREIGN_TIER_2"
    | "SOVEREIGN_TIER_3"
    | "AFFIX_TWISTED_PILLAR"
    | "AFFIX_QUEST_PILLAR"
    | "AFFIX_LIMITED_PILLAR"
    | "PRIMARY"
    | "EXALTED_PRIMARY"
    | "COSMIC_SECONDARY"
    | "LIMITED_PRIMARY"
    | "LIMITED_SECONDARY";
  relic_source: string;
  cost?: string;
  location?: string;
  effects: {
    lure_speed?: number | MissingSentinel;
    luck?: number | MissingSentinel;
    control?: number | MissingSentinel;
    resilience?: number | MissingSentinel;
    progress_speed?: number | MissingSentinel;
    forced_progress_speed?: number | MissingSentinel;
    true_progress_speed?: number | MissingSentinel;
    weight_pct?: number | MissingSentinel;
    xp_multiplier?: number | MissingSentinel;
    shiny_pct?: number | MissingSentinel;
    sparkling_pct?: number | MissingSentinel;
    agility_pct?: number | MissingSentinel;
    disturbance?: number | MissingSentinel;
    summary: string;
  };
  conflicts_or_warnings: string[];
  evidence_status: EvidenceStatus;
  confidence_grade: ConfidenceGrade;
  evidence_ids: string[];
}

export interface EnchantsSnapshot {
  version: string;
  freeze_iso: string;
  keeperbound_system: {
    unlock_version: string;
    keeper_level_required: number;
    sovereign_count: number;
    affix_pillars: string[];
    companion_synergy: string;
  };
  enchants: EnchantRecord[];
}

export interface ConflictRecord {
  conflict_id: string;
  entity: string;
  field: string;
  source_a: {
    label: string;
    value: string;
    date: string;
    url?: string;
  };
  source_b: {
    label: string;
    value: string;
    date: string;
    url?: string;
  };
  impact_analysis: string;
  resolution_rule: string;
  resolved_display_value: string;
  evidence_ids: string[];
}

export interface CitationRecord {
  evidence_id: string;
  tier: "TIER_1_OFFICIAL_WIKI" | "TIER_2_PRIMARY_PATCH" | "TIER_3_AGGREGATOR" | "TIER_4_COMMUNITY";
  title: string;
  publisher: string;
  url: string;
  updated_at: string;
  accessed_at: string;
  version_scope: string;
  supported_claims: string[];
}

export interface RejectedSourceRecord {
  source_id: string;
  name: string;
  url: string;
  reason_code: string;
  reason_detail: string;
  policy_reference?: string;
}

export interface SantaQuestStep {
  quest_number: number;
  title: string;
  objective: string;
  reward: string;
}

export interface ArchetypePlaybook {
  archetype_id: string;
  name: string;
  status_tag: "CONDITIONAL_PICK";
  core_picks: string[];
  wish_ticket_pick: string;
  backup_picks: string[];
  level_gate_notes: string;
  risk_notes: string;
}

export interface WishEligibilitySnapshot {
  version: string;
  freeze_iso: string;
  event_status: "NOT_YET_LIVE_RULES_UNCONFIRMED";
  precedent_2025: {
    window: string;
    free_wishes_per_account: number;
    level_lock_precedent_applied: boolean;
  };
  blacklist: Array<{
    rod_id: string;
    canonical_name: string;
    category: string;
    current_state: AvailabilityState;
    wish_eligibility: WishEligibility;
    evidence_grade: ConfidenceGrade;
    reason: string;
  }>;
  candidates: Array<{
    rod_id: string;
    canonical_name: string;
    current_state: AvailabilityState;
    wish_eligibility: WishEligibility;
    level_gate_2025: number | MissingSentinel;
    evidence_grade: ConfidenceGrade;
    reason: string;
  }>;
  santa_npc: {
    name: string;
    gps: string;
    total_quests: number;
    total_peppermints_gross: number;
    total_peppermints_net: number;
    quests: SantaQuestStep[];
    workshops: Array<{
      quest_number: number;
      name: string;
      location: string;
      reward: string;
    }>;
  };
  archetype_playbooks: ArchetypePlaybook[];
}

export interface RankingEntry {
  rank: number;
  rod_id: string;
  canonical_name: string;
  primary_score: number;
  secondary_score?: number | null;
  availability_state: AvailabilityState;
  confidence_grade: ConfidenceGrade;
  mechanism_pillar: string;
  mobile_stability?: string;
  notes?: string;
}

export interface SensitivityRow {
  rod_id: string;
  canonical_name: string;
  omi_65_35: number;
  omi_50_50: number;
  omi_80_20: number;
  sensitivity_min: number;
  sensitivity_max: number;
  wish_value_score: number;
  availability_label: string;
}

export interface RankingsSnapshot {
  version: string;
  freeze_iso: string;
  omi_formula: {
    boss_hunt_weight: number;
    money_event_weight: number;
    afk_macro_weight: number;
    aesthetics_weight: number;
    default_money_farm_share: number;
    default_event_farm_share: number;
  };
  top_10_tables: {
    boss_hunt: RankingEntry[];
    max_net_currency: RankingEntry[];
    peppermints_event: RankingEntry[];
    afk_macro: RankingEntry[];
    xp_progression: RankingEntry[];
    anti_slop_aesthetics: RankingEntry[];
  };
  omi_sensitivity_19: SensitivityRow[];
}

export interface BaselineAnchorSnapshot {
  version: string;
  freeze_iso: string;
  total_baseline_rods: number;
  group_counts: {
    A: number;
    B: number;
    C: number;
    D: number;
  };
  rods: RodRecord[];
}

export interface AuditRuleResult {
  rule: string;
  passed: boolean;
  severity: "critical" | "warning";
  checked_count: number;
  violation_count: number;
  details: string[];
}

export interface AuditReport {
  snapshot_version: string;
  freeze_iso: string;
  audited_at: string;
  total_rods: number;
  active_reconciled_count: number;
  fully_verified_active_count: number;
  publish_100plus_badge: boolean;
  counts_by_availability_state: Record<AvailabilityState, number>;
  baseline_45_counts: {
    total: number;
    A: number;
    B: number;
    C: number;
    D: number;
  };
  excluded_weapons_absent: boolean;
  critical_failures: number;
  warnings_count: number;
  rules: AuditRuleResult[];
}
