export const SNAPSHOT_VERSION = "2.14.2";
export const SNAPSHOT_FREEZE_ISO = "2026-12-15T08:45:00+07:00";
export const SNAPSHOT_FREEZE_DISPLAY = "15 Dec 2026 08:45 +07";

export interface PatchDeltaEntry {
  version: string;
  released_utc: string;
  core_changes: string;
  meta_impact: string;
  evidence_id: string;
}

/**
 * Executive Delta Audit timeline (v2.12.0 -> v2.14.2) verified from Official Fisch Wiki
 * changelogs (/Version_2.12.1, /Version_History, /2.14) in Blueprint Section 1.3.
 */
export const PATCH_TIMELINE_V212_TO_V2142: PatchDeltaEntry[] = [
  {
    version: "v2.14.2",
    released_utc: "2026-12-13 07:30 UTC",
    core_changes:
      "Added Penguin Pete Of The North The Third; nerfed Northstar Bait drop from Northstar Present (2.03% -> 1.07%; 2-6x -> 1-4x); doubled Northstar Borealis Totem cost (7,500 -> 15,000 Peppermints); reduced Hail Husky pull rate by 99.5%; fixed Krampus Kraken & Hollyfrost Serpent ignoring rod Max Kg limits.",
    meta_impact:
      "Higher Borealis weather & Northstar Bait costs; low Max Kg rods (Snowman Rod 8,000 kg, Cookie Caster 200 kg) can no longer catch Krampus Kraken (avg 25,000 kg, max 67,200 kg).",
    evidence_id: "EV-WIKI-214",
  },
  {
    version: "v2.14.1.3",
    released_utc: "2026-12-12 UTC",
    core_changes:
      "Livepatch expanding Personal Aquarium furniture storage capacity (50 -> 150).",
    meta_impact: "Zero changes to fishing rod stats or availability.",
    evidence_id: "EV-WIKI-214",
  },
  {
    version: "v2.14.0",
    released_utc: "2026-12-12 17:00 UTC",
    core_changes:
      "Launched Fischmas 3 (12 Dec 2026 - 09 Jan 2027 17:00 UTC): 7 limited rods (Candy Cane-Clobber, Cookie Caster, Krampus-Kutter, Milk Rod, Northstar Line, Santa's Wishkeeper, Snowman Rod), 3 non-rod weapons, 14 mutations, 3 relics (Holiday, Ribboned, Northstar), Peppermints currency, 47 fish, Rudolph & Hail Husky, and Wish Ticket.",
    meta_impact:
      "Closed obtainability (UNOBTAINABLE) for Black Fairy, D.R.E.D., and Oppressor (CF-01); non-rod weapons excluded from the 285-rod catalog.",
    evidence_id: "EV-WIKI-214",
  },
  {
    version: "v2.13.0",
    released_utc: "2026-12-05 UTC",
    core_changes:
      "2hollis Live Concert event and Northstar Crash / Northstar Retrieval countdown quests.",
    meta_impact: "Added Hook of the Lamb skin for Oppressor.",
    evidence_id: "EV-WIKI-212",
  },
  {
    version: "v2.12.1",
    released_utc: "2026-12-01 17:00 UTC",
    core_changes:
      "Opened Advent Calendar (01-31 Dec 2026) at Moosewood (Tom Elf) adding Nutcracker Caster (Day 5) and Gift Rod (Day 25), 4 festive baits, 4 mutations (Gifted, Holly, Northstar, Nutty); ended Fischgiving 3 (Turkey-Leg Line retired).",
    meta_impact:
      "Clarifies CF-03: v2.12.1 was Advent Calendar, whereas Fischmas 3 is v2.14.0.",
    evidence_id: "EV-WIKI-212",
  },
  {
    version: "v2.12.0",
    released_utc: "2026-11-28 17:00 UTC",
    core_changes:
      "Added Rod Mastery for Black Fairy (The Executioner) & Record Breaker; nerfed Black Fairy Control 0.18 -> 0.08; placed 21-day timer on Felina (Soulseamed Felina ~19 Dec) and 15-day timer on 6 UMV NPCs.",
    meta_impact:
      "Confirmed Black Fairy 0.08 Control baseline delta and scheduled Dec 12-13 UMV rod retirements.",
    evidence_id: "EV-WIKI-212",
  },
];
