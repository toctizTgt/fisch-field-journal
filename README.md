# Fisch Field Journal

A Vietnamese/English reference app for Roblox Fisch (patch v2.14.2, Fischmas 3), built with Next.js using data cross-checked against [Fischipedia](https://fischipedia.org/).

## What's inside

- **Rod catalog (`/rods`)**: 285 rods (including active and retired rods) with search, filters, and status tags.
- **Santa's Wish planner**: Tracks the 2-wish limit (free event wish + Q16 quest ticket), the non-wishable rod list, and the 17 Santa quests.
- **Build lab**: Calculates rod/enchant combinations while respecting known stat caps and mutation rules. Unknown or unverified formulas are left unestimated instead of guessed.
- **Update log (`/updates`)**: Patch notes (v2.12.0 to v2.14.2) and data fixes.
- **Accounts (`/account`)**: Optional username/password sync backed by SQLite (default) or PostgreSQL (`DATABASE_URL`), with inactive accounts pruned after 30 days.

## Running locally

```bash
npm install
npm run audit:data   # Runs data checks and writes docs/AUDIT_REPORT_v2.14.2.json
npm run test
npm run lint
npm run typecheck
```

Build static export (used for GitHub Pages):

```bash
STATIC_EXPORT=true npm run build
```

Run Playwright E2E tests:

```bash
npm run test:e2e
```

## Deployment

Pushes to `main` trigger `.github/workflows/deploy-pages.yml` to run checks and deploy the static build to GitHub Pages.
