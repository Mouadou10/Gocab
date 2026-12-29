/**
 * Server-Side Sync Manager
 *
 * Tracks the latest mutation timestamps for entities (leads, tickets, settings)
 * and deployment version across serverless instances using Turso DB + memory cache.
 */

import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { cancelScheduledGoogleDriveSync, scheduleGoogleDriveSync } from "@/lib/services/googleDriveBackup";

export interface SyncState {
  leads: number;
  tickets: number;
  settings: number;
  collections: number;
  version: string;
  forceRefreshAt?: number;
  updatedAt: number;
}

const SERVER_START_TIME = Date.now();
const SERVER_VERSION =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.NEXT_PUBLIC_APP_VERSION ||
  SERVER_START_TIME.toString();

const globalForSync = globalThis as unknown as {
  syncCache?: SyncState;
  syncCacheExpiresAt?: number;
  syncInFlightPromise?: Promise<SyncState>;
  pendingSyncUpsert?: Promise<void> | null;
};

const SYNC_SETTING_KEY = "data_sync_state";
const SYNC_COALESCE_TTL_MS = 2500;

/**
 * Returns the cached SyncState immediately without hitting Turso if still fresh.
 */
export function getCachedSyncStateFast(): SyncState | null {
  if (
    globalForSync.syncCache &&
    globalForSync.syncCacheExpiresAt &&
    globalForSync.syncCacheExpiresAt > Date.now()
  ) {
    return globalForSync.syncCache;
  }
  return null;
}

/**
 * Retrieves the current synchronization timestamps for all monitored entities.
 */
export async function getSyncState(): Promise<SyncState> {
  const now = Date.now();
  if (globalForSync.syncCache && globalForSync.syncCacheExpiresAt && globalForSync.syncCacheExpiresAt > now) {
    return globalForSync.syncCache;
  }

  if (globalForSync.syncInFlightPromise) {
    return globalForSync.syncInFlightPromise;
  }

  const fallback: SyncState = globalForSync.syncCache || {
    leads: SERVER_START_TIME,
    tickets: SERVER_START_TIME,
    settings: SERVER_START_TIME,
    collections: SERVER_START_TIME,
    version: SERVER_VERSION,
    forceRefreshAt: 0,
    updatedAt: SERVER_START_TIME,
  };

  globalForSync.syncInFlightPromise = (async () => {
    try {
      const record = await prisma.setting.findUnique({
        where: { key: SYNC_SETTING_KEY },
      });

      if (record?.value) {
        const parsed = JSON.parse(record.value);
        const forceRefreshAt = Number(parsed.forceRefreshAt) || 0;
        const state: SyncState = {
          leads: Number(parsed.leads) || fallback.leads,
          tickets: Number(parsed.tickets) || fallback.tickets,
          settings: Number(parsed.settings) || fallback.settings,
          collections: Number(parsed.collections) || fallback.collections,
          // version is ALWAYS the raw server version — never decorated with a -force- suffix.
          // The force-refresh signal is conveyed by forceRefreshAt alone.
          // Keeping version stable prevents infinite reload loops after a hard reload.
          version: SERVER_VERSION,
          forceRefreshAt,
          updatedAt: Number(parsed.updatedAt) || Date.now(),
        };
        globalForSync.syncCache = state;
        globalForSync.syncCacheExpiresAt = Date.now() + SYNC_COALESCE_TTL_MS;
        return state;
      }
    } catch (err) {
      console.warn("getSyncState Turso read fallback:", err);
    }

    return fallback;
  })().finally(() => {
    globalForSync.syncInFlightPromise = undefined;
  });

  return globalForSync.syncInFlightPromise;
}

/**
 * Forces all active client sessions across all browsers to reload.
 */
export async function forceGlobalSessionRefresh(): Promise<SyncState> {
  const now = Date.now();
  globalForSync.syncCacheExpiresAt = 0;
  const current = await getSyncState();

  const nextState: SyncState = {
    ...current,
    leads: now,
    tickets: now,
    settings: now,
    collections: now,
    forceRefreshAt: now,
    // version stays as raw SERVER_VERSION — do NOT add -force- suffix here.
    version: SERVER_VERSION,
    updatedAt: now,
  };

  globalForSync.syncCache = nextState;
  globalForSync.syncCacheExpiresAt = Date.now() + SYNC_COALESCE_TTL_MS;

  await prisma.setting.upsert({
    where: { key: SYNC_SETTING_KEY },
    update: { value: JSON.stringify(nextState) },
    create: { key: SYNC_SETTING_KEY, value: JSON.stringify(nextState) },
  });

  await flushDatabaseSync().catch(() => {});

  return nextState;
}

/**
 * Touches the sync state for one or more entities, updating both memory and DB.
 */
export async function touchSyncState(
  entity: "leads" | "tickets" | "settings" | "collections" | "all"
): Promise<SyncState> {
  const now = Date.now();
  const current = globalForSync.syncCache || (await getSyncState());

  const nextState: SyncState = {
    ...current,
    leads: Math.max(entity === "leads" || entity === "all" ? now : current.leads, current.leads),
    tickets: Math.max(entity === "tickets" || entity === "all" ? now : current.tickets, current.tickets),
    settings: Math.max(entity === "settings" || entity === "all" ? now : current.settings, current.settings),
    collections: Math.max(entity === "collections" || entity === "all" ? now : current.collections, current.collections),
    // version always = raw SERVER_VERSION, never decorated.
    version: SERVER_VERSION,
    updatedAt: now,
  };

  globalForSync.syncCache = nextState;
  globalForSync.syncCacheExpiresAt = Date.now() + SYNC_COALESCE_TTL_MS;

  // Persist sync state setting in background (non-blocking for sub-50ms API responses)
  const upsertPromise = prisma.setting
    .upsert({
      where: { key: SYNC_SETTING_KEY },
      update: { value: JSON.stringify(nextState) },
      create: { key: SYNC_SETTING_KEY, value: JSON.stringify(nextState) },
    })
    .then(() => undefined)
    .catch((err) => {
      console.warn("touchSyncState Turso upsert warning:", err?.message || err);
    });
  globalForSync.pendingSyncUpsert = upsertPromise;
  void upsertPromise.finally(() => {
    if (globalForSync.pendingSyncUpsert === upsertPromise) {
      globalForSync.pendingSyncUpsert = null;
    }
  });

  // Automatically flush any pending SQLite mutations to cross-container cloud replica
  // in background (non-blocking) ensuring instant sub-100ms API responses
  void flushDatabaseSync().catch((err) => {
    console.warn("touchSyncState flushDatabaseSync warning:", err?.message || err);
  });

  // Mirror state to Google Drive twin backend
  try {
    scheduleGoogleDriveSync();
  } catch (_) {}

  return nextState;
}

/**
 * Flushes any in-flight `data_sync_state` Turso upsert and cancels debounced
 * post-exit Google Drive backup timers. Call in CLI scripts before `prisma.$disconnect()`
 * and `process.exit(0)` so LiveSync updates never drop and the event loop never hangs.
 */
export async function flushTouchSyncState(): Promise<void> {
  cancelScheduledGoogleDriveSync();
  const pending = globalForSync.pendingSyncUpsert;
  if (pending) {
    await pending.catch(() => {});
    if (globalForSync.pendingSyncUpsert === pending) {
      globalForSync.pendingSyncUpsert = null;
    }
  }
}

export function getServerVersion(): string {
  return SERVER_VERSION;
}
