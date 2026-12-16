# Fisch Field Journal (v2.14.2 — Fischmas 3)

Bilingual (**Tiếng Việt / English**) field reference, non-double-counting economy simulator, stat-cap Build Lab, Santa's Wish (2-slot) planner, and Update Log for **Roblox Fisch v2.14.2**, audited against the **Official Fisch Wiki (`https://fischipedia.org/`)**.

## Key Features & Data Guarantees
- **Official Fisch Wiki Verified Catalog**: `data/snapshots/v2.14.2/*.json` (`285` unique named rods including all `85` retired historical rods populated from Wiki Table 17, `159` reconciled active rods, `0` duplicates, `3` non-rod weapons excluded) and `data/baseline/45_anchor_rods.json` (`45/45` anchor rods).
- **Accurate 2-Slot Santa's Wish Planner**: Enforces **1 Event Free Wish + 1 Quest Wish Ticket (Q16 Workshops Past I) = 2 Wishes max**, with the complete `11`-rod `Category:Non-wishable Rods` blacklist and `17`-quest Santa checklist.
- **Bilingual (`VI / EN`) & Decluttered UI**: Instant Vietnamese / English toggle persisted locally, human-readable status pills, collapsible advanced filters on `/rods`, and a dedicated **Update Log (`/updates`)** tracking both Wiki audit corrections and game patch notes (`v2.12.0 → v2.14.2`).
- **Guest Account & Database Sync (`/account`)**: Username + Password guest accounts (strict case-insensitive unique usernames; `>= 8` ASCII-only passwords blocking whitespace & weird Unicode) backed by **SQLite (`node:sqlite`, zero-config default)** or **PostgreSQL (`DATABASE_URL`)**, with automatic **30-day inactivity purge** (`npm run db:purge` or auto-cleanup on auth).
- **Build Lab & Outcome-Tree Math**: Validates hard caps (Tryhard `-0.13` Control / `25%` external slash, Masterline `2.25×` weight, Halibut/Oppressor `0.15` Control, Verdant Oath `0.10` lock) and avoids double-counting mutually exclusive mutations. Unpublished formula parameters (such as Santa's Wishkeeper `+50%` Fischmas enchantment scaling) explicitly refuse to fabricate numeric estimates.

## Local Setup & Verification

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Run 11-Rule Automated Data Audit** (generates `docs/AUDIT_REPORT_v2.14.2.json`):
   ```bash
   npm run audit:data
   ```
3. **Run Unit, Performance (`<300ms` on 320 records), Typecheck & Lint Checks**:
   ```bash
   npm run test
   npm run lint
   npm run typecheck
   ```
4. **Static Export Build (GitHub Pages)**:
   ```bash
   STATIC_EXPORT=true npm run build
   ```
5. **Playwright Multi-Viewport E2E (`1366×768` & `390×844`)**:
   ```bash
   npm run test:e2e
   ```

## Deployment
Configured with `.github/workflows/deploy-pages.yml` to run the 11-rule data audit, Vitest, ESLint, and build the static Next.js export (`STATIC_EXPORT=true`) to GitHub Pages on pushes to `main`.
