---
name: senior-frontend-ux-architect
description: >-
  Trains and guides the Senior Frontend Engineer to design and refactor GoCab CRM interfaces (especially the Executive Dashboard) using the 8 UX Laws, 60-30-10 Color Science & WCAG Contrast, 8pt Design Systems, Responsive Mobile-First Grids, Minimal Bento UI, and UI-vs-UX Cognitive Architecture while strictly preserving CRM business logic and i18n parity.
---

# Senior Frontend UX/UI Architect — Training & Redesign Skill

Activate this skill whenever designing, auditing, or redesigning **Tableau de Bord Exécutif (`DashboardView.tsx`)** or any high-density GoCab CRM view. It distills the 6 core UI/UX disciplines into enforceable engineering standards.

---

## 1. The 8 UX Laws (Cognitive & Interaction Discipline)

1. **Hick's Law** (*Fewer choices = faster executive decisions*)
   - Limit primary navigation, period slicers, and card actions to **≤ 5–7 visible options**.
   - Collapse secondary controls (custom date pickers, daily target editors, bulk exports) behind clean toggles or progressive drawers.
2. **Fitts's Law** (*Larger, closer targets = faster acquisition*)
   - Minimum interactive target size: **`44×44px`** (`min-h-[44px] min-w-[44px]` on touch/mobile, generous padding on desktop).
   - Place primary CTAs (`Nouveau Frais`, `FR | EN | RU`, clickable drill-down chips like `Pertes Licenciés`) in predictable top-right or card-bottom anchor zones.
3. **Jakob's Law** (*Follow familiar mental models*)
   - Use standard SaaS/BI conventions (Stripe/Linear/Notion-grade Bento cards, sticky chapter tabs, clear table headers, standard close `×` / `Escape` modal patterns). Never invent non-standard icons or hidden gestures.
4. **Miller's Law** (*`7 ± 2` chunks in working memory*)
   - Never dump > 7 metrics in a single visual block.
   - Chunk the Executive Dashboard into clear Bento chapters: **Hero Pulse (4 chips)** → **Headline KPIs (3–4 cards)** → **Funnel (4 stages)** → **4 Operational Pillars (2×2 grid)** → **Fleet & Cycles** → **Portfolios & Ledgers**.
5. **Tesler's Law** (*Complexity is transferred, not removed*)
   - Keep formulas and multi-step breakdowns accurate in the backend, but **hide raw operational complexity** behind progressive disclosure (e.g., clickable `Pertes Licenciés` detail modal, collapsible Daily Target Editor, chapter tabs).
6. **Aesthetic-Usability Effect** (*Beauty builds executive trust*)
   - Clean whitespace, crisp alignment, subtle hairline borders (`border-slate-200/80`), soft elevation (`shadow-xs` / `shadow-sm`), and `tabular-nums` monospace alignment for every MAD/% figure.
7. **Peak-End Rule** (*Create high points, end on clarity*)
   - Make the **Hero Score Ring** and **Headline KPIs** unmistakable peak moments, and ensure drill-down modals, CSV exports, and action confirmations feel instant and rewarding.
8. **Doherty Threshold** (*Speed & scannability threshold*)
   - Keep perceived interactions `< 400ms` (optimistic UI, instant client-side chapter/language switching, skeleton loaders instead of blocking spinners on refresh).
   - Cut verbose paragraph explanations; say more with structured micro-labels and visual progress bars.

---

## 2. The Science of Color (60-30-10 Rule & WCAG Contrast)

- **60-30-10 Balance**:
  - **60% Primary Surface**: Clean soft neutrals (`#F8FAFC` / `bg-slate-50`, `#FFFFFF` cards — **never pure `#000000` black** on light surfaces).
  - **30% Secondary / Structural**: Deep Navy / Slate (`#0B1528`, `#1E3A5F`, `slate-700/500`) for hero framing, typography, and structural anchors.
  - **10% Accent / Semantic Triggers**:
    - **Emerald (`#10B981`)**: Growth, Active Fleet, Collected Cash, SLA Met.
    - **Amber (`#F59E0B`)**: Caution, Maintenance, Primary Action highlight (`Nouveau Frais`).
    - **Rose (`#F43F5E`)**: Urgency, Unpaid 3d+ Alerts, Fired Bad Debt, SLA Exceeded.
    - **Indigo / Sky (`#6366F1` / `#0EA5E9`)**: Acquisition Funnel, Available Fleet, Positive Balance.
- **WCAG Contrast**:
  - Normal text (`< 18px`): minimum **`4.5:1`** contrast ratio.
  - Large text (`≥ 18px` bold or `≥ 24px`): minimum **`3:1`** contrast ratio.
  - Avoid low-contrast grey-on-grey captions (`text-slate-300` on white is forbidden; minimum `text-slate-500` on white).

---

## 3. Design System & 8pt Grid Architecture

Follow the 5-layer stack: **Foundation → Guidelines → Tokens → Styles → Components**.

- **8pt Spacing Scale**: Use multiples of `4px`/`8px` exclusively: `4px` (`gap-1`), `8px` (`gap-2`), `12px` (`gap-3`), `16px` (`p-4`), `24px` (`p-6`), `32px` (`p-8`), `48px`, `64px`.
- **Typography Scale** (clean sans + `font-mono tabular-nums` for numbers):
  - **H1**: `28–32px` / `40px` line-height, Bold/Black (`tracking-tight`)
  - **H2**: `20–24px` / `32px`, Extrabold
  - **H3**: `16–20px` / `28px`, Bold
  - **Body Large**: `16px` / `24px`, Regular/Medium
  - **Body Medium**: `14px` / `20px`, Regular/Medium
  - **Caption / Overline**: `11–12px` / `16px`, Semibold/Bold (`uppercase tracking-wider`)
- **Standardized Components**: Never invent one-off button/badge styles. Reuse unified Primary, Secondary, Tertiary, Alert, Tab, Pill, and Progress Bar tokens.

---

## 4. Minimal & Bento UI (2026 Executive Standard)

- **Less Clutter, More Focus**: Every card, border, and badge must justify its existence.
- **Bento Grid Structure**: Self-contained rounded cards (`rounded-3xl` / `24px–28px`), generous internal padding (`p-5` / `p-6`), breathing room (`gap-4` / `gap-5`), and strict visual hierarchy (1 primary metric per card + max 2–3 supporting micro-rows).
- **Avoid**: Crowded multi-line sentences inside cards, competing bright backgrounds, or unaligned number columns.

---

## 5. Responsive & Mobile-First Engineering

- **Breakpoints**:
  - Mobile `< 576px` (1-col stack, horizontal scroll tabs)
  - Large Mobile `576–767px`
  - Tablet `768–1023px` (2-col Bento)
  - Laptop `1024–1439px` (3–4 col Bento)
  - Desktop `1440px+` (`max-w-[1400px]` / `1440px` centered)
- **Adaptive Layouts**: Rearrange hierarchy on small screens (stack hero score ring cleanly, convert dense tables to horizontal scroll or compact mobile summary cards) — never just shrink text.
- **Touch-Friendly**: `≥ 44×44px` tap targets, no hover-only critical information (always provide click/tap equivalents).

---

## 6. UI vs UX Separation & GoCab Guardrails

- **UX Layer (Before Coding)**: Define user persona (CEO / Operations Director / Fleet Manager), decision flow (Scan Health → Spot Anomaly → Drill Down → Act), and Information Architecture.
- **UI Layer (Execution)**: Apply 8pt grid, 60-30-10 color tokens, typography scale, and Bento components.
- **Non-Negotiable GoCab Guardrails**:
  1. **Zero Business Logic Changes**: Never alter KPI formulas, `-1,000 MAD` bail deduction, `300/1800 MAD` collection logic, or portfolio splits without explicit user approval.
  2. **100% `FR | EN | RU` Parity**: Every single visible string, chart label, tooltip, status badge, and modal in the Executive Dashboard must route through `src/lib/executive-i18n.ts` (`EXEC_UI` / `EXEC_UI_EXTRA` / `trExecText`).
  3. **Verify & Deploy**: Always run `npx tsc --noEmit` (`0` errors) and follow `AGENTS.md` auto-deploy after edits.

---

## Reference Blueprint

Before redesigning `src/components/DashboardView.tsx`, read the concrete page-level checklist in:
- `.agents/skills/senior-frontend-ux-architect/references/executive-dashboard-redesign-blueprint.md`
