/**
 * indriveM2mClient.ts
 *
 * Shared OAuth2 M2M client for inDrive Fleet API v1 (Morocco: GoCab (MA)).
 * Credentials are read strictly from environment variables (never hardcoded):
 *   - INDRIVE_M2M_CLIENT_ID
 *   - INDRIVE_M2M_CLIENT_SECRET
 *   - INDRIVE_MOROCCO_FLEET_ID
 *   - INDRIVE_COUNTRY_CODE (default: "MA")
 *   - INDRIVE_AUTH_URL (default: "https://idp-cf.euce1.indriverapp.com/idp/oauth/token")
 *   - INDRIVE_API_BASE_URL (default: "https://fleet.global.aws.indriverapp.com/api/v1")
 */

import {
  extractPhoneKey,
  sanitizePhoneDisplay,
  type ParsedInDrivePerfRow,
} from "@/lib/indrive-perf";

export interface InDriveM2mConfig {
  clientId: string;
  clientSecret: string;
  fleetId: string;
  countryCode: string;
  authUrl: string;
  baseUrl: string;
}

export interface InDriveM2mFleetInfo {
  fleet_id: string;
  name: string;
  timezone: string;
}

export interface InDriveM2mBoundVehicle {
  vehicle_id: string;
  binding_end_date?: string | null;
}

export interface InDriveM2mDriver {
  driver_id: string;
  name: string;
  phone_number: string;
  driver_license?: string | { number?: string; [k: string]: unknown } | null;
  contract?: { start_date?: string; end_date?: string } | null;
  created_at?: string | null;
  bound_vehicles?: InDriveM2mBoundVehicle[];
}

export interface InDriveM2mVehicle {
  vehicle_id: string;
  fleet_id: string;
  license_plate: string;
  vin: string | null;
}

export interface InDriveM2mBinding {
  binding_id: string;
  driver_id: string;
  vehicle_id: string;
  period?: {
    start_date?: string;
    end_date?: string;
    is_active?: boolean;
  };
  created_at?: string;
  updated_at?: string;
}

export function getInDriveM2mConfig(): InDriveM2mConfig | null {
  const clientId = (process.env.INDRIVE_M2M_CLIENT_ID || "").trim();
  const clientSecret = (process.env.INDRIVE_M2M_CLIENT_SECRET || "").trim();
  const fleetId = (process.env.INDRIVE_MOROCCO_FLEET_ID || "").trim();
  if (!clientId || !clientSecret || !fleetId) return null;

  return {
    clientId,
    clientSecret,
    fleetId,
    countryCode: (process.env.INDRIVE_COUNTRY_CODE || "MA").trim().toUpperCase(),
    authUrl: (
      process.env.INDRIVE_AUTH_URL ||
      "https://idp-cf.euce1.indriverapp.com/idp/oauth/token"
    ).trim(),
    baseUrl: (
      process.env.INDRIVE_API_BASE_URL ||
      "https://fleet.global.aws.indriverapp.com/api/v1"
    )
      .trim()
      .replace(/\/+$/, ""),
  };
}

export function isInDriveM2mConfigured(): boolean {
  return getInDriveM2mConfig() !== null;
}

function requireConfig(): InDriveM2mConfig {
  const cfg = getInDriveM2mConfig();
  if (!cfg) {
    throw new Error(
      "inDrive M2M API is not configured. Missing INDRIVE_M2M_CLIENT_ID, INDRIVE_M2M_CLIENT_SECRET, or INDRIVE_MOROCCO_FLEET_ID."
    );
  }
  return cfg;
}

// In-memory OAuth2 Bearer token cache (refreshed 5 minutes before expiration) + in-flight dedup
let cachedToken: { token: string; expiresAt: number; cacheKey: string } | null = null;
let inFlightToken: { cacheKey: string; promise: Promise<string> } | null = null;

export async function getInDriveAccessToken(forceRefresh = false): Promise<string> {
  const cfg = requireConfig();
  const cacheKey = `${cfg.authUrl}|${cfg.clientId}`;
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.cacheKey === cacheKey &&
    now < cachedToken.expiresAt - 300_000
  ) {
    return cachedToken.token;
  }

  if (!forceRefresh && inFlightToken && inFlightToken.cacheKey === cacheKey) {
    return inFlightToken.promise;
  }

  const promise = (async () => {
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
    const res = await fetch(cfg.authUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basic}`,
        Accept: "application/json",
      },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `inDrive OAuth token request failed (HTTP ${res.status}): ${errText.slice(0, 240)}`
      );
    }

    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error("inDrive OAuth response missing access_token.");
    }

    const expiresInSec = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600;
    cachedToken = {
      token: data.access_token,
      expiresAt: Date.now() + expiresInSec * 1000,
      cacheKey,
    };
    return data.access_token;
  })().finally(() => {
    if (inFlightToken && inFlightToken.promise === promise) {
      inFlightToken = null;
    }
  });

  inFlightToken = { cacheKey, promise };
  return promise;
}

async function indriveFetch(
  path: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<Response> {
  const cfg = requireConfig();
  const token = await getInDriveAccessToken(false);
  const url = path.startsWith("http") ? path : `${cfg.baseUrl}${path}`;

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-Country-Code", cfg.countryCode);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    signal: init.signal || AbortSignal.timeout(20_000),
    cache: "no-store",
  });

  if (res.status === 401 && retryOn401) {
    cachedToken = null;
    await getInDriveAccessToken(true);
    return indriveFetch(path, init, false);
  }

  return res;
}

async function parseErrorDetail(res: Response): Promise<string> {
  const txt = await res.text().catch(() => "");
  try {
    const j = JSON.parse(txt) as { detail?: string; title?: string; message?: string };
    return j.detail || j.message || j.title || txt.slice(0, 300);
  } catch {
    return txt.slice(0, 300) || `HTTP ${res.status}`;
  }
}

export async function getInDriveFleetInfo(): Promise<InDriveM2mFleetInfo> {
  const cfg = requireConfig();
  const res = await indriveFetch(`/fleets/${cfg.fleetId}`);
  if (!res.ok) {
    throw new Error(`inDrive getFleet failed (${res.status}): ${await parseErrorDetail(res)}`);
  }
  return (await res.json()) as InDriveM2mFleetInfo;
}

export async function listInDriveDrivers(): Promise<InDriveM2mDriver[]> {
  const cfg = requireConfig();
  const all: InDriveM2mDriver[] = [];
  let offset = 0;
  const limit = 100;
  let guard = 0;

  while (guard < 50) {
    guard++;
    const res = await indriveFetch(
      `/fleets/${cfg.fleetId}/drivers?limit=${limit}&offset=${offset}`
    );
    if (!res.ok) {
      throw new Error(
        `inDrive listDrivers failed (${res.status}): ${await parseErrorDetail(res)}`
      );
    }
    const page = (await res.json()) as {
      drivers?: InDriveM2mDriver[];
      next_offset?: number | null;
      total_count?: number;
    };
    const items = Array.isArray(page.drivers) ? page.drivers : [];
    all.push(...items);
    if (
      items.length === 0 ||
      page.next_offset === undefined ||
      page.next_offset === null ||
      page.next_offset <= offset
    ) {
      break;
    }
    offset = page.next_offset;
  }

  return all;
}

export async function listInDriveVehicles(): Promise<InDriveM2mVehicle[]> {
  const cfg = requireConfig();
  const all: InDriveM2mVehicle[] = [];
  let offset = 0;
  const limit = 100;
  let guard = 0;

  while (guard < 50) {
    guard++;
    const res = await indriveFetch(
      `/fleets/${cfg.fleetId}/vehicles?limit=${limit}&offset=${offset}`
    );
    if (!res.ok) {
      throw new Error(
        `inDrive listVehicles failed (${res.status}): ${await parseErrorDetail(res)}`
      );
    }
    const page = (await res.json()) as {
      vehicles?: InDriveM2mVehicle[];
      next_offset?: number | null;
      total_count?: number;
    };
    const items = Array.isArray(page.vehicles) ? page.vehicles : [];
    all.push(...items);
    if (
      items.length === 0 ||
      page.next_offset === undefined ||
      page.next_offset === null ||
      page.next_offset <= offset
    ) {
      break;
    }
    offset = page.next_offset;
  }

  return all;
}

export async function getInDriveDriverBindings(
  driverId: string
): Promise<InDriveM2mBinding[]> {
  const cfg = requireConfig();
  const res = await indriveFetch(
    `/fleets/${cfg.fleetId}/drivers/${encodeURIComponent(driverId)}/bindings`
  );
  if (!res.ok) {
    throw new Error(
      `inDrive getDriverBindings failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  const data = await res.json();
  return Array.isArray(data) ? (data as InDriveM2mBinding[]) : [];
}

export async function fetchInDriveDailyReportCsv(
  dateKey: string
): Promise<{ status: 200; csv: string } | { status: 404; csv: null }> {
  const cfg = requireConfig();
  const res = await indriveFetch(
    `/fleets/${cfg.fleetId}/reports?date=${encodeURIComponent(dateKey)}`,
    { headers: { Accept: "text/csv, application/json" } }
  );
  if (res.status === 404) {
    return { status: 404, csv: null };
  }
  if (!res.ok) {
    throw new Error(
      `inDrive report fetch failed for ${dateKey} (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  return { status: 200, csv: await res.text() };
}

/**
 * Quote-safe RFC-4180 CSV parser (handles commas/quotes inside driver names & models).
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const src = csvText.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      // Ignore CR; handle CRLF on \n
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/**
 * Parses the 16-column CSV returned by GET /fleets/{fleet_id}/reports?date=YYYY-MM-DD.
 * Critical unit conversions:
 *   - mileage (METERS)       -> distanceKm (km, divided by 1000)
 *   - supply_hours (decimal) -> supplyMinutes (integer minutes, multiplied by 60)
 */
export function parseInDriveM2mReportCsv(
  dateKey: string,
  csv: string
): ParsedInDrivePerfRow[] {
  const table = parseCsvRows(csv);
  if (table.length < 2) return [];

  const headerMap = new Map<string, number>();
  table[0].forEach((h, idx) => headerMap.set(h.trim().toLowerCase(), idx));

  const get = (cols: string[], name: string): string => {
    const idx = headerMap.get(name);
    if (idx === undefined) return "";
    return (cols[idx] ?? "").trim();
  };

  const num = (v: string): number => {
    if (!v) return 0;
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };

  const out: ParsedInDrivePerfRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const cols = table[i];
    const phoneRaw = get(cols, "phone");
    const driverName = get(cols, "driver_name");
    const plateNumber = get(cols, "plate_number") || null;
    const brand = get(cols, "car_brand");
    const model = get(cols, "car_model");
    const vehicleModel = `${brand} ${model}`.trim() || null;

    const phoneKey = extractPhoneKey(phoneRaw);
    if (!phoneKey) continue;

    const mileageMeters = Math.max(0, num(get(cols, "mileage")));
    const supplyHours = Math.max(0, num(get(cols, "supply_hours")));

    out.push({
      dateKey,
      driverName: driverName || phoneRaw || plateNumber || "Inconnu",
      phoneRaw,
      phoneSanitized: sanitizePhoneDisplay(phoneRaw) || phoneRaw,
      phoneKey,
      plateNumber,
      vehicleModel,
      trips: Math.max(0, Math.round(num(get(cols, "number_of_rides")))),
      orders: Math.max(0, Math.round(num(get(cols, "number_of_orders")))),
      tenders: Math.max(0, Math.round(num(get(cols, "number_of_tenders")))),
      gmvMad: Math.max(0, Math.round(num(get(cols, "gmv_local")) * 100) / 100),
      netGmvMad: Math.max(0, Math.round(num(get(cols, "net_income_local")) * 100) / 100),
      supplyMinutes: Math.max(0, Math.round(supplyHours * 60)),
      distanceKm: Math.round((mileageMeters / 1000) * 100) / 100,
    });
  }

  return out;
}

// ── Write Methods (invoked strictly by explicit authenticated user actions) ──

function parseWriteResponse(text: string): Record<string, unknown> {
  if (!text) return { ok: true };
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { ok: true, raw: text.slice(0, 300) };
  }
}

export async function createInDriveVehicle(payload: {
  license_plate: string;
  vin: string;
}): Promise<Record<string, unknown>> {
  const cfg = requireConfig();
  const res = await indriveFetch(`/fleets/${cfg.fleetId}/vehicles`, {
    method: "POST",
    body: JSON.stringify({
      license_plate: payload.license_plate.trim(),
      vin: payload.vin.trim().toUpperCase(),
    }),
  });
  if (!res.ok) {
    throw new Error(
      `inDrive createVehicle failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  const text = await res.text().catch(() => "");
  return parseWriteResponse(text);
}

export async function undeleteInDriveVehicle(
  vehicleId: string
): Promise<Record<string, unknown>> {
  const cfg = requireConfig();
  const res = await indriveFetch(
    `/fleets/${cfg.fleetId}/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "undelete" }),
    }
  );
  if (!res.ok) {
    throw new Error(
      `inDrive undeleteVehicle failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  const text = await res.text().catch(() => "");
  return parseWriteResponse(text);
}

export async function createInDriveDriver(payload: {
  driver_license: string;
  phone_number: string;
}): Promise<Record<string, unknown>> {
  const cfg = requireConfig();
  const res = await indriveFetch(`/fleets/${cfg.fleetId}/drivers`, {
    method: "POST",
    body: JSON.stringify({
      driver_license: payload.driver_license.trim(),
      phone_number: payload.phone_number.trim(),
    }),
  });
  if (!res.ok) {
    throw new Error(
      `inDrive createDriver failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  const text = await res.text().catch(() => "");
  return parseWriteResponse(text);
}

export async function createInDriveBinding(payload: {
  driver_id: string;
  vehicle_id: string;
}): Promise<Record<string, unknown>> {
  const cfg = requireConfig();
  const res = await indriveFetch(`/fleets/${cfg.fleetId}/bindings`, {
    method: "POST",
    body: JSON.stringify({
      driver_id: payload.driver_id.trim(),
      vehicle_id: payload.vehicle_id.trim(),
    }),
  });
  if (!res.ok) {
    throw new Error(
      `inDrive createBinding failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
  const text = await res.text().catch(() => "");
  return parseWriteResponse(text);
}

export async function deleteInDriveBinding(bindingId: string): Promise<void> {
  const cfg = requireConfig();
  const res = await indriveFetch(
    `/fleets/${cfg.fleetId}/bindings/${encodeURIComponent(bindingId)}`,
    { method: "DELETE" }
  );
  if (!res.ok && res.status !== 404) {
    throw new Error(
      `inDrive deleteBinding failed (${res.status}): ${await parseErrorDetail(res)}`
    );
  }
}
