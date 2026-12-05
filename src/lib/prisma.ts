/**
 * Prisma Client Singleton — Single Source of Truth Architecture
 *
 * Connects directly to the durable database via @prisma/adapter-libsql:
 * - Production on Vercel: Connects to hosted database via TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
 * - Local Development / CI: Connects directly to local SQLite database (dev.db).
 *
 * Eliminates ephemeral /tmp SQLite failover and whole-file cloud synchronization,
 * preventing race conditions, split-brain state, and SQLite disk image corruption.
 */

import path from "node:path";
import fs from "node:fs";
import dns from "node:dns";
import net from "node:net";
import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

// Prefer IPv4 over broken ISP NAT64/IPv6 routes to prevent 10s UND_ERR_CONNECT_TIMEOUT stalls
try {
  dns.setDefaultResultOrder("ipv4first");
  net.setDefaultAutoSelectFamily(false);
} catch {}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function loadEnvLocalIfAvailable() {
  if (process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN) return;
  try {
    const candidates = [
      path.join(process.cwd(), ".env.local"),
      path.resolve(".env.local"),
    ];
    for (const envFile of candidates) {
      if (fs.existsSync(envFile)) {
        const content = fs.readFileSync(envFile, "utf-8");
        for (const line of content.split("\n")) {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith("#")) {
            const eqIdx = trimmed.indexOf("=");
            if (eqIdx !== -1) {
              const k = trimmed.slice(0, eqIdx).trim();
              const v = trimmed.slice(eqIdx + 1).trim().replace(/^['"](.*)['"]$/, "$1");
              if (!process.env[k]) {
                process.env[k] = v;
              }
            }
          }
        }
        break;
      }
    }
  } catch {}
}

function resolveDatabaseUrl(): { url: string; isRemote: boolean; authToken?: string } {
  loadEnvLocalIfAvailable();
  const envUrl = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

  if (envUrl && (envUrl.startsWith("libsql://") || envUrl.startsWith("https://"))) {
    return {
      url: envUrl.replace("libsql://", "https://").replace(/\/$/, ""),
      isRemote: true,
      authToken,
    };
  }

  if (envUrl && envUrl.startsWith("file:")) {
    return {
      url: envUrl,
      isRemote: false,
    };
  }

  // Default to local SQLite dev.db in project root
  const candidates = [
    path.join(process.cwd(), "dev.db"),
    path.resolve("dev.db"),
  ];
  const dbFile = candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  }) || path.join(process.cwd(), "dev.db");

  return {
    url: `file:${dbFile.replace(/\\/g, "/")}`,
    isRemote: false,
  };
}

function isTransientNetworkError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || "");
  const msg = String(err?.message || err || "").toLowerCase();
  const causeMsg = String(err?.cause?.message || "").toLowerCase();
  const code = String(err?.code || err?.cause?.code || "").toUpperCase();
  const combined = `${msg} ${causeMsg}`;
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    combined.includes("timed out") ||
    combined.includes("timeout") ||
    combined.includes("fetch failed") ||
    combined.includes("other side closed") ||
    combined.includes("socket") ||
    combined.includes("econnreset") ||
    combined.includes("etimedout") ||
    combined.includes("econnrefused") ||
    combined.includes("epipe") ||
    combined.includes("network") ||
    code === "UND_ERR_SOCKET" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "ECONNREFUSED" ||
    code === "EPIPE"
  );
}

function serializeHeaders(headers: any): Record<string, string> | undefined {
  if (!headers) return undefined;
  if (typeof headers.forEach === "function") {
    const out: Record<string, string> = {};
    headers.forEach((value: string, key: string) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return { ...headers };
}

/**
 * Wraps global fetch for @libsql/client HTTP requests so stale keep-alive
 * sockets on thawed serverless containers transparently retry instead of throwing `fetch failed`.
 */
function createResilientTursoFetch(): typeof globalThis.fetch {
  const baseFetch = globalThis.fetch.bind(globalThis);
  const maxAttempts = 5;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const isReqObj = typeof input === "object" && input !== null && !(input instanceof URL);
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.toString()
        : (input as Request).url;

    const method = (
      init?.method ||
      (isReqObj ? (input as Request).method : "GET") ||
      "GET"
    ).toUpperCase();

    const headers = serializeHeaders(
      init?.headers ?? (isReqObj ? (input as Request).headers : undefined)
    );

    let bodyBuf: ArrayBuffer | null = null;
    if (method !== "GET" && method !== "HEAD") {
      if (init?.body !== undefined && init.body !== null) {
        if (typeof init.body === "string") {
          bodyBuf = new TextEncoder().encode(init.body).buffer as ArrayBuffer;
        } else if (init.body instanceof ArrayBuffer) {
          bodyBuf = init.body.slice(0);
        } else if (ArrayBuffer.isView(init.body)) {
          bodyBuf = init.body.buffer.slice(
            init.body.byteOffset,
            init.body.byteOffset + init.body.byteLength
          ) as ArrayBuffer;
        } else {
          bodyBuf = await new Response(init.body as any).arrayBuffer();
        }
      } else if (isReqObj && typeof (input as Request).arrayBuffer === "function") {
        try {
          bodyBuf = await (input as Request).clone().arrayBuffer();
        } catch {
          bodyBuf = await (input as Request).arrayBuffer();
        }
      }
    }

    let lastErr: any;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await baseFetch(url, {
          method,
          headers,
          body: bodyBuf ? bodyBuf.slice(0) : undefined,
          cache: "no-store",
          signal: AbortSignal.timeout(25000),
        });

        if (
          (res.status === 502 || res.status === 503 || res.status === 504) &&
          attempt < maxAttempts
        ) {
          await new Promise((r) => setTimeout(r, Math.min(2000, 250 * 2 ** (attempt - 1))));
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        if (!isTransientNetworkError(err) || attempt === maxAttempts) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, Math.min(2000, 250 * 2 ** (attempt - 1))));
      }
    }

    throw lastErr;
  };
}

function createPrismaClient(): PrismaClient {
  const { url, isRemote, authToken } = resolveDatabaseUrl();

  const adapter = new PrismaLibSql({
    url,
    ...(isRemote && authToken ? { authToken } : {}),
    ...(isRemote ? { fetch: createResilientTursoFetch() } : {}),
  });

  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Compatibility helpers (no-ops in durable hosted database architecture)
 */
export async function ensureDatabaseSynced(_force?: boolean): Promise<void> {
  // Durable database architecture maintains single source of truth; no local replay needed.
}

export async function flushDatabaseSync(): Promise<void> {
  // Durable database architecture commits directly over connection; no file sync needed.
}

export function isSqliteCorruptError(err: any): boolean {
  if (!err) return false;
  const msg = String(err?.message || err || "");
  const code = String(err?.code || (err as any)?.rawCode || "");
  return (
    code === "11" ||
    code === "SQLITE_CORRUPT" ||
    msg.includes("SQLITE_CORRUPT") ||
    msg.includes("database disk image is malformed")
  );
}

export function recoverCorruptDatabase(): PrismaClient {
  console.warn("[Database] Recovery requested — returning active Prisma singleton");
  return prisma;
}
