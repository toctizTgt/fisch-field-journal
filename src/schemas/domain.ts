import { z } from "zod";

export const AvailabilityStateSchema = z.enum([
  "AVAILABLE_NOW",
  "EVENT_ACTIVE",
  "ROTATION_ACTIVE",
  "SCHEDULED",
  "CONDITIONAL",
  "OWNED_ONLY",
  "UNOBTAINABLE",
  "UNKNOWN",
  "CONFLICTED",
]);

export const MissingSentinelSchema = z.enum([
  "UNKNOWN",
  "NOT_APPLICABLE",
  "NOT_PUBLISHED",
  "CONFLICTED",
]);

export const ReleaseKindSchema = z.enum([
  "PERMANENT",
  "LIMITED_EVENT",
  "LIMITED_QUEST",
  "ROTATION",
  "CODE",
  "MERCH",
  "SPECIAL",
]);

export const PlayerReadinessSchema = z.enum([
  "NOT_CHECKED",
  "READY",
  "LEVEL_LOCKED",
  "QUEST_LOCKED",
  "CURRENCY_SHORT",
  "BESTIARY_LOCKED",
]);

export const WishEligibilitySchema = z.enum([
  "CONFIRMED_ELIGIBLE",
  "CONFIRMED_BLACKLISTED",
  "PROBABLE_ELIGIBLE",
  "UNKNOWN_NOT_TESTED",
]);

export const EvidenceStatusSchema = z.enum([
  "VERIFIED_PRIMARY",
  "VERIFIED_CROSS_SOURCE",
  "COMMUNITY_TEST",
  "UNVERIFIED_COMMUNITY_EST",
  "CONFLICTED",
  "NOT_APPLICABLE_OR_UNKNOWN",
]);

export const ConfidenceGradeSchema = z.enum(["A", "B", "C", "D"]);

export const ScoreModeSchema = z.enum([
  "MANUAL_PC",
  "MANUAL_MOBILE",
  "AFK_PC",
  "AFK_MOBILE",
  "BOSS",
]);

export const RodCohortSchema = z.enum([
  "ACTIVE_PERMANENT",
  "LIVE_EVENT",
  "ROTATION_CODE",
  "HISTORICAL_ARCHIVE",
  "NEEDS_REVIEW",
]);

export function createSourcedMetricSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z
    .object({
      value: z.union([valueSchema, MissingSentinelSchema]),
      unit: z.string(),
      baseline_input_value: z
        .union([valueSchema, MissingSentinelSchema])
        .optional(),
      version: z.string(),
      checked_at: z.string(),
      evidence_status: EvidenceStatusSchema,
      confidence_grade: ConfidenceGradeSchema,
      evidence_ids: z.array(z.string()),
      conflict_alternatives: z
        .array(
          z.object({
            value: valueSchema,
            version: z.string(),
            checked_at: z.string(),
            evidence_id: z.string(),
          })
        )
        .optional(),
    })
    .superRefine((metric, ctx) => {
      if (
        metric.evidence_status === "NOT_APPLICABLE_OR_UNKNOWN" &&
        (metric.value === 0 || metric.value === "" || metric.value === false)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Null-to-zero coercion detected: NOT_APPLICABLE_OR_UNKNOWN metric cannot hold 0, '', or false",
        });
      }
    });
}

export const AcquisitionPathSchema = z.object({
  method: z.string().min(1),
  location: z.string().min(1),
  npc: z.string().min(1),
  gps: z.string().optional(),
  cost: z.union([z.number(), z.string(), MissingSentinelSchema]),
  currency: z.string(),
  level_gate: z.union([z.number(), MissingSentinelSchema]),
  quest_gate: z.string().optional(),
  bestiary_gate: z.string().optional(),
  window: z
    .object({
      start_at: z.string().optional(),
      end_at: z.string().optional(),
      notes: z.string().optional(),
    })
    .optional(),
  notes: z.string().optional(),
  checked_at: z.string(),
  evidence_ids: z.array(z.string()),
});

export const StatCapsSchema = z.object({
  control_cap: z.number().optional(),
  control_locked: z.number().optional(),
  weight_multiplier_cap: z.number().optional(),
  external_slash_multiplier: z.number().optional(),
  external_slash_stun_disabled: z.boolean().optional(),
  notes: z.string().optional(),
});

export const StatSnapshotSchema = z.object({
  lure_speed: createSourcedMetricSchema(z.union([z.number(), z.literal("inf")])),
  luck: createSourcedMetricSchema(z.number()),
  control: createSourcedMetricSchema(z.number()),
  resilience: createSourcedMetricSchema(z.union([z.number(), z.literal("inf")])),
  max_weight: createSourcedMetricSchema(z.union([z.number(), z.literal("inf")])),
  durability: createSourcedMetricSchema(z.number()).optional(),
  line_distance: createSourcedMetricSchema(z.number()).optional(),
  disturbance: createSourcedMetricSchema(z.number()).optional(),
  caps: StatCapsSchema.optional(),
});

export const MechanicClaimSchema = z.object({
  id: z.string(),
  category: z.enum([
    "PS",
    "FPS",
    "TPS",
    "START_PROGRESS",
    "INSTANT_CATCH",
    "SLASH",
    "STUN",
    "PB_BYPASS",
    "WEIGHT_MOD",
    "PASSIVE",
    "MASTERY",
    "ENCHANT_SYNERGY",
  ]),
  summary: z.string(),
  numeric_value: z.union([z.number(), z.string(), MissingSentinelSchema]).optional(),
  pb_level: z.enum(["PB1", "PB2", "PB3", "PB4"]).optional(),
  evidence_status: EvidenceStatusSchema,
  confidence_grade: ConfidenceGradeSchema,
  evidence_ids: z.array(z.string()),
  notes: z.string().optional(),
});

export const MutationLinkSchema = z.object({
  mutation_name: z.string(),
  probability: z.union([z.number(), MissingSentinelSchema]),
  multiplier: z.union([z.number(), MissingSentinelSchema]),
  priority: z.union([z.number(), MissingSentinelSchema]),
  mutually_exclusive: z.boolean(),
  condition: z.string().optional(),
  evidence_status: EvidenceStatusSchema,
  evidence_ids: z.array(z.string()),
});

export const ModeScoreSnapshotSchema = z.object({
  omi: z.number().nullable().optional(),
  boss_hunt: z.number().nullable().optional(),
  money_farm: z.number().nullable().optional(),
  event_farm: z.number().nullable().optional(),
  afk_macro: z.number().nullable().optional(),
  aesthetics: z.number().nullable().optional(),
  xp_progression: z.number().nullable().optional(),
  confidence_grade: ConfidenceGradeSchema,
  notes: z.string().optional(),
});

export const RodRecordSchema = z.object({
  rod_id: z.string().min(1),
  canonical_name: z.string().min(1),
  aliases: z.array(z.string()),
  baseline_group: z.enum(["A", "B", "C", "D"]).nullable(),
  cohort: RodCohortSchema,
  release_kind: ReleaseKindSchema,
  availability_state: AvailabilityStateSchema,
  wish_eligibility: WishEligibilitySchema,
  acquisitions: z.array(AcquisitionPathSchema),
  stats_snapshot: StatSnapshotSchema,
  mechanic_claims: z.array(MechanicClaimSchema),
  mutations: z.array(MutationLinkSchema),
  scores_by_mode: z.object({
    MANUAL_PC: ModeScoreSnapshotSchema.nullable(),
    MANUAL_MOBILE: ModeScoreSnapshotSchema.nullable(),
    AFK_PC: ModeScoreSnapshotSchema.nullable(),
    AFK_MOBILE: ModeScoreSnapshotSchema.nullable(),
    BOSS: ModeScoreSnapshotSchema.nullable(),
  }),
  wish_value_score: createSourcedMetricSchema(z.number()).nullable(),
  delta_summary: z.string().optional(),
  notes: z.string().optional(),
  search_blob: z.string().optional(),
});

export const RodsSnapshotSchema = z.array(RodRecordSchema);

export const BaselineAnchorSnapshotSchema = z.object({
  version: z.string(),
  freeze_iso: z.string(),
  total_baseline_rods: z.literal(45),
  group_counts: z.object({
    A: z.literal(17),
    B: z.literal(13),
    C: z.literal(10),
    D: z.literal(5),
  }),
  rods: z.array(RodRecordSchema).length(45),
});

export const MutationsSnapshotSchema = z.object({
  version: z.string(),
  freeze_iso: z.string(),
  rules: z.object({
    mutually_exclusive_mutations: z.boolean(),
    excess_probability_trim_rule: z.string(),
    attribute_formula: z.string(),
  }),
  attributes: z.array(
    z.object({
      attribute_id: z.string(),
      name: z.string(),
      multiplier: z.number(),
      base_probability: z.number(),
      stacks_multiplicatively: z.boolean(),
      mutually_exclusive_with_mutations: z.boolean(),
      evidence_status: EvidenceStatusSchema,
      evidence_ids: z.array(z.string()),
    })
  ),
  mutations: z.array(
    z.object({
      mutation_id: z.string(),
      name: z.string(),
      exact_game_spelling: z.string(),
      multiplier: z.union([z.number(), MissingSentinelSchema]),
      priority: z.union([z.number(), MissingSentinelSchema]),
      appraisable: z.union([z.boolean(), MissingSentinelSchema]),
      mutually_exclusive: z.boolean(),
      release_version: z.string(),
      sources: z.array(
        z.object({
          source_name: z.string(),
          probability: z.union([z.number(), MissingSentinelSchema]),
          condition: z.string().optional(),
        })
      ),
      evidence_status: EvidenceStatusSchema,
      confidence_grade: ConfidenceGradeSchema,
      evidence_ids: z.array(z.string()),
      notes: z.string().optional(),
    })
  ),
});

export const EnchantsSnapshotSchema = z.object({
  version: z.string(),
  freeze_iso: z.string(),
  keeperbound_system: z.object({
    unlock_version: z.string(),
    keeper_level_required: z.number(),
    sovereign_count: z.number(),
    affix_pillars: z.array(z.string()),
    companion_synergy: z.string(),
  }),
  enchants: z.array(
    z.object({
      enchant_id: z.string(),
      name: z.string(),
      slot_type: z.enum([
        "SOVEREIGN_TIER_1",
        "SOVEREIGN_TIER_2",
        "SOVEREIGN_TIER_3",
        "AFFIX_TWISTED_PILLAR",
        "AFFIX_QUEST_PILLAR",
        "AFFIX_LIMITED_PILLAR",
        "PRIMARY",
        "EXALTED_PRIMARY",
        "COSMIC_SECONDARY",
        "LIMITED_PRIMARY",
        "LIMITED_SECONDARY",
      ]),
      relic_source: z.string(),
      cost: z.string().optional(),
      location: z.string().optional(),
      effects: z.object({
        lure_speed: z.union([z.number(), MissingSentinelSchema]).optional(),
        luck: z.union([z.number(), MissingSentinelSchema]).optional(),
        control: z.union([z.number(), MissingSentinelSchema]).optional(),
        resilience: z.union([z.number(), MissingSentinelSchema]).optional(),
        progress_speed: z.union([z.number(), MissingSentinelSchema]).optional(),
        forced_progress_speed: z.union([z.number(), MissingSentinelSchema]).optional(),
        true_progress_speed: z.union([z.number(), MissingSentinelSchema]).optional(),
        weight_pct: z.union([z.number(), MissingSentinelSchema]).optional(),
        xp_multiplier: z.union([z.number(), MissingSentinelSchema]).optional(),
        shiny_pct: z.union([z.number(), MissingSentinelSchema]).optional(),
        sparkling_pct: z.union([z.number(), MissingSentinelSchema]).optional(),
        agility_pct: z.union([z.number(), MissingSentinelSchema]).optional(),
        disturbance: z.union([z.number(), MissingSentinelSchema]).optional(),
        summary: z.string(),
      }),
      conflicts_or_warnings: z.array(z.string()),
      evidence_status: EvidenceStatusSchema,
      confidence_grade: ConfidenceGradeSchema,
      evidence_ids: z.array(z.string()),
    })
  ),
});

export const ConflictRecordSchema = z.object({
  conflict_id: z.string(),
  entity: z.string(),
  field: z.string(),
  source_a: z.object({
    label: z.string(),
    value: z.string(),
    date: z.string(),
    url: z.string().optional(),
  }),
  source_b: z.object({
    label: z.string(),
    value: z.string(),
    date: z.string(),
    url: z.string().optional(),
  }),
  impact_analysis: z.string(),
  resolution_rule: z.string(),
  resolved_display_value: z.string(),
  evidence_ids: z.array(z.string()),
});

export const ConflictsSnapshotSchema = z.array(ConflictRecordSchema);

export const CitationRecordSchema = z.object({
  evidence_id: z.string(),
  tier: z.enum([
    "TIER_1_OFFICIAL_WIKI",
    "TIER_2_PRIMARY_PATCH",
    "TIER_3_AGGREGATOR",
    "TIER_4_COMMUNITY",
  ]),
  title: z.string(),
  publisher: z.string(),
  url: z.string().url(),
  updated_at: z.string(),
  accessed_at: z.string(),
  version_scope: z.string(),
  supported_claims: z.array(z.string()),
});

export const EvidenceLedgerSchema = z.array(CitationRecordSchema);

export const RejectedSourceRecordSchema = z.object({
  source_id: z.string(),
  name: z.string(),
  url: z.string().url(),
  reason_code: z.string(),
  reason_detail: z.string(),
  policy_reference: z.string().optional(),
});

export const RejectedSourcesSchema = z.array(RejectedSourceRecordSchema);

export const WishEligibilitySnapshotSchema = z.object({
  version: z.string(),
  freeze_iso: z.string(),
  event_status: z.literal("NOT_YET_LIVE_RULES_UNCONFIRMED"),
  precedent_2025: z.object({
    window: z.string(),
    free_wishes_per_account: z.number(),
    level_lock_precedent_applied: z.boolean(),
  }),
  blacklist: z.array(
    z.object({
      rod_id: z.string(),
      canonical_name: z.string(),
      category: z.string(),
      current_state: AvailabilityStateSchema,
      wish_eligibility: WishEligibilitySchema,
      evidence_grade: ConfidenceGradeSchema,
      reason: z.string(),
    })
  ),
  candidates: z.array(
    z.object({
      rod_id: z.string(),
      canonical_name: z.string(),
      current_state: AvailabilityStateSchema,
      wish_eligibility: WishEligibilitySchema,
      level_gate_2025: z.union([z.number(), MissingSentinelSchema]),
      evidence_grade: ConfidenceGradeSchema,
      reason: z.string(),
    })
  ),
  santa_npc: z.object({
    name: z.string(),
    gps: z.string(),
    total_quests: z.number(),
    total_peppermints_gross: z.number(),
    total_peppermints_net: z.number(),
    quests: z.array(
      z.object({
        quest_number: z.number(),
        title: z.string(),
        objective: z.string(),
        reward: z.string(),
      })
    ),
    workshops: z.array(
      z.object({
        quest_number: z.number(),
        name: z.string(),
        location: z.string(),
        reward: z.string(),
      })
    ),
  }),
  archetype_playbooks: z.array(
    z.object({
      archetype_id: z.string(),
      name: z.string(),
      status_tag: z.literal("CONDITIONAL_PICK"),
      core_picks: z.array(z.string()),
      wish_ticket_pick: z.string(),
      backup_picks: z.array(z.string()),
      level_gate_notes: z.string(),
      risk_notes: z.string(),
    })
  ),
});

export const RankingEntrySchema = z.object({
  rank: z.number().int().positive(),
  rod_id: z.string(),
  canonical_name: z.string(),
  primary_score: z.number(),
  secondary_score: z.number().nullable().optional(),
  availability_state: AvailabilityStateSchema,
  confidence_grade: ConfidenceGradeSchema,
  mechanism_pillar: z.string(),
  mobile_stability: z.string().optional(),
  notes: z.string().optional(),
});

export const RankingsSnapshotSchema = z.object({
  version: z.string(),
  freeze_iso: z.string(),
  omi_formula: z.object({
    boss_hunt_weight: z.number(),
    money_event_weight: z.number(),
    afk_macro_weight: z.number(),
    aesthetics_weight: z.number(),
    default_money_farm_share: z.number(),
    default_event_farm_share: z.number(),
  }),
  top_10_tables: z.object({
    boss_hunt: z.array(RankingEntrySchema).length(10),
    max_net_currency: z.array(RankingEntrySchema).length(10),
    peppermints_event: z.array(RankingEntrySchema).length(10),
    afk_macro: z.array(RankingEntrySchema).length(10),
    xp_progression: z.array(RankingEntrySchema).length(10),
    anti_slop_aesthetics: z.array(RankingEntrySchema).length(10),
  }),
  omi_sensitivity_19: z.array(
    z.object({
      rod_id: z.string(),
      canonical_name: z.string(),
      omi_65_35: z.number(),
      omi_50_50: z.number(),
      omi_80_20: z.number(),
      sensitivity_min: z.number(),
      sensitivity_max: z.number(),
      wish_value_score: z.number(),
      availability_label: z.string(),
    })
  ).length(19),
});
