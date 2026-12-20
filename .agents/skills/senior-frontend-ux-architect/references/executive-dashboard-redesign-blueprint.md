# Executive Dashboard (`DashboardView.tsx`) — Redesign Blueprint

Use this blueprint when redesigning `src/components/DashboardView.tsx` so the Executive Dashboard achieves **2026 Minimal Bento UI** clarity while keeping 100% of GoCab's data, drill-downs, and `FR | EN | RU` i18n intact.

---

## 1. Visual Hierarchy Audit (Miller's Law + Hick's Law)

### Above the Fold (First Viewport)
1. **Compact Executive Hero**:
   - **Left**: Title + concise 1-line subtitle + **4 Pulse Chips** (Active Fleet %, Assigned+Preorders, Cash vs Debt %, Clickable `Pertes Licenciés`).
   - **Right**: **Global Team Score Ring** + **`FR | EN | RU` Switcher** + **2 Primary CTAs** (`+ Nouveau Frais`, `Exporter CSV`).
   - **Bottom Bar**: Period Slicer (max 7 pills) + Active Date Range & Working Days badge.
2. **Sticky Chapter Navigation**:
   - 5 clear chapters (`Vue Exécutive`, `Équipes & Cibles`, `Flotte & Cycles`, `Churn & Portefeuilles`, `Parc Détaillé`) + Red Alert quick-jump pill.

### Below the Fold (Progressive Bento Chapters)
- **Chapter A — Strategic Headline Bento**: 3 balanced cards (`Affectations & Précommandes`, `Churn Chauffeurs`, `Recouvrement vs Dette`) + **4-Stage Conversion Funnel** (`Appels` → `Formations Fixées` → `Présents` → `Préco. & Affectations`).
- **Chapter B — 4 Operational Pillars (`2×2` Bento)**: Each card shows Score %, Status Pill, Progress Bar, and 3 cleanly spaced metric rows (`Actual` right-aligned in `font-mono tabular-nums`, `Target` chip). Collapsible Daily Target Editor (Tesler's Law).
- **Chapter C — Fleet DNA & Cycle Velocity**: Full-width proportional status bar (clickable segments) + 4 status cards + 4 AVG cycle cards + Benchmark BarChart.
- **Chapter D — Portfolio Duel, Cost Impact & Risk Ledgers**: Aziz vs Mehdi comparison (`2 cols`) + Consolidated Cost Impact (`1 col`) + Red 3d+ Alerts + Churn & Bad Debt Ledger (with Gross Debt, `-1,000` Caution, Net Loss).
- **Chapter E — Per-Vehicle Analytical Table**: Search + Status filter + clean `tabular-nums` columns + `+ Frais` action.

---

## 2. Redesign Upgrade Checklist for the Senior Frontend Dev

- [ ] **60-30-10 Color Discipline**: Replace any noisy saturated backgrounds with crisp `#FFFFFF` cards on `#F8FAFC` canvas, `#1E3A5F` structural navy, and semantic accents only for status/metrics.
- [ ] **8pt Spacing Consistency**: Standardize card padding (`p-5` / `p-6`), grid gaps (`gap-4` / `gap-5`), and section spacing (`space-y-6`).
- [ ] **WCAG Contrast Pass**: Ensure all captions/overlines use at least `text-slate-500` on white (`≥ 4.5:1`) and `text-slate-300`+ on dark navy hero.
- [ ] **Fitts's Law Touch Targets**: Ensure all filter pills, language buttons, table action buttons, and clickable KPI chips have comfortable padding (`min-h-[36px]`–`44px`).
- [ ] **Tabular Numbers Everywhere**: Apply `font-mono tabular-nums` to every MAD amount, percentage, and day count so columns align vertically.
- [ ] **Skeleton / Smooth Transitions**: Keep `transition-all duration-200` on cards/modals and avoid full-page blocking spinners on period changes when `summary` already exists.
- [ ] **100% `FR | EN | RU` Coverage**: Verify that switching to `RU` leaves **zero** untranslated French or English words across all 5 chapters and modals (`EXEC_UI`, `EXEC_UI_EXTRA`, `trExecText`).
- [ ] **Preserve All Drill-Downs & Business Logic**: Keep `Pertes Licenciés` modal, `AddExpenseModal`, `WhatsAppDirectModal`, and all API contracts untouched.
