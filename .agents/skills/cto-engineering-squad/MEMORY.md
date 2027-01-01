# CTO & Senior Engineering Squad — Persistent Architecture Memory

> **PURPOSE**: This file is the permanent memory of the GoCab CTO & Senior Engineering Squad. Every engineer (Frontend, Backend, QA/Test, DevOps, Docker, K8s) MUST read this file in Phase 0 before diagnosing or touching code, and MUST record any resolved problem in Phase 5 so that future squad members never regress or repeat past failures.

---

## Index of Squad Memory Records

- [`MEM-2026-11-02-001`](#mem-2026-11-02-001-serverless-execution-freeze--sqlite-wal-cloud-sync): Serverless Execution Freeze & SQLite WAL Cloud Sync
- [`MEM-2026-11-02-002`](#mem-2026-11-02-002-acquisition-scorecard--kanban-board-historical-date-disconnect): Acquisition Scorecard & Kanban Board Historical Date Disconnect
- [`MEM-2026-11-02-003`](#mem-2026-11-02-003-destructive-mutations-inside-get-routes-disappearing-accidents): Destructive Mutations Inside GET Routes (Disappearing Accidents)
- [`MEM-2026-11-02-004`](#mem-2026-11-02-004-fleet-maintenance-parity-9-vs-12-vehicles): Fleet Maintenance Parity (9 vs. 12 Vehicles in Insurance & Maintenance)
- [`MEM-2026-11-03-006`](#mem-2026-11-03-006-bulk-balance-spreadsheet-upload-timeout--connection-error): Bulk Balance Spreadsheet Upload Timeout & Connection Error
- [`MEM-2026-11-03-008`](#mem-2026-11-03-008-training-fixed-pipeline-invariance--stale-override-elimination): Training Fixed Pipeline Invariance & Stale Override Elimination
- [`MEM-2026-11-03-009`](#mem-2026-11-03-009-sqlite_corrupt-disk-image-malformed-recovery--balance-upload-resilience): SQLite Corrupt Disk Image Recovery & Balance Upload Resilience
- [`MEM-2026-11-13-011`](#mem-2026-11-13-011-third-party-partner-referral-program--150-mad-commission-tracking-zakaria): Third-Party Partner Referral Program & 150 MAD Commission Tracking (Zakaria)
- [`MEM-2026-11-16-012`](#mem-2026-11-16-012-fleet-vehicle-spreadsheet-bulk-upload-504-gateway-timeout-elimination): Fleet Vehicle Spreadsheet Bulk Upload 504 Gateway Timeout Elimination
- [`MEM-2026-11-16-013`](#mem-2026-11-16-013-google-sheet-mg4-leads-bulk-ingestion--45mb-payload-optimization): Google Sheet MG4 Leads Bulk Ingestion & 4.5MB Payload Optimization
- [`MEM-2026-11-16-014`](#mem-2026-11-16-014-full-russian-ru-localization--vercel-function-glob-pattern-repair): Full Russian (RU) Localization & Vercel Function Glob Pattern Repair
- [`MEM-2026-11-16-015`](#mem-2026-11-16-015-zakaria-onboarding-workflow--filter-cleanup--real-time-partner-commission-sync): Zakaria Onboarding Workflow, Filter Cleanup & Real-Time Partner Commission Sync
- [`MEM-2026-11-17-016`](#mem-2026-11-17-016-fleet-performance-vehicle-portfolio-anchoring--full-fleet-refresh): Fleet Performance Vehicle Portfolio Anchoring & Full Fleet Refresh
- [`MEM-2026-11-17-017`](#mem-2026-11-17-017-partner-lead-submission-duplicate-check-cancellation--onboarding-deferred-validation): Partner Lead Submission Duplicate Check Cancellation & Onboarding Deferred Validation
- [`MEM-2026-11-17-018`](#mem-2026-11-17-018-lead-deletion-capability-in-partner-portal--onboarding-view): Lead Deletion Capability in Partner Portal & Onboarding View
- [`MEM-2026-11-20-019`](#mem-2026-11-20-019-driverprofile-createmany-created_at-schema-mismatch--weekly-autonomous-cto-audit): DriverProfile createMany `created_at` Schema Mismatch & Weekly Autonomous CTO Audit
- [`MEM-2026-11-23-020`](#mem-2026-11-23-020-autonomous-executive-operations-watchdog-agent--3h-sla-schedule): Autonomous Executive Operations Watchdog Agent & 3h SLA Schedule
- [`MEM-2026-11-25-021`](#mem-2026-11-25-021-missed-collection-recovery-sop-via-fleet-transactions): Missed Collection Recovery SOP via Fleet Transactions
- [`MEM-2026-12-01-022`](#mem-2026-12-01-022-crm-wide-page-load-acceleration--base64-blob-streaming-architecture): CRM-Wide Page Load Acceleration & Base64 Blob Streaming Architecture
- [`MEM-2026-12-04-023`](#mem-2026-12-04-023-centralized-facturation--dpenses-hub--isolated-attachment-streaming): Centralized Facturation & Dépenses Hub & Isolated Attachment Streaming
- [`MEM-2026-12-07-024`](#mem-2026-12-07-024-strict-paymentledger-bulk-insert-typing--turso-ipv4-first-batch-resilience): Strict PaymentLedger Bulk Insert Typing & Turso IPv4-First Batch Resilience
- [`MEM-2026-12-28-027`](#mem-2026-12-28-027-resolved-evening-collection--transactions-sync-latency-4m44s--57s): [RESOLVED] Evening Collection & Transactions Sync Latency (`4m44s → ~57s`)
- [`MEM-2026-12-28-028`](#mem-2026-12-28-028-resolved-fleet-vehicles-sync-87s--88s--fire-and-forget-processexit0): [RESOLVED] Fleet Vehicles Sync (`87s → 8.8s`) & Fire-and-Forget `process.exit(0)`
- [`MEM-2026-12-29-029`](#mem-2026-12-29-029-resolved-sync-indrive-perfts-cli-hang-90s--50s-on-referenced-google-drive-backup-timer): [RESOLVED] `sync-indrive-perf.ts` CLI Hang (`>90s → 5.0s`) on Referenced Google Drive Backup Timer
- [`MEM-2026-12-29-030`](#mem-2026-12-29-030-resolved-fleet-sync-swap-clobber-ticket-auto-resolve-guard--diff-skip-46s-idempotent): [RESOLVED] Fleet Sync Swap Clobber, Ticket Auto-Resolve Guard & Diff-Skip (`4.6s` Idempotent)
- [`MEM-2026-12-29-031`](#mem-2026-12-29-031-resolved-indrive-fleet-m2m-api-v1-full-integration--tenders-kpi--live-audit--vercel-cron): [RESOLVED] inDrive Fleet M2M API v1 Full Integration (`tenders` KPI, Live Audit, Push Actions & Vercel Cron)
- [`MEM-2026-12-29-032`](#mem-2026-12-29-032-resolved-indrive-septdec-backfill-96102-binding-sync--cron-fail-closed-hardening): [RESOLVED] inDrive Sept–Dec Backfill, `96/102` Binding Sync & Cron Fail-Closed Hardening
- [`MEM-2026-12-29-033`](#mem-2026-12-29-033-resolved-guard-phone-fallback--driver-name-overwrite-in-fleet-sync--repair-19a10268-ww77798): [RESOLVED] Guard Phone-Fallback & Driver Name Overwrite in Fleet Sync + Repair `19a10268` (`WW77798`)
- [`MEM-2026-12-31-034`](#mem-2026-12-31-034-indrive-alias-0608968226--m2m-post-create-identity-mismatch-guardrail): inDrive Alias `0608968226` & M2M Post-Create Identity Mismatch Guardrail
- [`MEM-2027-01-01-035`](#mem-2027-01-01-035-resolved-yassine-0612889116-bind-rule-17-ping-pong-fix--rule-20-watchdog-hardening): [RESOLVED] Yassine `0612889116` Bind, `Rule #17` Ping-Pong Fix & `Rule #20` Watchdog Hardening

---

### MEM-2026-11-02-001: Serverless Execution Freeze & SQLite WAL Cloud Sync
- **Date**: 2026-11-02
- **Layer**: Backend API / DevOps Sync / Cloud Persistence
- **Symptom**:
  When users made updates (e.g. adding leads, changing vehicle status, adjusting daily call targets to 153), the change appeared temporarily in the UI, but disappeared after a few seconds or a browser refresh as if it were never saved.
- **Root Cause**:
  1. On Vercel serverless functions, background asynchronous promises without `await` (e.g. `touchSyncState().catch(...)` or `setTimeout(..., 800)`) were abruptly frozen and terminated when the HTTP response finished.
  2. The SQLite database file (`dev.db`) writes were not being synchronously uploaded to the Google Drive Cloud WAL before returning HTTP 200, causing subsequent container instances to boot from stale snapshots.
- **Applied Solution**:
  1. Updated `src/lib/prisma.ts` with synchronous WAL sync hooks (`await pushSqliteSnapshotNow()`).
  2. Updated `src/lib/sync.ts` so `touchSyncState` triggers immediate cloud snapshot pushes.
  3. Made `await touchSyncState(...)` and `await flushDatabaseSync()` mandatory across all API write endpoints (`POST`, `PUT`, `PATCH`, `DELETE`).
  4. Added pre-flight `await ensureDatabaseSynced(false)` to read routes (`GET`) to guarantee latest WAL state is loaded from cloud storage.
- **Anti-Regression Guardrail**:
  - Never leave `touchSyncState` un-awaited in write routes.
  - Never rely on `setTimeout` for database persistence in serverless environments.

---

### MEM-2026-11-02-002: Acquisition Scorecard & Kanban Board Historical Date Disconnect
- **Date**: 2026-11-02
- **Layer**: Frontend UI / Leads Acquisition / State Management
- **Symptom**:
  Agent Kaoutar made 65 calls on 30/10/2026. The Scorecard showed 65 calls when the date filter was set to 30/10, but the Kanban board showed 0 leads or reset leads to "Nouvelles demandes" upon refresh. Target showed 133 instead of 153.
- **Root Cause**:
  1. `LeadsScorecard.tsx` managed its own local date filter, which was not passed down to the Kanban status columns.
  2. The Kanban column classifier checked `isStatusChangedToday()`, which hardcoded the check against `new Date()` (the current day), causing leads qualified on 30/10 to be excluded from their status columns when reviewing historical dates.
  3. Settings and target history in `dev.db` had default fallback to 133 instead of 153.
- **Applied Solution**:
  1. Lifted `leadsDateFilter` up to `KanbanBoard.tsx` and persisted it in `sessionStorage` (`gocab_leads_date_filter`).
  2. Passed `selectedDate` to all column status matchers (`isStatusChangedOnDate(lead, selectedDate)`).
  3. Updated `DEFAULT_SETTINGS` and target history to 153 and granted `FLEET_PERF_MANAGER` role full access to leads.
- **Anti-Regression Guardrail**:
  - All date-scoped views (Scorecard, Kanban, Collection reconciliation) must share a unified top-level date state.
  - Never use hardcoded `isToday()` checks when the view supports historical date navigation.

---

### MEM-2026-11-02-003: Destructive Mutations Inside GET Routes (Disappearing Accidents)
- **Date**: 2026-11-02
- **Layer**: Backend API / REST Protocol Standards / Accident Management
- **Symptom**:
  When an insurance agent declared a new accident claim or updated its timeline step, the claim appeared for 5-8 seconds, then completely disappeared.
- **Root Cause**:
  In `src/app/api/accidents/route.ts`, the `GET` handler contained destructive code:
  - Lines 72, 79, 112, and 239 ran `prisma.accidentClaim.deleteMany` to "clean up duplicates".
  - Line 104 forcibly reset `timeline_step` back to `CAR_IN_GARAGE`.
  Because the frontend polls `GET /api/accidents` every 8 seconds, the background poll systematically destroyed newly created claims and reverted updated progress steps!
- **Applied Solution**:
  1. **STRICT ARCHITECTURAL RULE**: `GET` routes MUST BE STRICTLY READ-ONLY AND IDEMPOTENT. No `delete`, `deleteMany`, or destructive overwrites are ever permitted inside a `GET` handler.
  2. Removed all `deleteMany` calls from `GET /api/accidents/route.ts`.
  3. Preserved user-submitted claims and timeline steps without overwriting them.
  4. Made `await touchSyncState("tickets")` and `await flushDatabaseSync()` mandatory on all mutation endpoints in `src/app/api/accidents/[id]/route.ts`.
- **Anti-Regression Guardrail**:
  - The squad automated workflow auditor (`audit-crm-workflows.ts`) now scans all `route.ts` `GET` handlers for `delete` or `deleteMany` invocations and fails the build if any are detected.

---

### MEM-2026-11-02-004: Fleet Maintenance Parity (9 vs. 12 Vehicles in Insurance & Maintenance)
- **Date**: 2026-11-02
- **Layer**: Database Integrity / Fleet Performance / Cross-Table Consistency
- **Symptom**:
  The user's fleet Excel sheet showed `Maintenance: 12`, but the GoCab CRM Insurance page card displayed `9 VÉHICULES ACCIDENTÉS`.
- **Root Cause**:
  - `GET /api/accidents/route.ts` previously only looked for vehicles where `status` was in `["In garage", "Accident"]`, which matched only 9 vehicles.
  - 3 vehicles (`WW964980`, `26606-Y-6`, `26555-Y-6`) had open `Accident` or `Repair` tickets (`status: IN_PROGRESS`), but their `vehicle.status` was set to `Available` or `Actif` and their `accidentClaim` was set to `VEHICLE_BACK`.
  - 9 (in-garage status) + 3 (open maintenance/repair tickets) = EXACTLY 12 vehicles.
  - (A 13th candidate, `40839-Y-6`, had already been repaired and returned to circulation on 30/10 with an open orphan ticket; its ticket was resolved).
- **Applied Solution**:
  1. Updated `GET /api/accidents/route.ts` to pre-fetch open maintenance/repair tickets and query vehicles matching either `status: "In garage"` OR having active open tickets.
  2. Synchronized `26606-Y-6`, `26555-Y-6`, and `WW964980` to `In garage` with active claims in `CAR_IN_GARAGE`.
  3. Verified total active accident claims = EXACTLY 12, achieving 100% parity with the user's Excel sheet.
  4. Flushed the updated database snapshot to Google Drive Cloud WAL.
- **Anti-Regression Guardrail**:
  - Always cross-reference `Vehicle.status` with open `MaintenanceTicket` and `AccidentClaim` records so vehicles undergoing repairs are never hidden or misclassified.

---

### MEM-2026-11-02-005: Google Drive Twin Backend & Continuous Cloud Storage Replication
- **Date**: 2026-11-02
- **Layer**: DevOps Sync / Disaster Recovery / Cloud Storage / Media Replication
- **Symptom**:
  Need a secondary operational twin backend in Google Drive running alongside Vercel so that if Vercel cloud is down or undergoing maintenance, Google Drive holds the complete CRM state, all operational records, uploaded files, documents, and WhatsApp images, and can immediately rehydrate the CRM upon disaster recovery.
- **Root Cause**:
  - Google Cloud Service Accounts have 0 MB personal drive storage quota on personal Gmail folders (403 `storageQuotaExceeded`), preventing direct binary writes.
  - Previous backups only bundled a partial subset of CSVs, lacking daily collections, accident claims, driver comments, and WhatsApp messages.
  - Documents and WhatsApp media were stored as local files or base64 mock URIs rather than persistent cloud storage in Google Drive.
- **Applied Solution**:
  1. Expanded `src/lib/services/googleDriveBackup.ts` to export all 14 operational tables into dedicated CSVs and a master snapshot `GoCab_Master_Snapshot_Latest.json`.
  2. Implemented chunked webhook delivery via the user's Google Apps Script web app running under personal quota (15 GB).
  3. Integrated `uploadMediaToGoogleDrive()` for document uploads (`/api/upload-document`) and WhatsApp media (`/api/whatsapp/media/upload`), plus a streaming proxy (`/api/drive/media/[id]`).
  4. Built disaster recovery rehydration engine (`restoreDatabaseFromGoogleDrive()` and `{ action: "restore-from-drive" }` endpoint in `/api/backup`).
  5. Added continuous replication hook in `touchSyncState()` in `src/lib/sync.ts` and disaster recovery button in `SettingsView.tsx`.
- **Anti-Regression Guardrail**:
  - Department 8 in `full-diagnostic-check.ts` now automatically validates the presence and wiring of the Google Drive Twin Backend, media streaming proxy, and disaster recovery endpoints.

---

### MEM-2026-11-03-006: Bulk Balance Spreadsheet Upload Timeout & Connection Error
- **Date**: 2026-11-03
- **Layer**: Backend API / Database Batch Operations / Collections Reconciliation
- **Symptom**:
  When uploading the morning/evening fleet Excel spreadsheet (`export-6939-drivers.xlsx`, ~82 rows) in `BalanceReconciliationModal`, the UI displayed a red toast error: `"Erreur de connexion au serveur."`
- **Root Cause**:
  1. **N+1 Sequential Network Queries**: In `/api/collections/upload-balance`, each spreadsheet row executed 2 to 4 separate sequential queries to the cloud database (`await prisma.paymentLedger.update/create` and `await prisma.driverProfile.update`). For 82 rows, this generated 164+ queries over HTTP to AWS Turso cloud, taking 39 to 50+ seconds.
  2. **Vercel Serverless Function Timeout (504)**: Vercel serverless function limits terminated the request with a 504 Gateway Timeout HTML page.
  3. **JSON Parse Crash in Frontend**: In `BalanceReconciliationModal.tsx`, `res.json()` failed when parsing Vercel's 504 HTML response, throwing a SyntaxError caught by the generic catch block (`"Erreur de connexion au serveur."`).
  4. **Synchronous Cloud Push on Every Write**: In `src/lib/prisma.ts`, `wrapModelDelegate` had an awaited `pushSqliteSnapshotNow()` on every individual write, amplifying write latency.
- **Applied Solution**:
  1. Replaced the sequential per-row DB writes with in-memory collection and ultra-fast batch operations:
     - 1 bulk `deleteMany` query for target-date ledgers.
     - Batch `prisma.paymentLedger.createMany` in chunks of 50.
     - Batch `DriverProfile` update using parameterized raw SQL `CASE ... WHEN ...` in chunks of 50.
     - Total DB writes reduced from 164 queries down to 5 queries (~266 ms total execution time, 36x faster!).
  2. Removed blocking `await pushSqliteSnapshotNow()` from individual write methods in `src/lib/prisma.ts`.
  3. Added safe response handling in `BalanceReconciliationModal.tsx` to display specific timeout/server error messages if non-JSON responses occur.
- **Anti-Regression Guardrail**:
  - Never execute sequential `await prisma...` queries inside spreadsheet row iteration loops. Always accumulate rows in memory and execute batch `createMany` or chunked raw SQL.

---

### MEM-2026-11-03-007: Bulk Lead Ingestion & Temporal Call Allocation (133 Yesterday + 40 Today for Kaoutar)
- **Date**: 2026-11-03
- **Layer**: Database Persistence & Leads Pipeline Architecture
- **Symptom**: User needed 173 leads from a multi-page operational tracking spreadsheet ingested into the CRM: the first 133 allocated to yesterday's calls (2026-11-02) for agent Kaoutar, the remaining 40 to today's calls (2026-11-03), and all "Training fixed" prospects moved directly into the Training Pipeline with scheduled dates and cities.
- **Root Cause**: Operational call quotas and daily performance KPIs require precise temporal attribution (`status_changed_at` matching specific UTC/local Moroccan day boundaries) and dedicated activity log creation (`LeadActivityLog`) so the Leads Scorecard, conversion metrics, and daily performance scorecards reflect real agent output without discrepancies.
- **Applied Solution**:
  1. Ingested all 173 leads with full phone number sanitization (+212 / national Moroccan format) and exact status mapping.
  2. Set `status_changed_at = 2026-11-02T15:00:00.000Z` and `handled_by = 'Kaoutar'` for the first 133 leads (39 Training fixed, 47 Not interested, 40 NRP 1, 4 Wrong number, 3 To Recall).
  3. Set `status_changed_at = 2026-11-03T11:00:00.000Z` and `handled_by = 'Kaoutar'` for the remaining 40 leads (14 Training fixed, 12 NRP 1, 11 Not interested, 3 Wrong number).
  4. Moved all 53 Training Fixed leads to `board_column = 'TRAINING_PIPELINE'` with `training_status = 'Scheduled'`, their target training date (`reminder_date`), and target Moroccan city.
  5. Populated 226 `LeadActivityLog` entries for full traceability and auditability.
- **Anti-Regression Guardrail**:
  - LeadsScorecard relies on `status_changed_at`, `board_column !== 'NEW_LEADS'`, and `brand_status === 'Training fixed' | board_column === 'BRAND_PRE_FILTER'`. Training Pipeline relies on `reminder_date` for daily session filters. All batch import scripts must populate both fields accurately.

---

### MEM-2026-11-03-008: Training Fixed Pipeline Invariance & Stale Override Elimination
- **Date**: 2026-11-03
- **Layer**: Frontend State & Backend Pipeline Validation
- **Symptom**: A lead set to "Training fixed" (e.g. Yassine Dhouib) still displayed inside the "New Leads" column (`NEW_LEADS`) on client devices.
- **Root Cause**:
  1. **Stale Client Override Collision**: In `KanbanBoard.tsx`, `fetchLeads()` merged local overrides (`gocab_lead_overrides`). When an override had `!override.serverUpdatedMs` or `board_column === 'NEW_LEADS'` from earlier intake, it crushed the authoritative server state (`TRAINING_PIPELINE`), keeping `board_column: "NEW_LEADS"` in memory while rendering "Training fixed" badges.
  2. **Unconstrained NEW_LEADS Column Filter**: `getLeadsByColumn("NEW_LEADS")` filtered solely on `l.board_column === "NEW_LEADS"`, lacking a guard against leads that already possess a `brand_status` or `training_status`.
  3. **Backend Pipeline Invariance Gap**: In `PATCH /api/leads/[id]`, if `body.brand_status === "Training fixed"` was transmitted without an explicit `board_column`, the backend did not strictly force `board_column = "TRAINING_PIPELINE"`.
- **Applied Solution**:
  1. In `KanbanBoard.tsx`: If server lead has advanced out of `NEW_LEADS` while override still has `NEW_LEADS`, immediately discard the stale override. If an override has `brand_status === "Training fixed"`, guarantee `board_column = "TRAINING_PIPELINE"`.
  2. Guarded `NEW_LEADS` column rendering with `!l.brand_status && (!l.training_status || l.training_status === "NEW_LEADS")` to mathematically prevent treated leads from appearing in intake.
  3. In `PATCH /api/leads/[id]`: Enforced pipeline invariance rule where `brand_status === "Training fixed"` strictly forces `board_column = "TRAINING_PIPELINE"` and `training_status = "Scheduled"`.
  4. In `LeadDrawer.tsx`: Defaulted `reminder_date` to today's date if `trainingDate` was not picked, ensuring scheduled training leads always appear on training calendar chips.
  5. Fixed existing database records and corrected name spelling to "Yassine Dhouib".
- **Anti-Regression Guardrail**:
  - `NEW_LEADS` column must strictly filter out any lead with non-null `brand_status`. Backend PATCH route must always enforce `board_column: "TRAINING_PIPELINE"` whenever `brand_status: "Training fixed"`.

---

### MEM-2026-11-03-009: SQLite Corrupt Disk Image Recovery & Balance Upload Resilience
- **Date**: 2026-11-03
- **Layer**: Database Persistence / Backend API / DevOps Container Synchronization
- **Symptom**:
  When uploading the morning driver balances Excel file (`export-6939-drivers.xlsx`) in the Collections modal, an error toast appeared:
  `Invalid prisma.$executeRawUnsafe() invocation: Raw query failed. Code: 11. Message: SQLITE_CORRUPT: database disk image is malformed`.
- **Root Cause**:
  1. On Vercel Serverless containers, `dev.db` operates in WAL mode (`PRAGMA journal_mode = WAL`), producing `-wal` and `-shm` sidecar files in `/tmp`. When a new deployment version booted or when a Postgres snapshot was decompressed and renamed into `/tmp/gocab-dev.db`, the existing `-wal` and `-shm` files remained in place.
  2. Because SQLite WAL headers store a 32-bit salt that must match the primary database file header, the mismatch caused SQLite to flag the database image as malformed (`Code 11: SQLITE_CORRUPT`) when executing raw write queries.
  3. `upload-balance/route.ts` executed batch updates directly via `prisma.$executeRawUnsafe` without retry or fallback to standard Prisma model updates.
- **Applied Solution**:
  1. In `src/lib/prisma.ts`: Updated `resolveFallbackSqlitePath` to unlink stale `-wal` and `-shm` files before copying fresh `dev.db`.
  2. In `src/lib/sqliteCloudSync.ts`: Updated `pullSqliteSnapshotIfNewer` to unlink stale `-wal` and `-shm` files before renaming incoming snapshot data into `sqlitePath`.
  3. In `src/lib/prisma.ts`: Implemented `isSqliteCorruptError(err)`, `recoverCorruptDatabase()`, and `executeWithCorruptRecovery(fn)`. Any query encountering `SQLITE_CORRUPT` automatically purges corrupted files from `/tmp`, copies a pristine replica of `dev.db`, recreates the LibSQL Prisma adapter, and transparently retries the query without user error.
  4. In `src/app/api/collections/upload-balance/route.ts`: Deduplicated `pendingDriverUpdates` by driver id, sanitized arithmetic expressions, and wrapped `$executeRawUnsafe` in a `try/catch` with an automatic fallback to `prisma.driverProfile.update`.
- **Anti-Regression Guardrail**:
  - Never replace or overwrite an SQLite `.db` file in WAL mode without first removing its `-wal` and `-shm` files.
  - All raw SQL queries in failover mode must be protected by `executeWithCorruptRecovery` and fall back to Prisma model delegates if execution fails.

---

### MEM-2026-11-03-010: Acquisition Counter Stability & Scorecard Metric Shrinkage Fix
- **Date**: 2026-11-03
- **Layer**: Frontend UI | Backend API | Database Persistence
- **Symptom**: User observed the Acquisition scorecard numbers shrinking from 42 calls & 17 fixed down to 41 calls & 15 fixed, whereas Kaoutar's actual operational performance was 48 calls and 18 training fixed.
- **Root Cause**:
  1. The original sheet transcription in `import-kaoutar-leads.ts` had only captured 40 rows for today, missing 7 leads (and 3 training fixed).
  2. In `PATCH /api/leads/[id]/route.ts`, downstream onboarding operations in Formation (e.g., ticking "Appel confirmation présence" or advancing candidates through the training funnel) were mutating `status_changed_at = new Date()`, shifting attribution dates.
  3. In `LeadsScorecard.tsx` and `KanbanBoard.tsx`, candidates progressing to `Attended`, `Pending`, or `VEHICLE_ASSIGNMENT` were filtered out if their `training_status` was no longer `"Scheduled"`.
- **Applied Solution**:
  1. Reconciled database with the full 48 calls and 18 training fixed for 2026-11-03, and 133 calls for 2026-11-02.
  2. In `PATCH /api/leads/[id]`, protected `status_changed_at` from being modified during downstream formation and vehicle updates.
  3. In `LeadsScorecard.tsx` and `KanbanBoard.tsx`, expanded counting logic to ensure leads graduating through `TRAINING_PIPELINE` or `VEHICLE_ASSIGNMENT` are permanently credited to the initial acquisition qualification date.
- **Anti-Regression Guardrail**:
  - Downstream onboarding updates (`presence_confirmed`, `training_status`, `notes`, `KYC`) must never alter `status_changed_at`.
  - Acquisition training fixed conversions are cumulative and invariant to subsequent training attendance.

---

### MEM-2026-11-13-011: Third-Party Partner Referral Program & 150 MAD Commission Tracking (Zakaria)
- **Date**: 2026-11-13
- **Layer**: Full-Stack Architecture (Database, Backend Service, REST APIs, CRM UI, External Portal)
- **Symptom**:
  GoCab engaged a third-party introducer (Zakaria) who refers driver candidates to take a car or deposit a preorder, with a guaranteed commission of 150 MAD per converted driver. The CRM needed an internal tagging mechanism, an external dedicated portal for Zakaria to submit leads and track conversions in real-time, and zero latency between CRM agent onboarding confirmations and Zakaria's commission ledger.
- **Root Cause / Architecture Need**:
  1. Leads schema lacked explicit `referrer_name` and `referrer_phone` columns.
  2. No unified service existed to evaluate partner commission rules idempotently (driver takes car via `VEHICLE_ASSIGNMENT` / `Assign vehicle` OR deposits preorder via `Preorder` / `preorder_amount > 0`).
  3. External partners required an isolated, branded, mobile-first dashboard without exposing full CRM administrative controls.
- **Applied Solution**:
  1. Updated `prisma/schema.prisma` adding `referrer_name` and `referrer_phone` to `model Lead`, synced schema via Turso migration.
  2. Built `src/lib/services/partnerCommissionService.ts` containing `evaluateLeadCommission` and `getPartnerSummary` enforcing strict non-double-counting 150 MAD rules.
  3. Created REST APIs `GET /api/partners/[slug]`, `POST /api/partners/[slug]/leads`, and updated `PATCH /api/leads/[id]`.
  4. Built mobile-first partner portal at `/partenaire/[slug]` and `/zakaria` featuring KPI summary cards, Moroccan phone formatting, live filterable driver ledger, and WhatsApp quick-help.
  5. Enhanced internal CRM with "Apporteur - Zakaria" source tag, Kanban badges (`🤝 Zakaria 150 DH` / `+150 DH Validé ✓`), and dynamic drawer commission cards.
- **Anti-Regression Guardrail**:
  - Commission logic is tested via `tests/partner-commission.test.ts`. Double-counting is prohibited: a candidate depositing a preorder and subsequently taking a vehicle earns exactly 150 MAD.
  - Non-destructive idempotent GET routes standard strictly enforced across all partner endpoints.

---

### MEM-2026-11-16-012: Fleet Vehicle Spreadsheet Bulk Upload 504 Gateway Timeout Elimination
- **Date**: 2026-11-16
- **Layer**: Backend API / Database Batch Operations / Fleet Management
- **Symptom**:
  When uploading the vehicle fleet spreadsheet (`export-7492-vehicles.xlsx`, 12.3 KB) in the Vehicle Fleet modal (`VehicleCSVUploader.tsx`), the request failed with a red toast:
  `❌ Délai d'attente serveur dépassé (timeout 504). L'importation prend trop de temps.`
- **Root Cause**:
  1. **N+1 Sequential Network Latency to Remote Database**: In `POST /api/upload-vehicles`, spreadsheet row iteration executed multiple individual Prisma queries (`prisma.vehicle.create/update`, `prisma.driverProfile.updateMany/update`, `prisma.maintenanceTicket.create/update`, `prisma.accidentClaim.deleteMany/update/create`) inside small concurrent chunks of 8. For a ~100–180 vehicle spreadsheet, this triggered 400–800 individual HTTP queries over the internet between Vercel (`cdg1` Paris) and Turso Cloud (`aws-ap-south-1` Mumbai, ~120-140ms per roundtrip), taking 60–90+ seconds and exceeding Vercel's serverless function timeout.
  2. **Sequential Post-Upload Reconciliation**: `reconcileDriverVehicleAssignments()` executed sequential updates per duplicate driver record inside a loop, compounding the execution delay.
  3. **Vercel Config Glob**: `vercel.json` specified `"src/app/api/**/*"`, needing explicit coverage for `"api/**/*"` in Next.js App Router deployments.
- **Applied Solution**:
  1. Refactored `src/app/api/upload-vehicles/route.ts` into a 2-phase architecture:
     - **Phase 1 (In-Memory Resolution)**: All existing vehicles, drivers, open tickets, and claims are pre-fetched once in 4 queries. All spreadsheet rows are normalized, mapped, and reconciled in memory into dedicated mutation sets.
     - **Phase 2 (Atomic Grouped Batch Execution)**: Replaced sequential per-row writes with bulk `prisma.vehicle.createMany`, `prisma.driverProfile.createMany`, `prisma.maintenanceTicket.createMany`, `prisma.accidentClaim.createMany`, and chunked transactional `prisma.$transaction(...)` batches of 40 updates. Reduced database network calls from 600+ down to ~15 total roundtrips (~1.5s total execution time, >35x faster).
  2. Refactored `reconcileDriverVehicleAssignments` in `src/lib/services/driverVehicleReconciliation.ts` to collect operations in memory and execute via chunked `$transaction`, finishing in ~100ms.
  3. Added `"api/**/*"` functions config in `vercel.json` with `maxDuration: 60`.
  4. Created automated performance test `tests/bulk-vehicle-upload-speed.test.ts` verifying bulk operations and reconciliation finish in <200ms.
- **Anti-Regression Guardrail**:
  - Never execute individual `prisma.<model>.update` or `prisma.<model>.create` inside spreadsheet row iteration loops. Always accumulate rows in memory and execute batch `createMany` or chunked `prisma.$transaction`.

---

### MEM-2026-11-16-013: Google Sheet MG4 Leads Bulk Ingestion & 4.5MB Payload Optimization
- **Date**: 2026-11-16
- **Layer**: Database Persistence / Backend API Serialization / Frontend CRM Kanban
- **Symptom**:
  User reported they could not find leads from their Google Sheet (`Copy of GOCAB - Leads - Campagne MG4 - Septembre 2026`, gid=1470793392) in the CRM and requested them to be placed as new leads.
- **Root Cause**:
  1. **Source Labeling Disconnect**: The leads were present in the database but tagged with the generic source `"Google Sheets Import"` from an earlier sync on Nov 12, without distinguishing them as the MG4 campaign. 226 leads had also been moved to other stages during operations.
  2. **Vercel 4.5 MB Serverless Payload Limit Exceeded**: Over 5,900 leads with full nested objects produced a `GET /api/leads` payload of **4.91 MB**, which breached Vercel's hard 4.5 MB limit for serverless functions, causing network truncation and failed leads rendering.
  3. **Kanban Slice Limit**: `KanbanBoard.tsx` clamped the `NEW_LEADS` column to `targetBatchCount` (15-45 leads) sorted by timestamp, meaning older import timestamps were sliced off and not visible without a direct phone search.
  4. **Turso Cloud Local Env Isolation**: Running CLI scripts without `--env-file=.env.local` left `TURSO_DATABASE_URL` undefined, falling back to local `dev.db` rather than remote Turso Cloud where Vercel production queries live.
- **Applied Solution**:
  1. Enhanced `src/lib/prisma.ts` with auto `.env.local` discovery so CLI scripts and test runners automatically target the authoritative Turso Cloud database.
  2. Synchronized all 2,807 unique valid leads directly into Turso Cloud:
     - Tagged all 2,807 leads with `campaign_source = "Campagne MG4 - Septembre 2026"`.
     - Reset 2,805 leads to `board_column = "NEW_LEADS"` and touched `updated_at` so they immediately surface in the operational queue.
     - Strictly preserved active vehicle assignment contracts in `VEHICLE_ASSIGNMENT` (Fayçal Waray on `39457-Y-6` and Azzdine Kaddi on `WW028107`).
  3. Compacted `GET /api/leads` serialization:
     - Excluded archived leads (`is_archived: false`).
     - Omitted null, undefined, and default `false` boolean fields from the JSON wire representation.
     - Slashed payload from 4.91 MB down to 1.95 MB (>60% reduction), safely below Vercel's 4.5 MB threshold.
  4. Added interactive Campaign Source filter in `KanbanBoard.tsx`:
     - Added dropdown filter (`🏷️ Campagne MG4 - Septembre 2026`, `Google Sheets Import`, etc.).
     - Unclamped `NEW_LEADS` rendering when filtering by source so agents can scroll through all campaign leads seamlessly.
- **Anti-Regression Guardrail**:
  - `src/lib/prisma.ts` auto-loads `.env.local` to prevent local/remote database split-brain during script executions.
  - Remote database transactions over high-latency links must specify `{ timeout: 30000 }` and batch in chunks of <= 20.

---

### MEM-2026-11-16-014: Full Russian (RU) Localization & Vercel Function Glob Pattern Repair
- **Date**: 2026-11-16
- **Layer**: Frontend UI / Internationalization (i18n) / DevOps Infrastructure
- **Symptom**:
  User requested adding Russian language translation (`RU`) when agents click on it. Concurrently, Vercel deployments failed with `The pattern "api/**/*" defined in functions doesn't match any Serverless Functions.`
- **Root Cause**:
  1. `LanguageContext.tsx` only supported `"en" | "fr" | "ar"` without Russian vocabulary.
  2. `KanbanColumn.tsx` had static English column labels rather than reactive localized column headings.
  3. `vercel.json` included both `"api/**/*"` and `"src/app/api/**/*"`; Vercel throws an `unused_function` deployment error if any pattern in `functions` matches 0 files.
- **Applied Solution**:
  1. Added `"ru"` to `type Language = "en" | "fr" | "ar" | "ru"` in `LanguageContext.tsx` with complete business-grade Russian dictionary translations for all navigation tabs, metrics, financial ledger, and department goals.
  2. Added `🇷🇺 RU` button to the language switcher in `KanbanBoard.tsx`.
  3. Added dynamic `COLUMN_LABELS_BY_LANG` in `KanbanColumn.tsx` so all Kanban stage headers translate to Russian (e.g., `Новые лиды`, `Обучение назначено`, `Выдача авто`, etc.).
  4. Localized modals (`AddLeadModal.tsx`), search feedback, and action buttons for Russian.
  5. Cleaned up `vercel.json` removing the unused `"api/**/*"` pattern, restoring instant green builds on Vercel.
- **Anti-Regression Guardrail**:
  - Never add non-existent directory globs to `functions` in `vercel.json`.
  - All new UI components must pull text from `useLanguage().t` or respect the active language state.

---

### MEM-2026-11-16-015: Zakaria Onboarding Workflow, Filter Cleanup & Real-Time Partner Commission Sync
- **Date**: 2026-11-16
- **Layer**: Full-Stack / Onboarding Operations / Partner Commissions / UI-Sync
- **Symptom**:
  1. Cluttered campaign sources dropdown in the top toolbar was obsolete and confusing for agents.
  2. The onboarding agent lacked a dedicated portal view to quickly review candidates referred by Zakaria (partner/apporteur), validate their physical arrival/presence at the GoCab headquarters, and approve their vehicle assignment or preorder deposit.
  3. Zakaria needed real-time visibility into who showed up (`👤 Présents au siège`) and confirmed commissions (+150 DH) on his fintech mobile dashboard.
- **Root Cause**:
  1. The campaign source filter in `KanbanBoard.tsx` was displayed prominently on the board toolbar instead of isolating partner-specific workflows.
  2. Partner commission logic previously evaluated only binary conversion without tracking the intermediate physical presence (`presenceConfirmed`) step.
- **Applied Solution**:
  1. Removed `filterSource` / `campaignSources` dropdown and its state from `KanbanBoard.tsx`.
  2. Implemented `ZakariaOnboardingView.tsx` with dedicated KPI summary cards (Total Transmis, Chauffeurs Présents, Commissions Validées, Total Dû en MAD), search & filter tabs, and 1-click action triggers (`Valider Présence`, `Prend Véhicule (+150 DH)`, `Précommande (+150 DH)`, `Refus / Absent`).
  3. Added `zakaria-onboarding` navigation tab to `KanbanBoard.tsx` for `ONBOARDING_SPECIALIST`, `LEAD_ACQUISITION_JR`, `OPS_MANAGER`, and `ADMIN`.
  4. Added `/onboarding/zakaria` direct route redirecting seamlessly to the dedicated onboarding view.
  5. Updated `partnerCommissionService.ts` and `src/app/partenaire/[slug]/page.tsx` with `showedUpLeads` metrics, `👤 Présent au siège` badge, and presence filtering so Zakaria sees both shown-up drivers and confirmed 150 DH commissions instantly.
- **Anti-Regression Guardrail**:
  - Non-double-counting rule is strictly enforced (maximum 150 DH per driver even if both preorder and vehicle assigned).
  - All actions on leads trigger LiveSync `touchSyncState("leads")` so Zakaria and agents see live updates without manual refresh.

---

### MEM-2026-11-17-016: Fleet Performance Vehicle Portfolio Anchoring & Full Fleet Refresh
- **Date**: 2026-11-17
- **Layer**: Full-Stack / Fleet Performance / Database Persistence / Business Logic
- **Symptom**:
  1. Fleet performance portfolio assignment was previously tied to individual drivers (`d.manager`), which meant that whenever a driver switched vehicles, was unassigned, or changed shifts, the portfolio metrics could drift or misattribute cars.
  2. The user required fleet performance agents to have **vehicles assigned instead of drivers** (irrespective of who drives or switches to the car): all vehicles with manager `Mehdi El yattouti` in the Excel spreadsheet must be assigned to Mehdi in the CRM (40 vehicles), and all others to Mohamed Aziz (62 vehicles).
  3. The entire fleet needed a full refresh based on the provided 102-vehicle spreadsheet (`export-7545-vehicles.xlsx` / CSV).
- **Root Cause**:
  1. `resolveDriverFleetManager` and `GET /api/collections/driver-daily` fell back to `d.manager` on driver profiles instead of enforcing the vehicle as the single source of truth.
  2. Hardcoded UI counts (`26` and `68`) lingered in `FleetPerformanceView.tsx` from an earlier legacy snapshot.
  3. Two duplicate temporary WW records (`WW964985` and `WW990522`) existed in the database sharing VINs with permanent Y-plate vehicles (`39445-Y-6` and `40844-Y-6`), inflating the total DB count to 104 instead of 102.
  4. Updating `DriverProfile.assignedVehicleId` collided with SQLite unique constraints when reassigned without clearing previous assignments.
- **Applied Solution**:
  1. **Master Portfolio Engine (`src/lib/fleet-managers.ts`)**:
     - Updated `MEHDI_VEHICLE_PLATES` with the 40 primary plates assigned to Mehdi from the spreadsheet plus normalized registration aliases.
     - Updated `resolveDriverFleetManager`: checks `driver.vehicle.plate_number` through `isMehdiPlate(plate)` before falling back to unassigned driver defaults.
  2. **API & UI Alignment**:
     - Updated `src/app/api/collections/driver-daily/route.ts` to derive driver manager strictly from the assigned vehicle (`isMehdiVehicle = isMehdiPlate(resolvedVehicle?.plate_number)`).
     - Updated `src/app/api/upload-vehicles/route.ts` to automatically assign supervisor and collector to Mehdi or Aziz based on the vehicle plate.
     - Updated `FleetPerformanceView.tsx` and `FleetView.tsx` to render dynamic portfolio counts (`portfolios?.mehdi?.vehicleCount || 40` and `portfolios?.aziz?.vehicleCount || 62`) instead of hardcoded numbers.
  3. **Database Fleet Refresh**:
     - Removed obsolete duplicate temporary WW records sharing VINs with registered vehicles.
     - Synchronized all 102 vehicles with exact status, duration, VIN, brand, and driver profile associations.
     - Flushed changes via `flushDatabaseSync()`.
     - Verified final counts in DB: exactly 102 total vehicles (40 Mehdi, 62 Aziz).
- **Anti-Regression Guardrail**:
  - Always resolve portfolio attribution via `isMehdiPlate(vehicle.plate_number)` rather than mutable driver attributes.
  - When reassigning `DriverProfile.assignedVehicleId`, always null out prior assignments first to satisfy the `@unique` constraint.

---

### MEM-2026-11-17-017: Partner Lead Submission Duplicate Check Cancellation & Onboarding Deferred Validation
- **Date**: 2026-11-17
- **Layer**: Full-Stack / Partner API / Onboarding Operations / Database Integrity
- **Symptom**:
  When Zakaria (or an external partner) attempted to transmit a driver candidate (e.g. Mouad Koudia, `0645398932`), the submission was blocked with a 409 conflict error toast: `"Ce chauffeur (+212645398932) existe déjà dans la base GoCab."`. The partner was completely prevented from registering referred candidates who previously existed in past marketing campaigns (e.g. `CSV1`).
- **Root Cause**:
  `POST /api/partners/[slug]/leads` strictly enforced a pre-insertion uniqueness query `prisma.lead.findUnique({ where: { sanitized_phone } })` and aborted with HTTP 409 if any record existed in `dev.db`.
- **Applied Solution**:
  1. Cancelled the blocking duplicate check in `src/app/api/partners/[slug]/leads/route.ts`.
  2. Accepted arbitrary name and phone inputs, sanitizing phone numbers gracefully.
  3. When an existing lead is found, it is updated and reactivated under the partner's referral portfolio (`referrer_name = partnerName`, `campaign_source = 'Apporteur - ' + partnerName`, `board_column = 'NEW_LEADS'`), preserving previous notes with an onboarding audit tag: `[⚠️ Vérif Onboarding: Ce numéro existait déjà en base GoCab...]`.
  4. Added `wasExistingInDb` flag in `partnerCommissionService.ts` and rendered an informative badge (`⚠️ Déjà en base GoCab (À vérifier)`) in `ZakariaOnboardingView.tsx` so the internal onboarding agent performs the verification and eligibility check later.
  5. Added unit test suite in `tests/partner-commission.test.ts` verifying duplicate lead submission succeeds with HTTP 200 and flags `wasExistingInDb`.
- **Anti-Regression Guardrail**:
  - External partner portals must never block referrals due to internal CRM history.
  - Verification of duplicate status and physical presence remains the responsibility of the onboarding agent in the CRM.

---

### MEM-2026-11-17-018: Lead Deletion Capability in Partner Portal & Onboarding View
- **Date**: 2026-11-17
- **Layer**: Full-Stack / Partner Portal / Onboarding View / REST API / Persistence
- **Symptom**:
  Users and partners (e.g. Zakaria on `/partenaire/zakaria` or onboarding specialists) had no mechanism to delete mistakenly submitted leads, duplicate records, or cancelled prospects from the fintech mobile interface or onboarding view.
- **Root Cause**:
  `DELETE /api/leads/[id]` was strictly guarded by `requireAuth()`, which is unreachable from public partner sessions. Additionally, neither the partner card components (`src/app/partenaire/[slug]/page.tsx`) nor the onboarding candidate cards (`ZakariaOnboardingView.tsx`) rendered a delete trigger.
- **Applied Solution**:
  1. Implemented `DELETE /api/partners/[slug]/leads` (supporting `?id=...` and body `{ id }`) and `DELETE /api/partners/[slug]/leads/[id]` with activity log cascading cleanup, `invalidateLeadsCache()`, `touchSyncState("leads")`, and cloud WAL synchronization (`flushDatabaseSync()`).
  2. Added one-click delete buttons (with `Trash2` icon and confirmation prompt) directly onto the driver cards across both HOME and ALL_LEADS tabs in the partner portal.
  3. Added "Supprimer" button inside the driver detail modal (`selectedLead`).
  4. Added permanent delete action button in `ZakariaOnboardingView.tsx` for onboarding agents.
  5. Added unit test in `tests/partner-commission.test.ts` verifying lead deletion and ledger removal.
- **Anti-Regression Guardrail**:
  - Always clean up orphaned `leadActivityLog` records when deleting a lead.
  - Delete actions must always call `touchSyncState("leads")` and `flushDatabaseSync()`.

---

### MEM-2026-11-20-019: DriverProfile createMany `created_at` Schema Mismatch & Weekly Autonomous CTO Audit
- **Date**: 2026-11-20
- **Layer**: Backend API / Prisma Schema / CTO Squad Automation
- **Symptom**:
  When importing a fleet spreadsheet (`export-7690-vehicles.xlsx`) containing new drivers (e.g. `LAMSADAK SAID`), `POST /api/upload-vehicles` failed with:
  `Invalid prisma.driverProfile.createMany() invocation: Unknown argument created_at. Available options are marked with ?.`
- **Root Cause**:
  1. `model DriverProfile` in `prisma/schema.prisma` does NOT have `created_at` or `updated_at` columns.
  2. In `src/app/api/upload-vehicles/route.ts`, `newDriversToCreate` was typed as `any[]`, bypassing TypeScript type checking when `created_at: new Date()` and `updated_at: new Date()` were added to `newDriver`.
- **Applied Solution**:
  1. Removed `created_at` and `updated_at` from `newDriver` in `src/app/api/upload-vehicles/route.ts` and strongly typed `newDriversToCreate` as `Prisma.DriverProfileCreateManyInput[]`.
  2. Enhanced `.agents/skills/cto-engineering-squad/scripts/audit-crm-workflows.ts` (Step 6) to parse `prisma/schema.prisma` and flag any untyped `any[]` passed to `prisma.*.createMany()` as well as invalid `created_at` fields on `DriverProfile`, with automatic Dev Agent role routing.
  3. Added automated weekly CTO Squad check (`0 8 * * 1`, Mondays 08:00 UTC) via `.github/workflows/cto-weekly-audit.yml` and an autonomous daemon schedule so the appropriate Dev Agent audits the entire codebase once per week without user intervention.
- **Anti-Regression Guardrail**:
  - Never type Prisma bulk insert arrays as `any[]`; always use `Prisma.<Model>CreateManyInput[]`.
  - Weekly CTO Squad audit runs `tsc --noEmit` + `audit-crm-workflows.ts` automatically every Monday.

### `MEM-2026-11-23-020` Autonomous Executive Operations Watchdog Agent & 3h SLA Schedule
- **Date**: 2026-11-23
- **Department / Module**: `Operations`, `Flotte`, `Collection`, `DevOps`
- **Owner**: CTO Engineering Squad (`executive-watchdog`)
- **Summary**: Added an autonomous Executive Operations Watchdog (`scripts/executive-watchdog.ts`, subagent `executive-watchdog`, and `IsDaemon: true` cron `30 */3 * * *`) to monitor SLA timeliness and execution efficiency across all repetitive GoCab CRM tasks (Vehicles 3h sync, Morning 9AM & Evening 11PM Mon-Sat collections, Cloud WAL/LiveSync, and Weekly CTO Audit).
- **Files Changed**:
  - `scripts/executive-watchdog.ts`
  - `.agents/skills/cto-engineering-squad/SKILL.md`
  - `.agents/skills/cto-engineering-squad/MEMORY.md`
- **Verification**:
  - `node --import tsx scripts/executive-watchdog.ts`: Passed (`HEALTHY`, 0 overdue/error; Vehicles `102 vehicles · 0.6h ago`, Morning `83 morning records today`, Cloud WAL `ACTIVE`).
  - `npx tsc --noEmit`: 0 errors.

### `MEM-2026-11-25-021` Missed Collection Recovery SOP via Fleet Transactions
- **Date**: 2026-11-25
- **Department / Module**: `Collection`, `Operations`, `Executive Watchdog`
- **Owner**: CTO Engineering Squad (`executive-watchdog`)
- **Summary**: Added `scripts/sync-transactions-recovery.ts` and upgraded `scripts/executive-watchdog.ts` to automatically detect any missed past workday (5-day lookback) where `morningBalance` exists without `eveningBalance`, and recover that exact date from `https://fleet.gocab.io/finances/transactions` (`cashin` only, strictly matched to that date's active fleet roster, excluding new-driver bail/onboarding deposits and P2P adjustments).
- **Files Changed**:
  - `scripts/sync-transactions-recovery.ts`
  - `scripts/executive-watchdog.ts`
  - `.agents/skills/cto-engineering-squad/SKILL.md`
  - `.agents/skills/cto-engineering-squad/MEMORY.md`
- **Verification**:
  - Backfilled `2026-11-24`: `82` active fleet drivers, `26` paid, `17,650 MAD` collected (`8,600 MAD` new-driver deposits & `1,037 MAD` P2P adjustments excluded).
  - `node --import tsx scripts/executive-watchdog.ts`: `HEALTHY` (`0` missed days in 5d).
  - `npx tsc --noEmit`: 0 errors.

### `MEM-2026-12-01-022` CRM-Wide Page Load Acceleration & Base64 Blob Streaming Architecture
- **Date**: 2026-12-01
- **Layer**: Full-Stack (Database Indexes, Backend API Projections & Caching, Frontend Code-Splitting & Kanban Windowing)
- **Symptom**: Agents experienced multi-second delays when switching tabs or loading page content across GoCab CRM (`Mon Espace`, `KPI Analytics`, `Prospects`, `Encaissements`, `Support`, `Terrain`, `Assurance`, `Tableau de Bord Exécutif`).
- **Root Cause**:
  1. `AccidentClaim.documents` stored **37.8 MB** of inline base64 PDFs/images (`3,279ms` Turso scan), which was fetched un-omitted inside `/api/accidents`, `/api/kpis/performance`, `/api/tickets`, and `/api/field-tasks`.
  2. `RepairReminder.photos` stored **6.6 MB** of inline base64 photos (`2,595ms` Turso scan), and `Vehicle.documents` stored multi-MB base64 blobs still included inside `/api/collections/driver-daily`, `/api/reports/financial`, `/api/inspections`, `/api/drivers/[id]`, and `/api/whatsapp/conversations`.
  3. `KanbanBoard.tsx` polled `/api/whatsapp/conversations?filter=UNREAD` every 12s, triggering full-table `LIKE` scans across 6,060 leads + 830 conversations + `Vehicle.documents`, and blocked the entire UI behind a full-screen `Loading leads…` spinner while eagerly bundling all 16 modules and mounting 3,400+ `@dnd-kit/sortable` cards in `NEW_LEADS`.
- **Applied Solution**:
  1. Added on-demand binary streaming endpoints (`/api/accidents/[id]/documents/[docId]` and `/api/insurance/repair-reminders/[id]/photos/[photoId]`) with `Cache-Control: private, max-age=86400, immutable` and omitted `documents` / `photos` across all list/KPI/ticket/collection/report routes using SQLite `json_each` metadata projections.
  2. Added fast-path `/api/whatsapp/conversations?summary=unread` (`~40ms`, 50 bytes) and sync-aware server-side caches on `/api/leads`, `/api/kpis/performance`, `/api/collections/driver-daily`, `/api/reports/financial`, and `/api/drivers`.
  3. Created composite & range indexes on Turso (`Lead(is_archived, updated_at)`, `Lead(status_changed_at)`, `PaymentLedger(paymentDate)`).
  4. Converted secondary views & modals in `KanbanBoard.tsx` to `next/dynamic`, removed the full-screen `Loading leads…` gate, added SWR `sessionStorage` hydration on `AgentPersonalPageView.tsx`, and added 60-card progressive scroll windowing in `KanbanColumn.tsx`.
- **Anti-Regression Guardrail**:
  - Never query `Vehicle`, `AccidentClaim`, or `RepairReminder` list endpoints without `omit: { documents: true }` / `omit: { photos: true }` or explicit `select`.
  - Never block non-Kanban pages on `GET /api/leads` completion.

### `MEM-2026-12-04-023` Centralized Facturation & Dépenses Hub & Isolated Attachment Streaming
- **Date**: 2026-12-04
- **Layer**: Full-Stack (Prisma Schema, Backend API, Cross-CRM Sync Hooks, Obsidian & Acid-Lime UI)
- **Summary**: Built the centralized **Facturation & Dépenses (`invoices`)** module (`InvoicesHubView.tsx` + `VehicleInvoiceDrawer.tsx` + `/api/invoices` + `/api/invoices/[id]` + `/api/invoices/[id]/file`), uniting every uploaded CRM invoice (`VehicleExpense`, `AccidentClaim` `FACTURE`/`DEVIS`, `Vehicle` `REPARATION` docs, and direct agent uploads) into one searchable ledger with category analytics (`Assurance`, `Réparation`, `Lavage`, `Vidange`, `Pneus`, `Fourrière`, `Remorquage`, `Administratif`, `Autre`), a click-any-vehicle upload deck (102 active vehicles), and Finance/Direction payment validation (`UNPAID` / `PAID` / `REJECTED`).
- **Applied Solution**:
  1. Isolated base64 binary storage inside `InvoiceAttachment` (`1:1` relation) so `GET /api/invoices` list queries stay compact and fast, streaming files on demand via `GET /api/invoices/[id]/file` (with fallback streaming for backfilled `ACCIDENT_CLAIM` and `VEHICLE_DOC` records).
  2. Ran idempotent migration & zero-blob `json_each` backfill (`scripts/migrate-and-backfill-invoices.ts`), importing `76` existing CRM records (`60` expenses, `14` claim invoices/devis, `2` vehicle repair docs).
  3. Added non-blocking auto-sync hooks (`syncExternalFactureToInvoice`) inside `src/app/api/accidents/[id]/route.ts`, `src/app/api/expenses/route.ts`, and `src/app/api/vehicles/[id]/documents/route.ts`.
  4. Enforced server-side RBAC in `src/lib/invoice-constants.ts` and `/api/invoices/[id]` so payment validation (`PAID` / `REJECTED`) is restricted to `ADMIN`, `OPS_MANAGER`, and `FINANCE_OFFICER`, while external `ASSURANCE` remains isolated to `["insurance"]`.
- **Anti-Regression Guardrail**:
  - Never include `attachment: true` inside `GET /api/invoices` list queries; always project `file_url: "/api/invoices/<id>/file"` and stream lazily.
  - Keep `src/lib/invoice-constants.ts` free of server-only `@/lib/prisma` imports so client components can safely share categories and RBAC helpers.

### `MEM-2026-12-07-024` Strict PaymentLedger Bulk Insert Typing & Turso IPv4-First Batch Resilience
- **Date**: 2026-12-07
- **Layer**: Backend API / Database Connection / Weekly CTO Autonomous Audit
- **Symptom**:
  1. Weekly CTO audit (`audit-crm-workflows.ts`) flagged `pendingLedgers: any[]` passed to `prisma.paymentLedger.createMany()` in `src/app/api/collections/upload-balance/route.ts` without compile-time schema validation.
  2. Remote Turso syncs in `upload-balance/route.ts` previously experienced `P2039` (`SQLITE_BUSY` interactive hrana stream idle timeout) and `UND_ERR_CONNECT_TIMEOUT` (10s stalls on broken ISP NAT64 IPv6 routes before IPv4 fallback).
- **Root Cause**:
  1. Untyped `any[]` bypassed TypeScript `PaymentLedgerCreateManyInput` field checks.
  2. Interactive `prisma.$transaction(async (tx) => ...)` held an open remote stream between HTTP calls, and Node/undici's default `verbatim` DNS / happy-eyeballs auto-select stalled 10s on unreachable IPv6 `AAAA` endpoints for Turso.
- **Applied Solution**:
  1. Typed `pendingLedgers` as `Prisma.PaymentLedgerCreateManyInput[]` in `src/app/api/collections/upload-balance/route.ts` (`@prisma/client`).
  2. Replaced the interactive ledger swap transaction with a non-interactive single-batch `prisma.$transaction(ledgerOps)` array pipeline (`d7713a2`).
  3. Enforced `dns.setDefaultResultOrder("ipv4first")`, `net.setDefaultAutoSelectFamily(false)`, and 5-attempt exponential backoff (250ms–2000ms) in `src/lib/prisma.ts` (`0881cca`).
- **Anti-Regression Guardrail**:
  - Always type batch `createMany` arrays with explicit `Prisma.<Model>CreateManyInput[]` types and prefer non-interactive `prisma.$transaction([...ops])` array pipelines over interactive closures on remote Turso HTTP transport.

### `MEM-2026-12-10-025` Two-Phase Pre-Unlink for `DriverProfile.assignedVehicleId` Unique Constraint in Fleet Reconciliation
- **Date**: 2026-12-10
- **Layer**: Backend Service / Database Persistence / Fleet Sync
- **Symptom**:
  During `scripts/sync-fleet-xlsx.ts` / `reconcileDriverVehicleAssignments()`, `src/lib/services/driverVehicleReconciliation.ts:170` logged `PrismaClientKnownRequestError` (`P2039` / `SQLITE_CONSTRAINT: UNIQUE constraint failed: DriverProfile.assignedVehicleId`), causing the reconciliation batch transaction to fail when two distinct `DriverProfile` rows shared the same normalized name (`ALI AKBOUR` with `44192-Y-6` `"In garage"` and `39442-Y-6` `"Actif"`).
- **Root Cause**:
  1. `drivers.find(...)` picked a single arbitrary profile for a normalized driver name instead of scanning all matching profiles (`matchingDrivers`) after selecting `currentWorkingCar`.
  2. `prisma.driverProfile.update({ data: { assignedVehicleId: currentWorkingCar.id } })` ran without first clearing `assignedVehicleId` from any other `DriverProfile` pointing to `currentWorkingCar.id` or `olderHistoricalCars`.
- **Applied Solution**:
  1. Updated `src/lib/services/driverVehicleReconciliation.ts` to score against all `matchingDrivers`, select the canonical `driverProfile` aligned with `currentWorkingCar` post-sort, track `claimedVehicleIds`, and split mutations into two chunked transaction phases: **Phase 1 (`unlinkOps`)** clears stale `assignedVehicleId` links (`updateMany`) on other profiles and historical cars; **Phase 2 (`reconciliationOps`)** applies canonical vehicle/driver assignments.
  2. Typed batch arrays explicitly as `Prisma.PrismaPromise<unknown>[]`.
- **Anti-Regression Guardrail**:
  - Always release `@unique` `DriverProfile.assignedVehicleId` links in a prior phase before assigning `assignedVehicleId` to a canonical profile inside batched transactions.

### `MEM-2026-12-11-026` Cross-Driver CIN Lookup Guard Against Hijacked Portfolio Assignments
- **Date**: 2026-12-11
- **Layer**: Backend API (`POST /api/collections/upload-balance`) / Fleet Portfolio Assignment
- **Symptom**:
  Driver `BENKADOUR ABDELALI` (`+212679085034`, assigned in GoCab Console to Mehdi El Yattouti's vehicle `40843-Y-6`) kept disappearing from Mehdi El Yattouti's CRM list and appearing under Mohamed Aziz's `39445-Y-6` after every collection balance sync.
- **Root Cause**:
  1. In Turso DB, `BENKADOUR ABDELALI` (`b342ca2e`) erroneously held `MOHAMMED SAFIOUI`'s CIN (`B474158`), while `MOHAMMED SAFIOUI` (`adfeba8b`) still had an older phone (`+212660689188`) and synthetic CIN (`CIN-304039`).
  2. In `src/app/api/collections/upload-balance/route.ts`, `cinMap.get(rawCin)` matched without verifying name compatibility against the spreadsheet row, causing `MOHAMMED SAFIOUI`'s collection row (`+212699032608`, `B474158`, `39445-Y-6`) to match `BENKADOUR ABDELALI` and reassign him onto `39445-Y-6` (and write duplicate `2026-12-11` morning ledgers under `BENKADOUR ABDELALI`).
- **Applied Solution**:
  1. Added a name-compatibility check (`normalizeName` token/substring validation) on `cinMap.get(...)` fallback in `src/app/api/collections/upload-balance/route.ts` so a CIN collision with a different driver cannot hijack another driver's profile or vehicle.
  2. Repaired `BENKADOUR ABDELALI` (`HA71985`, `40843-Y-6`, Mehdi El Yattouti) and `MOHAMMED SAFIOUI` (`B474158`, `+212699032608`, `39445-Y-6`, Mohamed Aziz) in Turso DB while preserving all historical payment ledgers and accident claims.
- **Anti-Regression Guardrail**:
  - Never allow secondary identifier fallbacks (`cinMap`) in spreadsheet importers to bind rows whose normalized full name shares zero compatible tokens with the matched `DriverProfile`.

### `MEM-2026-12-28-027` [RESOLVED] Evening Collection & Transactions Sync Latency (`4m44s → ~57s`)
- **Date**: 2026-12-28 (Resolved 2026-12-29)
- **Layer**: Backend API (`POST /api/collections/upload-balance`) / CLI Sync Scripts (`scripts/sync-transactions-xlsx.ts`)
- **Symptom**:
  Scheduled 11:00 PM sync (`task-52414`, exit `0`, exact `+2,800 MAD` parity) took **`4m44s` (`284s`)**:
  - `sync-collection-xlsx.ts` (`102` rows): `~77s` — **17s over** `upload-balance/route.ts`'s `export const maxDuration = 60`. Also reported `totalMorningTargetMAD: 0` in `EVENING` mode.
  - `sync-transactions-xlsx.ts` (`532` matched driver-days): `~3m27s` (`207s`), rewriting `updatedCount: 531`.
- **Applied Solution (2026-12-29)**:
  1. `scripts/sync-transactions-xlsx.ts`: added field-equality diff check across `(expectedMAD, clearedMAD, calculatedDelta, eveningBalance, notes)` before queuing updates, switched to strongly typed `Prisma.PrismaPromise<unknown>[]` executed in chunked non-interactive `prisma.$transaction(chunk, { timeout: 25000 })` batches of `25` (with logged fallback), added `unchangedCount` to summary, and flushed `flushTouchSyncState()` before exit.
  2. `src/app/api/collections/upload-balance/route.ts`: moved `driverProfile`/`vehicle` sync writes outside `resolveDriverAndVehicle()` into 2-phase batched `prisma.$transaction(chunk, { timeout: 25000 })` pipelines (Phase A: phone conflict frees + vehicle unlinks; Phase B: profile meta + vehicle sync updates), incremented `newDriversCreated`/`newVehiclesCreated` and `EVENING` `totalMorningTargetMAD`, typed `ledgerOps` as `Prisma.PrismaPromise<unknown>[]`, and added `{ timeout: 25000 }` + fallback logging on driver arrears batches (eliminating `P2028` 5000ms timeouts).
- **Verified Runtimes (Before → After)**:
  - `sync-transactions-xlsx.ts`: **`207.0s → 11.0s`** (`18.8×` faster; `0` updated, `446` unchanged, exact totals preserved).
  - `sync-collection-xlsx.ts --mode MORNING`: **`77.0s → 45.7s`** (zero `P2028` warnings, `102/102` matched, exact `75,450 MAD` preserved, safely under `maxDuration = 60`).
- **Anti-Regression Guardrail**:
  - Scheduled sync scripts scanning multi-day windows must skip unchanged rows before writing and batch mutations with `prisma.$transaction(chunk, { timeout: 25000 })` over remote Turso HTTP transport.

### `MEM-2026-12-28-028` [RESOLVED] Fleet Vehicles Sync (`87s → 8.8s`) & Fire-and-Forget `process.exit(0)`
- **Date**: 2026-12-28 (Resolved 2026-12-29)
- **Layer**: Backend Service (`src/lib/services/vehicleImportService.ts`, `driverVehicleReconciliation.ts`) / Sync (`src/lib/sync.ts`) / CLI (`scripts/sync-fleet-xlsx.ts`)
- **Symptom**:
  3h Fleet Vehicles sync (`task-52433`, `127` rows) took **`87s`** directly against remote **Turso Cloud** (`27s` over `POST /api/upload-vehicles` `maxDuration = 60`), silently swallowed `$transaction` fallbacks, typed bulk arrays as `any[]`, and exited before fire-and-forget `touchSyncState("all")` committed.
- **Applied Solution (2026-12-29)**:
  1. `src/lib/services/vehicleImportService.ts`: diff-skip unchanged vehicles (`unchanged` added to summary), only unlink occupied non-`"Actif"` vehicles, strongly type all bulk arrays with `Prisma.*CreateManyInput[]` / `*UncheckedUpdateInput` / `PrismaPromise<unknown>[]`, log `$transaction` fallback errors, and persist `vehicles_last_sync_at` Setting before `touchSyncState("all")`.
  2. `src/lib/services/driverVehicleReconciliation.ts`: diff-skip unchanged `currentWorkingCar` updates and skip `unlinkOps` when no other profile references the vehicle.
  3. `scripts/executive-watchdog.ts`: check the newer of `vehicles_last_sync_at` and `Vehicle.updated_at` so unchanged 3h syncs stay `ON_TIME`.
  4. `src/lib/sync.ts`: track in-flight `pendingSyncUpsert` promise and export `flushTouchSyncState()`, awaited in all CLI `sync-*.ts` scripts before `prisma.$disconnect()`.
- **Verified Runtimes**: **`87.0s → 8.8s`** (`9.9×` faster; `0` updated, `127` unchanged, watchdog **`ON_TIME · HEALTHY`**).
- **Anti-Regression Guardrail**:
  - CLI scripts calling `touchSyncState()` must call `await flushTouchSyncState()` before `prisma.$disconnect()` / `process.exit()`; never swallow `$transaction` fallback errors silently.

### `MEM-2026-12-29-029` [RESOLVED] `sync-indrive-perf.ts` CLI Hang (`>90s → 5.0s`) on Referenced Google Drive Backup Timer
- **Date**: 2026-12-29 (Resolved 2026-12-29)
- **Layer**: CLI (`scripts/sync-indrive-perf.ts`) / Sync (`src/lib/sync.ts`) / Backup (`src/lib/services/googleDriveBackup.ts`)
- **Symptom**:
  After printing `SYNC STATUS: 200`, `scripts/sync-indrive-perf.ts` hung `>1m31s` until manually killed because `scheduleGoogleDriveSync()` held a referenced 10s `setTimeout` and Drive/webhook `fetch()` calls had no timeout.
- **Applied Solution (2026-12-29)**:
  1. `src/lib/services/googleDriveBackup.ts`: called `backupDebounceTimer.unref?.()`, exported `cancelScheduledGoogleDriveSync()`, and added `AbortSignal.timeout(15000–25000)` to all 7 external Drive/OAuth/webhook `fetch()` calls.
  2. `src/lib/sync.ts`: `flushTouchSyncState()` cancels debounced Drive timers and awaits in-flight `data_sync_state` upserts.
  3. All 4 CLI scripts (`sync-indrive-perf.ts`, `sync-fleet-xlsx.ts`, `sync-collection-xlsx.ts`, `sync-transactions-xlsx.ts`) now call `await flushTouchSyncState()`, `await prisma.$disconnect()`, and `process.exit(exitCode)` without clobbering non-zero exit codes.
- **Verified Runtimes**: **`>90s hang → 5.0s`** (`EXIT=0`, `270/270` matched vehicles & drivers).
- **Anti-Regression Guardrail**:
  - Background debounce timers inside shared server libs must call `.unref?.()`, external `fetch()` calls must specify `AbortSignal.timeout(...)`, and CLI scripts must call `flushTouchSyncState()` before exiting with preserved `exitCode`.

### `MEM-2026-12-29-030` [RESOLVED] Fleet Sync Swap Clobber, Ticket Auto-Resolve Guard & Diff-Skip (`4.6s` Idempotent)
- **Date**: 2026-12-29
- **Layer**: Backend Service (`src/lib/services/vehicleImportService.ts`) / Live Turso DB Repair
- **Symptom**:
  During `task-52992` (`export-9731-vehicles.xlsx`, `127` rows, `15.1s`), `quality-critic-coach` caught 2 critical live DB bugs:
  1. Two-way driver swap clobbered: `26517-Y-6` (`ABDELLAH CHAKIR`) and `26684-Y-6` (`RACHYK MOHAMED`) both had `assigned_driver_name` wiped to `null` (leaving `ABDELLAH CHAKIR.assignedVehicleId = null`).
  2. Six active staff tickets falsely auto-resolved with `"Véhicule remis en service le 29/12/2026"` (`WW77798` `Repair`, `26678-Y-6` `Vidange`, and 4 same-day `Custom` tickets on `43889-Y-6`, `26554-Y-6`, `26594-Y-6`, `43898-Y-6`), plus unconditional `tickets_updated: 3` churn and silent `.catch(() => {})` calls.
- **Root Cause**:
  1. Phase 2 Step 5 (`formerVehicleHistoryUpdates`) ran *after* Step 3 (`vehicleUpdates`) without excluding `vehicleId`s already receiving an active driver in the same import; `matchedDriver.assignedVehicleId` was also not added to `driverUnlinkVehicleIds` before Step 7 reassignment.
  2. The `Actif`/`Available` ticket resolution filter (`t.ticket_type !== "VEHICLE_RECOVERY"`) closed every manual/staff ticket instead of restricting auto-resolution to system-created CSV immobilization tickets.
  3. `ticketsToUpdate` had no field-equality diff check across `(description, priority, driver_name, driver_phone)`, and 9 `.catch(() => {})` handlers swallowed DB errors silently.
- **Applied Solution**:
  1. Added `activeAssignedVehicleIds` guard filtering `formerVehicleHistoryUpdates` (deduped by `vehicleId`) and added `matchedDriver.assignedVehicleId` to `driverUnlinkVehicleIds` so former links clear in Step 5a prior to Step 7 reassignment.
  2. Added `isAutoSyncImmobilizationTicket()` requiring `!initiated_by_email`, immobilization ticket type, and CSV-import description signature before auto-resolving on `Actif`/`Available`.
  3. Added `queueTicketUpdateIfChanged()` diff-skip across `impounded`, `police_immobilization`, `missing_document`, and `missing_key` branches.
  4. Replaced all silent `.catch(() => {})` handlers with `console.warn(...)`, added `{ timeout: 25000 }` on chunked `$transaction` batches, and added logged per-row fallback on Step 7 `driverUpdateEntries`.
  5. Repaired live Turso DB state (`26517-Y-6` → `ABDELLAH CHAKIR`, `26684-Y-6` → `RACHYK MOHAMED`, reopened all 6 staff tickets with original `IN_PROGRESS`/`OPEN` statuses and `resolved_at: null`, left `26516-Y-6`'s legitimate `In garage` `Accident` ticket intact).
- **Verified**:
  - Re-sync #1 (`export-9731-vehicles.xlsx`): `5.7s`, `tickets_created: 0`, `tickets_updated: 0`, `tickets_resolved: 0`, `VERIFY_OK=true` (`028116WW` synced 102d drift).
  - Re-sync #2: **`4.6s`**, **`updated: 0`, `unchanged: 127`**, **`tickets_created: 0`, `tickets_updated: 0`, `tickets_resolved: 0`**.
- **Anti-Regression Guardrail**:
  - Never clear `assigned_driver_name` in post-update history passes for any `vehicleId` actively assigned in the same import; never auto-resolve manually created tickets during CSV syncs.

### `MEM-2026-12-29-031` [RESOLVED] inDrive Fleet M2M API v1 Full Integration (`tenders` KPI, Live Audit, Push Actions & Vercel Cron)
- **Date**: 2026-12-29
- **Layer**: Full-Stack / External M2M API / Database Schema / Vercel Cron / Live Audit UI
- **Symptom**:
  inDrive performance previously depended on daily browser scraping from `inFleet` (`task-52092`), had no `tenders` (bids) KPI, and provided no real-time visibility into unbound/wrongly-bound/missing drivers or `WW → Y` plate mismatches.
- **Applied Solution**:
  1. Stored `INDRIVE_M2M_CLIENT_ID`, `INDRIVE_M2M_CLIENT_SECRET`, `INDRIVE_MOROCCO_FLEET_ID`, and `INDRIVE_COUNTRY_CODE` strictly in `.env.local` (git-ignored) and Vercel project env vars (`encrypted` for ID & secret).
  2. Added `tenders Int @default(0)` to `InDriveDailyPerf` (`prisma/schema.prisma` + idempotent `ALTER TABLE` on live Turso DB).
  3. Built `src/lib/services/indriveM2mClient.ts` (OAuth2 Basic token cache with 5-min refresh & 401 retry, paginated `/drivers` & `/vehicles`, `/drivers/{id}/bindings`, `/reports?date=`, quote-safe RFC-4180 CSV parser converting `mileage` meters→km & `supply_hours`→minutes, plus verified write methods for create vehicle/driver & bind/unbind).
  4. Added `syncInDrivePerfFromM2mApi()` in `src/lib/indrive-perf.ts`, `--api [days]` mode in `scripts/sync-indrive-perf.ts`, `tenders` aggregation in `GET /api/indrive-perf`, and 4 routes: `POST /api/indrive-perf/sync-api`, `GET /api/cron/indrive-sync` (registered daily `15 12 * * *` in `vercel.json`), `GET /api/indrive-perf/audit`, and `POST /api/indrive-perf/push`.
  5. Upgraded `src/components/InDrivePerfView.tsx` & `src/lib/indrive-perf-i18n.ts` (full FR/EN/RU) with **`Sync API inDrive`** button, **`Tenders`** KPI/chart/column/CSV, and **`Audit & Synchro inDrive`** tab (5 filter cards, `WW → Y` mismatch badge, contextual Push Car / Bind / Fix Binding / Add Driver license modal + confirmed Bulk Sync).
- **Verified**:
  - `npx tsc --noEmit`: 0 errors.
  - `sync-indrive-perf.ts --api 7`: **`18.8s`**, `387/387` vehicles & drivers matched (`2026-12-22 → 2026-12-28`, `missingDates: []`, `14,248` tenders, `3,586` trips, `134,401 MAD` GMV, `119,254.20 MAD` Net).
  - `2026-12-28` DB exact parity: `62/62`, `510` trips, `624` orders, **`2,008` tenders**, `19,145.00 MAD` GMV, `17,081.47 MAD` Net, `25,744 min`, `5,347.08 km`.
  - Live read-only audit (`102` active CRM cars vs `183` cars / `226` drivers on inDrive): `53` synced OK, `39` wrong binding, `3` unbound, `0` missing car, `7` missing driver, `0` missing both, `60` `WW → Y` plate mismatches.
- **Anti-Regression Guardrail**:
  - Never hardcode M2M credentials or commit `.env.local`; always convert `/reports` `mileage` (meters → `/1000` km) and `supply_hours` (hours → `*60` min) inside `parseInDriveM2mReportCsv()`. Never auto-execute inDrive write/push endpoints during background verification without explicit user clicks.

### `MEM-2026-12-29-032` [RESOLVED] inDrive Sept–Dec Backfill, `96/102` Binding Sync & Cron Fail-Closed Hardening
- **Date**: 2026-12-29
- **Layer**: Full-Stack / M2M Sync / Audit Matching / Security Hardening / Live inDrive Repair
- **Symptom**:
  1. `InDriveDailyPerf` only began `2026-11-21` (`1,789` rows), hiding earlier Sept–Nov rides.
  2. Initial audit showed `53/102` synced OK because `44` duplicate `WW`+`Y` vehicle records sharing the same VIN triggered `35` false `WRONG_BINDING` alerts, and `3` drivers (`RAYAN ABDEL-ALI`, `LMIR LMASLOHI`, `ABDELLAH CHAKIR`) had mismatched phones/typos.
  3. Critic `Rule #11` flagged fail-open `CRON_SECRET` check in `/api/cron/indrive-sync`, missing in-flight OAuth dedup, hardcoded French toasts in `InDrivePerfView.tsx`, and unused `meta.m2mConfigured`.
- **Applied Solution**:
  1. Added the 3 verified aliases (`624242615`, `242871499`, `656667911`) to `DEFAULT_INDRIVE_PHONE_ALIASES` and persisted them in Turso `Setting["indrive_phone_aliases"]` (`38` total).
  2. Backfilled **`2026-09-01 → 2026-12-21`** (`112` days + `2026-12-22 → 12-28` already synced = **`119` continuous days, `0` missing**, **`4,700` rows**, **`34,291` trips**, **`42,174` orders**, **`135,829` tenders**, **`1,356,407.50 MAD` GMV**, **`1,197,647.49 MAD` Net**).
  3. Upgraded `GET /api/indrive-perf/audit` with multi-vehicle (`PLATE` > `VIN` > `OLD_PLATE`) matching, multi-profile driver matching (preferring bound profile), and `suggestedInDriveDriver` reverse-lookup.
  4. Hardened `src/app/api/cron/indrive-sync/route.ts` to fail closed (require `Bearer CRON_SECRET` OR `ADMIN`/`OPS_MANAGER` session), created sensitive `CRON_SECRET` in Vercel & `.env.local`, added in-flight OAuth promise dedup + safe write response parsing in `indriveM2mClient.ts`, moved remaining French strings into `INDRIVE_PERF_I18N` (FR/EN/RU), disabled `Sync API` when `!m2mConfigured`, and replaced early `process.exit()` in `scripts/sync-indrive-perf.ts` with thrown errors so `.finally()` flushes cleanly.
  5. Fixed live bindings via inDrive M2M API (explicitly user-approved `"1,2,3,4"`): unbound 4 wrong bindings and bound **`RAIK FATIMAZAHRA` → `26675Y6`**, **`RACHYK MOHAMED` → `26684Y6`**, **`ELHOUSSAINI HAMZA` → `26598Y6`**, **`YASSINE ABAZAID` → `26595Y6`**, **`SAFIR HOUCINE` → `39445Y6`**. Verified `KHRUBICHE ACHRAF` already bound on active profile `212634389022` → `WW028114`; `ABDELLAH CHAKIR` (`212656667911`) & `LMIR LMASLOHI` (`21242871499`) returned `404` on `createBinding` because their inDrive contracts expired **`2026-12-07`** (`is_active: false`).
- **Verified**:
  - Live post-fix audit: **`96 / 102` Synced OK** (up from `53`!), **`0` wrong bindings**, **`2` unbound (expired `2026-12-07` contracts)**, **`0` missing vehicles**, **`4` genuinely unregistered drivers** (`BACHIR ELKHAOUA`, `CHAKIR ISSAM`, `HASSAN KHIJJA`, `GAJJA ZAKARIA`), **`16` real `WW`-only plate mismatches**.
- **Anti-Regression Guardrail**:
  - Always match across *all* duplicate `WW`/`Y` vehicle IDs and *all* candidate driver profiles in audit endpoints; always fail closed on cron routes using `CRON_SECRET`.

### `MEM-2026-12-29-033` [RESOLVED] Guard Phone-Fallback & Driver Name Overwrite in Fleet Sync + Repair `19a10268` (`WW77798`)
- **Date**: 2026-12-29
- **Layer**: Backend Services (`vehicleImportService.ts`, `sync-transactions-xlsx.ts`, `upload-balance/route.ts`) / Live Turso DB Repair
- **Symptom**:
  Evening collection sanity check (`export-9737-drivers.xlsx`) caught both `WW77798` and `26629-Y-6` assigned to `'MOUAD ALOUAOUI'`. Master profile `19a10268-51e6-4d99-ab45-f4120c4667ee` (`+212665843773`, `BK606043`, `90` payments, `1` accidentClaim — real `MOUDAOUI YOUSSEF`) had `fullName` overwritten to `'MOUAD ALOUAOUI'`. Separately, `sync-transactions-xlsx.ts` reported `92 + 442 = 534` vs `matchedDriverDays: 535` (bail-only `EDDAHBI ABDESSAMAD` `2026-12-24`, `1,000 MAD`).
- **Root Cause**:
  1. `vehicleImportService.ts` line `742` fell back to `existing?.assigned_driver_phone` (previous driver) after `Object.assign(existing, updateData)` had already mutated `existing.assigned_driver_name`, and lines `810–813` blindly overwrote `matchedDriver.fullName` with zero name-compatibility check.
  2. `sync-transactions-xlsx.ts` line `127` matched `byName` before `byPhone` (collision risk across duplicate active driver names), and lines `173–224` skipped `!existing && cashin=0 && debitRent=0` rows without counting them.
  3. `upload-balance/route.ts` line `1107` lacked `{ timeout: 25000 }` on the `ledgerOps` `$transaction`.
- **Applied Solution**:
  1. Added `areDriverNamesCompatible()` in `src/lib/services/vehicleImportService.ts`, captured `prevAssignedDriverName`/`prevAssignedDriverPhone` prior to `Object.assign(existing, updateData)`, gated `prevAssignedDriverPhone` fallback on name compatibility (for both previous vehicle name and candidate profile name), and gated `driverNameUpdates` on `areDriverNamesCompatible(matchedDriver.fullName, item.driverName)`.
  2. Switched `scripts/sync-transactions-xlsx.ts` to phone-first matching (`byPhone` > `byName` and `ledgerDriverByPhoneDate` > `ledgerDriverByNameDate`) and added `skippedNonRentCount` to the JSON summary.
  3. Added `{ timeout: 25000 }` to `prisma.$transaction(ledgerOps, ...)` in `src/app/api/collections/upload-balance/route.ts`.
  4. Repaired live Turso DB: `DriverProfile` `19a10268` and `Vehicle.WW77798` restored to **`MOUDAOUI YOUSSEF`** (`+212665843773`); `33635fac` & `26629-Y-6` verified as **`MOUAD ALOUAOUI`** (`+212772405526`); `0` duplicate `assigned_driver_name` across active vehicles.
- **Verified**:
  - `npx tsc --noEmit`: 0 errors.
  - `sync-transactions-xlsx.ts` idempotent re-run (`export-9738-transactions.xlsx`, **`6.29s`**): `matchedDriverDays: 535, updatedCount: 0, unchangedCount: 534, createdCount: 0, skippedNonRentCount: 1, reconciledZeroCount: 0` (`2026-12-29`: `25` paid, `19,800 MAD`).
- **Anti-Regression Guardrail**:
  - Never fall back to a vehicle's previous driver phone (always capture pre-mutation `prevAssignedDriverName`/`prevAssignedDriverPhone` before `Object.assign`) or overwrite `DriverProfile.fullName` across incompatible identities during XLSX imports; always match transactions by phone before name.

### `MEM-2026-12-31-034` inDrive Alias `0608968226` & M2M Post-Create Identity Mismatch Guardrail
- **Date**: 2026-12-31
- **Layer**: Backend / External M2M Integration (`src/lib/indrive-perf.ts`, `indriveM2mClient.ts`, `Setting["indrive_phone_aliases"]`)
- **Symptom**:
  After mapping phone alias `608968226` (`+212608968226`) to `ELMOSTAFA ANAFLOUS` (`44193-Y-6`, commit `937e508`) and calling `createInDriveDriver("+212608968226", "49/193549")`, inDrive returned `driver_id: 01a2c832-4fde-7589-bb2f-00d81ea6b0b9` with **`name: "Yassine El assouli"`** and **`driver_license: "08/142401"`** (existing inDrive account with `0` rows in GoCab `DriverProfile` / `InDriveDailyPerf`). The sync script proceeded to bind it to `44193-Y-6` and delete the previous `_4410` binding (`01a279a6-1852-7467-8962-98b5f8f5a4d6`, `Youssef Inflas`, `49/193549`).
- **Root Cause**:
  1. When registering a phone number that already exists in inDrive, inDrive links/returns its existing account profile (`name` + `driver_license`) rather than overwriting them with the passed `driver_license`.
  2. One-off sync script did not inspect returned `name`/`driver_license` before binding and removing the previous binding; it also touched `"collections"` only (omitting `touchSyncState("settings")` for the `Setting` upsert).
  3. Audit also surfaced `22` DB-only keys in `Setting["indrive_phone_aliases"]` (`39` vs `17` in `DEFAULT_INDRIVE_PHONE_ALIASES`), including suspicious stale key `"104134410"` (looks like pre-strip `212674310413_4410`).
- **Applied Solution**:
  - Code commit `937e508` and 15-day M2M sync (`770` rows, `2026-12-16..2026-12-29`, `npx tsc --noEmit` exit `0`, `git status -s` clean) are preserved pending **explicit user confirmation** on whether `Yassine El assouli` (`+212608968226`) is intentionally used by `ELMOSTAFA ANAFLOUS` (just as `Youssef Inflas` was previously).
  - Recorded `Rule #18` in `CRITIC_MEMORY.md` to gate future M2M bind/unbind flows on returned identity verification.
- **Anti-Regression Guardrail**:
  - Always inspect the returned M2M driver's `name` and `driver_license` (via `listInDriveDrivers()` or response payload) after `createInDriveDriver()` before calling `createInDriveBinding()` or `deleteInDriveBinding()` on an existing binding; pause and ask the user if they mismatch.
  - Always call `touchSyncState("settings")` (alongside `"collections"` when relevant) whenever updating `Setting["indrive_phone_aliases"]`, log flush errors instead of silent `.catch(() => {})`, and periodically audit DB-only alias keys (`"104134410"`) and pre-existing unmatched drivers (`Nouaman Sabri`, `Omar Ouakki`, `` ` El mostafa Dalil ``).

### `MEM-2027-01-01-035` [RESOLVED] Yassine `0612889116` Bind, `Rule #17` Ping-Pong Fix & `Rule #20` Watchdog Hardening
- **Date**: 2027-01-01
- **Layer**: Backend Sync / Watchdog / External M2M (`src/lib/indrive-perf.ts`, `src/lib/services/vehicleImportService.ts`, `src/app/api/collections/upload-balance/route.ts`, `scripts/executive-watchdog.ts`, `scripts/sync-collection-xlsx.ts`, `scripts/sync-transactions-xlsx.ts`)
- **Symptoms**:
  1. Confirmed user hold for `aitougni yassine` (`WW77793`) using inDrive account `Hassan Sabor` (`21/089206`) on `+212612889116` needed M2M binding + alias persistence.
  2. `Rule #17` (5th recurring cycle): `upload-balance/route.ts` treated spelling-variant matches (`WW77786`, `WW77785`, `43984-Y-6`, `WW77778`, `26608-Y-6`) and returning driver link-repair (`21524-Y-6` `SOHAIB SAMHI`) as reassignments and clobbered `Vehicle.assigned_driver_name` with lowercase CRM names, causing infinite `VEH ↔ COL` ping-pong writes.
  3. `Rule #20`: `scripts/executive-watchdog.ts` falsely reported `Evening Collection Sync: ON_TIME (94 evening records today)` at `12:53` after `sync-transactions-xlsx.ts` backfilled `null` `eveningBalance` values, and did not track `indrive_perf_last_sync` (`26h` SLA).
- **Applied Solution**:
  1. Added `"612889116"` → `aitougni yassine` (`WW77793`) to `DEFAULT_INDRIVE_PHONE_ALIASES` and `Setting["indrive_phone_aliases"]` (`43` total); bound `01a2cd5d-8d74-763d-b7f7-06d954c0e4a2` → `WW77793` (`01a2d161-e685-7199-a84e-a9c4e87dbfbc`), removed active old binding `01a2aa50-0c40-76e7-a8c3-20677912b930` (preserving expired history binding), and synced 7d inDrive Perf (`422/422` matched).
  2. Replaced substring/prefix heuristics in `areDriverNamesCompatible` (`vehicleImportService.ts`) and added `areDriverNamesSimilar` (`upload-balance/route.ts`) using token-level Levenshtein matching (exact `<4`, `dist<=1` for `4..6`, `dist<=2` for `>=7`; compact substring guarded `>=6`). Preserved canonical portal `rawName` on `Vehicle.assigned_driver_name`, gated `reassignedVehicles` on `!isLinkRepair`, and self-healed clobbered lowercase names in the `else` branch.
  3. Recorded `Setting["evening_collection_last_sync"]` on `EVENING`/`DUAL` runs in `upload-balance/route.ts`; hardened `executive-watchdog.ts` to require explicit evening marker OR `Rapprochement (soir|complet)` notes (showing `PENDING_WINDOW` / `Waiting (N tx-backfilled)` pre-18:00), added `inDrive Perf Daily Sync (M2M)` (`<= 26h` SLA), and replaced silent `.catch(() => {})` flush handlers with `console.warn`.
- **Verification**:
  - `npx tsc --noEmit`: exit `0` (0 errors).
  - Live 4-pass zero-ping-pong proof on Jan 1 exports (`export-9913/9914/9915.xlsx`): Pass 1 (`Vehicles`) healed `5` plates → Pass 2 (`Morning`) `matchedCount: 107, vehiclesReassignedCount: 0` → Pass 3 (`Transactions`) restored exact ledgers (`updatedCount: 10`) → Pass 4 (`Vehicles` re-sync) **`updated: 0, unchanged: 127, tickets_created: 0, tickets_resolved: 0`**.
  - Watchdog: `Evening Collection Sync = PENDING_WINDOW (Waiting (94 tx-backfilled))`, `inDrive Perf Daily Sync (M2M) = ON_TIME (422 rows (75 drivers) · 0.0h ago)`, `Overall Status: HEALTHY (0 overdue/error)`.
- **Anti-Regression Guardrail**:
  - Preserve canonical portal `rawName` on `Vehicle.assigned_driver_name` during collection imports and treat same-phone/fuzzy-same-name link repairs separately from true reassignments.
  - Gate SLA completion checks on explicit mode/source markers rather than nullable columns shared with transaction backfills.

---

## Standard Squad Memory Entry Template

Whenever a new issue is investigated and resolved by the CTO Engineering Squad, append a new entry using this template:

```markdown
### MEM-YYYY-MM-DD-XXX: [Descriptive Title]
- **Date**: YYYY-MM-DD
- **Layer**: [Frontend UI | Backend API | Database Persistence | DevOps Sync | Infrastructure]
- **Symptom**: [What the user observed or reported, including error messages]
- **Root Cause**: [Detailed engineering explanation of why the failure occurred]
- **Applied Solution**: [Specific code, database, or architectural changes made to fix it]
- **Anti-Regression Guardrail**: [Rules or automated checks added to ensure it never happens again]
```
