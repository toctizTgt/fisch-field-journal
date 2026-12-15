# Fisch Field Journal (v2.14.2 — Fischmas 3)

Evidence-graded telemetry ledger, non-double-counting economy simulator, stat-cap Build Lab, and 9-state availability audit for **Roblox Fisch v2.14.2** (snapshot freeze: `2026-12-15T08:45:00+07:00`).

## Core Guarantees
- **Immutable Versioned Snapshots**: `data/baseline/45_anchor_rods.json` (`45/45` Anchor Baseline rods) and `data/snapshots/v2.14.2/*.json` (`285` unique `rod_id`s, `159` reconciled active rods, `0` duplicates, `4` non-rod weapons excluded).
- **Zero Fabrication / Zero Coercion**: Missing fields remain `UNKNOWN` or `NOT_PUBLISHED` (never coerced to `0`, `false`, or `""`), and Santa's Wishkeeper's `+50%` Fischmas enchant passive remains `UNVERIFIED_COMMUNITY_EST` (`"Not enough evidence to calculate"`).
- **Harbor Field Journal Design System**: Token-driven palette (`styles/tokens.css`), `Manrope` / `Inter` / `IBM Plex Mono` (`tabular-nums`), responsive Desktop (`1366×768`) & Mobile (`390×844`) views, and two-way URL query sync across all 8 routes.

## Local Setup & Verification

1. **Install dependencies & configure environment**:
   ```bash
   npm install
   cp .env.example .env.local
   ```
2. **Rebuild immutable JSON snapshots from Blueprint PDF** (optional; snapshots are pre-generated and checked in):
   ```bash
   npm run build:snapshot
   ```
3. **Run 11-Rule Automated Data Audit** (generates `docs/AUDIT_REPORT_v2.14.2.json`):
   ```bash
   npm run audit:data
   ```
4. **Run Unit, Performance (`<300ms` on 320 records) & Lint Checks**:
   ```bash
   npm run test
   npm run lint
   npx tsc --noEmit
   ```
5. **Production Build & Playwright Multi-Viewport E2E (`1366×768` & `390×844`)**:
   ```bash
   npm run build
   npm run test:e2e
   ```

## Start Local Preview Server

After running `npm run build`:
```bash
npm run start
```
Or for local development with hot reload:
```bash
npm run dev
```

## Deployment
Deploy as a standard Next.js 15 application (Vercel or Node container). Keep `AUDIT_WEBHOOK_SECRET` and optional `DATABASE_URL` strictly in host/CI Secrets — never commit `.env` or `.env.local`.
