/**
 * indrive-perf.ts
 *
 * Shared parser, formatter, and database sync service for inDrive Fleet Management
 * daily driver performance reports (CSV / XLSX / XLS).
 */

import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { parseSpreadsheetFile } from "@/lib/spreadsheet";
import { resolveVehicleFleetManager } from "@/lib/fleet-managers";
import { touchSyncState } from "@/lib/sync";

export const INDRIVE_PERF_LAST_SYNC_KEY = "indrive_perf_last_sync";
export const INDRIVE_PHONE_ALIASES_KEY = "indrive_phone_aliases";

export interface InDrivePhoneAliasEntry {
  inFleetPhoneKey: string;
  inFleetPhone: string;
  gocabPhoneKey: string;
  driverName: string;
  plateNumber: string;
}

export const DEFAULT_INDRIVE_PHONE_ALIASES: Record<string, InDrivePhoneAliasEntry> = {
  "674297842": {
    inFleetPhoneKey: "674297842",
    inFleetPhone: "+212674297842",
    gocabPhoneKey: "660251311",
    driverName: "MOHAMMED GOURCHANE",
    plateNumber: "26518-Y-6",
  },
  "724225199": {
    inFleetPhoneKey: "724225199",
    inFleetPhone: "+212724225199",
    gocabPhoneKey: "658988376",
    driverName: "TARIK BARKA",
    plateNumber: "26609-Y-6",
  },
  "631994171": {
    inFleetPhoneKey: "631994171",
    inFleetPhone: "+212631994171",
    gocabPhoneKey: "656608767",
    driverName: "AZAR EL BADI",
    plateNumber: "40839-Y-6",
  },
  "600464146": {
    inFleetPhoneKey: "600464146",
    inFleetPhone: "+212600464146",
    gocabPhoneKey: "600230066",
    driverName: "DIDI MOHAMED",
    plateNumber: "WW77786",
  },
  "702959666": {
    inFleetPhoneKey: "702959666",
    inFleetPhone: "+212702959666",
    gocabPhoneKey: "652483509",
    driverName: "SALAH EDINE ES SAYYAS",
    plateNumber: "26599-Y-6",
  },
  "707861266": {
    inFleetPhoneKey: "707861266",
    inFleetPhone: "+212707861266",
    gocabPhoneKey: "632218173",
    driverName: "AJANA AYOUB",
    plateNumber: "26514-Y-6",
  },
  "718067081": {
    inFleetPhoneKey: "718067081",
    inFleetPhone: "+212718067081",
    gocabPhoneKey: "612712101",
    driverName: "DARNOUNI HICHAM",
    plateNumber: "39448-Y-6",
  },
  "664642236": {
    inFleetPhoneKey: "664642236",
    inFleetPhone: "+212664642236",
    gocabPhoneKey: "660285263",
    driverName: "KHALID BOUZINE",
    plateNumber: "43884-Y-6",
  },
  "666477168": {
    inFleetPhoneKey: "666477168",
    inFleetPhone: "+212666477168",
    gocabPhoneKey: "661408501",
    driverName: "LAMSADAK SAID",
    plateNumber: "39686-Y-6",
  },
  "619536017": {
    inFleetPhoneKey: "619536017",
    inFleetPhone: "+212619536017",
    gocabPhoneKey: "777690520",
    driverName: "HASSINE HAMZA",
    plateNumber: "43999-Y-6",
  },
  "718547582": {
    inFleetPhoneKey: "718547582",
    inFleetPhone: "+212718547582",
    gocabPhoneKey: "667969943",
    driverName: "ABDELMOUNAIM ABID",
    plateNumber: "44086-Y-6",
  },
  "655415301": {
    inFleetPhoneKey: "655415301",
    inFleetPhone: "+212655415301",
    gocabPhoneKey: "713514124",
    driverName: "NAJEH OTMANE",
    plateNumber: "WW77777",
  },
  "783432095": {
    inFleetPhoneKey: "783432095",
    inFleetPhone: "+212783432095",
    gocabPhoneKey: "624591709",
    driverName: "ISNAD OUSSAMA",
    plateNumber: "39685-Y-6",
  },
  "624242615": {
    inFleetPhoneKey: "624242615",
    inFleetPhone: "+212624242615",
    gocabPhoneKey: "663170883",
    driverName: "RAYAN ABDEL-ALI",
    plateNumber: "WW77795",
  },
  "242871499": {
    inFleetPhoneKey: "242871499",
    inFleetPhone: "+21242871499",
    gocabPhoneKey: "642871499",
    driverName: "LMIR LMASLOHI",
    plateNumber: "21530-Y-6",
  },
  "656667911": {
    inFleetPhoneKey: "656667911",
    inFleetPhone: "+212656667911",
    gocabPhoneKey: "661738607",
    driverName: "ABDELLAH CHAKIR",
    plateNumber: "26517-Y-6",
  },
  "608968226": {
    inFleetPhoneKey: "608968226",
    inFleetPhone: "+212608968226",
    gocabPhoneKey: "674310413",
    driverName: "ELMOSTAFA ANAFLOUS",
    plateNumber: "44193-Y-6",
  },
  "633286972": {
    inFleetPhoneKey: "633286972",
    inFleetPhone: "+212633286972",
    gocabPhoneKey: "604639271",
    driverName: "AYOUB ZDID",
    plateNumber: "26604-Y-6",
  },
  "774788100": {
    inFleetPhoneKey: "774788100",
    inFleetPhone: "+212774788100",
    gocabPhoneKey: "663170883",
    driverName: "RAYAN ABDEL-ALI",
    plateNumber: "WW77795",
  },
  "607819090": {
    inFleetPhoneKey: "607819090",
    inFleetPhone: "+212607819090",
    gocabPhoneKey: "601418501",
    driverName: "Abdelhakim  charaf",
    plateNumber: "WW77792",
  },
  "612889116": {
    inFleetPhoneKey: "612889116",
    inFleetPhone: "+212612889116",
    gocabPhoneKey: "788238775",
    driverName: "aitougni yassine",
    plateNumber: "WW77793",
  },
};

export async function loadInDrivePhoneAliases(): Promise<Record<string, InDrivePhoneAliasEntry>> {
  const merged: Record<string, InDrivePhoneAliasEntry> = { ...DEFAULT_INDRIVE_PHONE_ALIASES };
  try {
    const setting = await prisma.setting.findUnique({
      where: { key: INDRIVE_PHONE_ALIASES_KEY },
    });
    if (setting?.value) {
      const parsed = JSON.parse(setting.value);
      if (parsed && typeof parsed === "object") {
        for (const [rawKey, rawVal] of Object.entries(parsed)) {
          if (!rawVal || typeof rawVal !== "object") continue;
          const v = rawVal as Partial<InDrivePhoneAliasEntry>;
          const key = extractPhoneKey(v.inFleetPhoneKey || rawKey);
          if (!key) continue;
          merged[key] = {
            inFleetPhoneKey: key,
            inFleetPhone: v.inFleetPhone || sanitizePhoneDisplay(key),
            gocabPhoneKey: extractPhoneKey(v.gocabPhoneKey || ""),
            driverName: String(v.driverName || "").trim(),
            plateNumber: String(v.plateNumber || "").trim(),
          };
        }
      }
    }
  } catch {}
  return merged;
}

export interface ParsedInDrivePerfRow {
  dateKey: string;
  driverName: string;
  phoneRaw: string;
  phoneSanitized: string;
  phoneKey: string;
  plateNumber: string | null;
  vehicleModel: string | null;
  trips: number;
  orders: number;
  tenders?: number;
  gmvMad: number;
  netGmvMad: number;
  supplyMinutes: number;
  distanceKm: number;
}

/**
 * Extracts normalized 9-digit Moroccan phone key, stripping `_4431` suffixes first.
 */
export function extractPhoneKey(raw: string | null | undefined): string {
  if (!raw) return "";
  const head = String(raw).trim().split("_")[0] || "";
  const digits = head.replace(/\D/g, "");
  if (digits.length >= 9) {
    // Handle trailing 2-digit duplicate suffixes appended by inDrive (e.g. 21272263316502 -> 12+2 digits)
    if (digits.startsWith("212") && digits.length > 12) {
      return digits.slice(3, 12);
    }
    return digits.slice(-9);
  }
  return digits;
}

export function sanitizePhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return "";
  const key = extractPhoneKey(raw);
  if (key.length === 9) return `+212${key}`;
  return String(raw).trim();
}

export function normalizePlate(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .replace(/[يى]/g, "Y")
    .replace(/ب/g, "B")
    .replace(/[أإآا]/g, "A")
    .replace(/د/g, "D")
    .replace(/ه/g, "H")
    .replace(/و/g, "W")
    .replace(/ط/g, "T")
    .toUpperCase()
    .replace(/^MA[-\s]*/i, "")
    .replace(/[\s\-_]/g, "");
}

export function normalizeName(raw: string | null | undefined): string {
  if (!raw) return "";
  return String(raw)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses DD.MM.YYYY, YYYY-MM-DD, DD/MM/YYYY, ISO timestamps, or Excel serial numbers -> "YYYY-MM-DD".
 */
export function parseInDriveDateKey(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 25000 && raw < 90000) {
    const epochMs = Date.UTC(1899, 11, 30) + Math.round(raw * 86400_000);
    return new Date(epochMs).toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (!str) return null;

  // Numeric Excel serial passed as string
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const serial = parseFloat(str);
    if (serial > 25000 && serial < 90000) {
      const epochMs = Date.UTC(1899, 11, 30) + Math.round(serial * 86400_000);
      return new Date(epochMs).toISOString().slice(0, 10);
    }
  }

  // DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    const year = dmy[3];
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  // YYYY-MM-DD or YYYY.MM.DD or YYYY/MM/DD
  const ymd = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymd) {
    const year = ymd[1];
    const month = ymd[2].padStart(2, "0");
    const day = ymd[3].padStart(2, "0");
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Parses supply time formats like "10h 31m", "0h 48m", "45m", "10:31", "10:31:00",
 * or decimal hours (10.5) into integer minutes.
 */
export function parseSupplyMinutes(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw <= 0) return 0;
    // Excel fraction of a day (0..1) -> minutes; otherwise assume decimal hours
    return raw < 1 ? Math.round(raw * 1440) : Math.round(raw * 60);
  }
  const str = String(raw).trim().toLowerCase();
  if (!str || str === "-" || str === "0") return 0;

  // "10h 31m" / "10 h 31 min" / "10h" / "45m"
  const hMatch = str.match(/(\d+(?:[.,]\d+)?)\s*h/);
  const mMatch = str.match(/(\d+(?:[.,]\d+)?)\s*m/);
  if (hMatch || mMatch) {
    const hours = hMatch ? parseFloat(hMatch[1].replace(",", ".")) : 0;
    const mins = mMatch ? parseFloat(mMatch[1].replace(",", ".")) : 0;
    return Math.max(0, Math.round(hours * 60 + mins));
  }

  // "HH:MM:SS" or "HH:MM"
  const colon = str.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colon) {
    const h = parseInt(colon[1], 10) || 0;
    const m = parseInt(colon[2], 10) || 0;
    const s = parseInt(colon[3] || "0", 10) || 0;
    return Math.max(0, Math.round(h * 60 + m + s / 60));
  }

  // Plain numeric string (decimal hours)
  const num = parseFloat(str.replace(/[^0-9.,-]/g, "").replace(",", "."));
  if (Number.isFinite(num) && num > 0) {
    return Math.round(num * 60);
  }
  return 0;
}

export function formatSupplyMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function parseNum(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  let str = String(raw).trim();
  if (!str || str === "-") return 0;
  str = str.replace(/\s+/g, "").replace(/[^0-9.,-]/g, "");
  // Handle European decimal comma when no dot is present
  if (str.includes(",") && !str.includes(".")) {
    str = str.replace(",", ".");
  } else if (str.includes(",") && str.includes(".")) {
    // Strip thousands separator
    str = str.replace(/,/g, "");
  }
  const n = parseFloat(str);
  return Number.isFinite(n) ? n : 0;
}

function findColumn(headers: string[], candidates: string[]): string | null {
  const normHeaders = headers.map((h) => ({
    raw: h,
    norm: h.toLowerCase().replace(/[^a-z0-9]/g, ""),
  }));
  // Exact match first
  for (const c of candidates) {
    const nc = c.toLowerCase().replace(/[^a-z0-9]/g, "");
    const hit = normHeaders.find((h) => h.norm === nc);
    if (hit) return hit.raw;
  }
  // Substring match fallback
  for (const c of candidates) {
    const nc = c.toLowerCase().replace(/[^a-z0-9]/g, "");
    const hit = normHeaders.find((h) => h.norm.includes(nc));
    if (hit) return hit.raw;
  }
  return null;
}

/**
 * Resolves a human-readable fleet manager label for a GoCab Vehicle record.
 * Handles Ahmed Elkabba (Casablanca3) + Mehdi Elyattouti + Mohamed Aziz.
 */
export function resolveManagerLabel(vehicle: {
  plate_number?: string | null;
  assigned_supervisor?: string | null;
  assigned_collector?: string | null;
}): "Mehdi Elyattouti" | "Mohamed Aziz" | "Ahmed Elkabba" {
  const sup = `${vehicle.assigned_supervisor || ""} ${vehicle.assigned_collector || ""}`.toLowerCase();
  if (sup.includes("elkabba") || sup.includes("kabba")) {
    return "Ahmed Elkabba";
  }
  const resolved = resolveVehicleFleetManager(vehicle);
  return resolved === "mehdi elyattouti" ? "Mehdi Elyattouti" : "Mohamed Aziz";
}

export async function parseInDrivePerfSpreadsheet(file: File): Promise<{
  rows: ParsedInDrivePerfRow[];
  headers: string[];
  totalRawRows: number;
  skippedRows: number;
}> {
  const { rows } = await parseSpreadsheetFile(file);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  if (!rows.length) {
    return { rows: [], headers, totalRawRows: 0, skippedRows: 0 };
  }

  const colDate = findColumn(headers, ["date", "jour", "day", "period"]);
  const colName = findColumn(headers, ["name", "driver name", "driver", "chauffeur", "fullname"]);
  const colPhone = findColumn(headers, ["phone number", "phone", "telephone", "téléphone", "tel", "gsm"]);
  const colVehicle = findColumn(headers, ["vehicle", "car", "car model", "model", "modele", "modèle"]);
  const colPlate = findColumn(headers, ["plate number", "car plate", "plate", "matricule", "immatriculation"]);
  const colGmvMad = findColumn(headers, ["gmv, mad", "gmv mad", "gross gmv, mad", "gross gmv", "gmv"]);
  const colNetGmvMad = findColumn(headers, [
    "net income, mad",
    "net income mad",
    "net gmv, mad",
    "net gmv mad",
    "net gmv",
    "revenu net",
    "net income",
  ]);
  const colSupply = findColumn(headers, [
    "supply hours",
    "supply time",
    "online hours",
    "online time",
    "time online",
    "hours online",
    "heures en ligne",
    "supply",
  ]);
  const colOrders = findColumn(headers, ["orders", "total orders", "commandes"]);
  const colTenders = findColumn(headers, ["number_of_tenders", "tenders", "bids", "offres"]);
  const colTrips = findColumn(headers, [
    "rides",
    "completed rides",
    "trips",
    "completed trips",
    "number of trips",
    "courses",
  ]);
  const colDistance = findColumn(headers, [
    "distance, km",
    "distance (km)",
    "distance km",
    "distance",
    "km",
  ]);

  const parsed: ParsedInDrivePerfRow[] = [];
  let skippedRows = 0;

  for (const r of rows) {
    const rawDate = colDate ? r[colDate] : "";
    const dateKey = parseInDriveDateKey(rawDate);
    const phoneRaw = colPhone ? String(r[colPhone] || "").trim() : "";
    const driverName = colName ? String(r[colName] || "").trim() : "";
    const plateNumber = colPlate ? String(r[colPlate] || "").trim() || null : null;
    const phoneKey = extractPhoneKey(phoneRaw) || normalizePlate(plateNumber);

    if (!dateKey || !phoneKey || (!driverName && !phoneRaw && !plateNumber)) {
      skippedRows++;
      continue;
    }

    parsed.push({
      dateKey,
      driverName: driverName || phoneRaw || plateNumber || "Inconnu",
      phoneRaw,
      phoneSanitized: sanitizePhoneDisplay(phoneRaw) || phoneRaw,
      phoneKey,
      plateNumber,
      vehicleModel: colVehicle ? String(r[colVehicle] || "").trim() || null : null,
      trips: Math.max(0, Math.round(parseNum(colTrips ? r[colTrips] : 0))),
      orders: Math.max(0, Math.round(parseNum(colOrders ? r[colOrders] : 0))),
      tenders: Math.max(0, Math.round(parseNum(colTenders ? r[colTenders] : 0))),
      gmvMad: Math.max(0, Math.round(parseNum(colGmvMad ? r[colGmvMad] : 0) * 100) / 100),
      netGmvMad: Math.max(0, Math.round(parseNum(colNetGmvMad ? r[colNetGmvMad] : 0) * 100) / 100),
      supplyMinutes: parseSupplyMinutes(colSupply ? r[colSupply] : 0),
      distanceKm: Math.max(0, Math.round(parseNum(colDistance ? r[colDistance] : 0) * 100) / 100),
    });
  }

  return { rows: parsed, headers, totalRawRows: rows.length, skippedRows };
}

export async function syncInDrivePerfRows(parsedRows: ParsedInDrivePerfRow[]): Promise<{
  syncedRecords: number;
  matchedVehicles: number;
  matchedDrivers: number;
  dateMin: string | null;
  dateMax: string | null;
  uniqueDrivers: number;
}> {
  if (!parsedRows.length) {
    return {
      syncedRecords: 0,
      matchedVehicles: 0,
      matchedDrivers: 0,
      dateMin: null,
      dateMax: null,
      uniqueDrivers: 0,
    };
  }

  // Load GoCab fleet & driver profiles once in parallel
  const [vehicles, driverProfiles, phoneAliases] = await Promise.all([
    prisma.vehicle.findMany({
      where: { is_archived: false },
      select: {
        id: true,
        plate_number: true,
        make_model: true,
        status: true,
        assigned_driver_name: true,
        assigned_driver_phone: true,
        assigned_supervisor: true,
        assigned_collector: true,
      },
    }),
    prisma.driverProfile.findMany({
      where: { is_archived: false },
      select: {
        id: true,
        fullName: true,
        phoneSanitized: true,
        assignedVehicleId: true,
      },
    }),
    loadInDrivePhoneAliases(),
  ]);

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const vehicleByPhone = new Map<string, (typeof vehicles)[0]>();
  const vehicleByPlate = new Map<string, (typeof vehicles)[0]>();
  const vehicleByName = new Map<string, (typeof vehicles)[0]>();
  for (const v of vehicles) {
    const pk = extractPhoneKey(v.assigned_driver_phone);
    if (pk) vehicleByPhone.set(pk, v);
    const pl = normalizePlate(v.plate_number);
    if (pl) vehicleByPlate.set(pl, v);
    const nm = normalizeName(v.assigned_driver_name);
    if (nm) vehicleByName.set(nm, v);
  }

  const profileByPhone = new Map<string, (typeof driverProfiles)[0]>();
  const profileByName = new Map<string, (typeof driverProfiles)[0]>();
  for (const d of driverProfiles) {
    const pk = extractPhoneKey(d.phoneSanitized);
    if (pk) profileByPhone.set(pk, d);
    const nm = normalizeName(d.fullName);
    if (nm) profileByName.set(nm, d);
  }

  // Register inFleet phone aliases so mismatched numbers always resolve to the GoCab driver & vehicle
  for (const alias of Object.values(phoneAliases)) {
    const aliasKey = extractPhoneKey(alias.inFleetPhoneKey);
    if (!aliasKey) continue;
    const matchedProfile =
      (alias.gocabPhoneKey ? profileByPhone.get(alias.gocabPhoneKey) : undefined) ||
      profileByName.get(normalizeName(alias.driverName));
    if (matchedProfile && !profileByPhone.has(aliasKey)) {
      profileByPhone.set(aliasKey, matchedProfile);
    }
    const matchedVehicle =
      (alias.gocabPhoneKey ? vehicleByPhone.get(alias.gocabPhoneKey) : undefined) ||
      (alias.plateNumber ? vehicleByPlate.get(normalizePlate(alias.plateNumber)) : undefined) ||
      (matchedProfile?.assignedVehicleId ? vehicleById.get(matchedProfile.assignedVehicleId) : undefined) ||
      vehicleByName.get(normalizeName(alias.driverName));
    if (matchedVehicle && !vehicleByPhone.has(aliasKey)) {
      vehicleByPhone.set(aliasKey, matchedVehicle);
    }
  }

  // Deduplicate & aggregate duplicate (dateKey, phoneKey) entries within the same import
  const aggMap = new Map<string, ParsedInDrivePerfRow>();
  for (const row of parsedRows) {
    const key = `${row.dateKey}|${row.phoneKey}`;
    const existing = aggMap.get(key);
    if (!existing) {
      aggMap.set(key, { ...row, tenders: row.tenders ?? 0 });
    } else {
      existing.trips += row.trips;
      existing.orders += row.orders;
      existing.tenders = (existing.tenders ?? 0) + (row.tenders ?? 0);
      existing.gmvMad = Math.round((existing.gmvMad + row.gmvMad) * 100) / 100;
      existing.netGmvMad = Math.round((existing.netGmvMad + row.netGmvMad) * 100) / 100;
      existing.supplyMinutes += row.supplyMinutes;
      existing.distanceKm = Math.round((existing.distanceKm + row.distanceKm) * 100) / 100;
      if (!existing.plateNumber && row.plateNumber) existing.plateNumber = row.plateNumber;
      if (!existing.vehicleModel && row.vehicleModel) existing.vehicleModel = row.vehicleModel;
    }
  }

  const aggregated = Array.from(aggMap.values());
  let matchedVehicles = 0;
  let matchedDrivers = 0;
  let dateMin: string | null = null;
  let dateMax: string | null = null;
  const uniquePhoneKeys = new Set<string>();

  const upsertPayloads = aggregated.map((row) => {
    uniquePhoneKeys.add(row.phoneKey);
    if (!dateMin || row.dateKey < dateMin) dateMin = row.dateKey;
    if (!dateMax || row.dateKey > dateMax) dateMax = row.dateKey;

    const normPlate = normalizePlate(row.plateNumber);
    const normName = normalizeName(row.driverName);

    const profile =
      profileByPhone.get(row.phoneKey) || profileByName.get(normName) || null;
    const vehicle =
      vehicleByPhone.get(row.phoneKey) ||
      (normPlate ? vehicleByPlate.get(normPlate) : undefined) ||
      (profile?.assignedVehicleId ? vehicleById.get(profile.assignedVehicleId) : undefined) ||
      vehicleByName.get(normName) ||
      null;

    if (profile) matchedDrivers++;
    if (vehicle) matchedVehicles++;

    const fleetManager = vehicle ? resolveManagerLabel(vehicle) : "Non assigné";

    return {
      dateKey: row.dateKey,
      phoneKey: row.phoneKey,
      driverName: row.driverName,
      phoneSanitized: row.phoneSanitized,
      plateNumber: vehicle?.plate_number || row.plateNumber || null,
      vehicleModel: vehicle?.make_model || row.vehicleModel || null,
      driverProfileId: profile?.id || null,
      vehicleId: vehicle?.id || null,
      fleetManager,
      trips: row.trips,
      orders: row.orders,
      tenders: row.tenders ?? 0,
      gmvMad: row.gmvMad,
      netGmvMad: row.netGmvMad,
      supplyMinutes: row.supplyMinutes,
      distanceKm: row.distanceKm,
    };
  });

  // Batch upserts using multi-row SQLite INSERT ... ON CONFLICT DO UPDATE
  // (all 1,328 rows finish in ~15 round-trips instead of 1,328 individual HTTP calls!)
  const sqlEsc = (val: string | null | undefined): string => {
    if (val === null || val === undefined) return "NULL";
    return `'${String(val).replace(/'/g, "''")}'`;
  };
  const nowIso = new Date().toISOString();
  const BATCH_SIZE = 50;
  for (let i = 0; i < upsertPayloads.length; i += BATCH_SIZE) {
    const batch = upsertPayloads.slice(i, i + BATCH_SIZE);
    const valuesSql = batch
      .map(
        (item) =>
          `(lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),${sqlEsc(
            item.dateKey
          )},${sqlEsc(item.driverName)},${sqlEsc(item.phoneSanitized)},${sqlEsc(
            item.phoneKey
          )},${sqlEsc(item.plateNumber)},${sqlEsc(item.vehicleModel)},${sqlEsc(item.driverProfileId)},${sqlEsc(item.vehicleId)},${sqlEsc(item.fleetManager)},${item.trips},${item.orders},${item.tenders},${item.gmvMad},${item.netGmvMad},${item.supplyMinutes},${item.distanceKm},${sqlEsc(nowIso)})`
      )
      .join(",\n");

    const sql = `INSERT INTO "InDriveDailyPerf" (
      "id","dateKey","driverName","phoneSanitized","phoneKey","plateNumber","vehicleModel",
      "driverProfileId","vehicleId","fleetManager","trips","orders","tenders","gmvMad","netGmvMad",
      "supplyMinutes","distanceKm","updatedAt"
    ) VALUES ${valuesSql}
    ON CONFLICT("dateKey","phoneKey") DO UPDATE SET
      "driverName"=excluded."driverName",
      "phoneSanitized"=excluded."phoneSanitized",
      "plateNumber"=excluded."plateNumber",
      "vehicleModel"=excluded."vehicleModel",
      "driverProfileId"=excluded."driverProfileId",
      "vehicleId"=excluded."vehicleId",
      "fleetManager"=excluded."fleetManager",
      "trips"=excluded."trips",
      "orders"=excluded."orders",
      "tenders"=excluded."tenders",
      "gmvMad"=excluded."gmvMad",
      "netGmvMad"=excluded."netGmvMad",
      "supplyMinutes"=excluded."supplyMinutes",
      "distanceKm"=excluded."distanceKm",
      "updatedAt"=excluded."updatedAt"`;

    let lastErr: any = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await prisma.$executeRawUnsafe(sql);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
    if (lastErr) throw lastErr;
  }

  const syncMeta = {
    lastSyncedAt: new Date().toISOString(),
    syncedRecords: upsertPayloads.length,
    uniqueDrivers: uniquePhoneKeys.size,
    dateMin,
    dateMax,
  };

  await prisma.setting.upsert({
    where: { key: INDRIVE_PERF_LAST_SYNC_KEY },
    create: { key: INDRIVE_PERF_LAST_SYNC_KEY, value: JSON.stringify(syncMeta) },
    update: { value: JSON.stringify(syncMeta) },
  });

  await touchSyncState("collections").catch((err) =>
    console.warn("inDrive touchSyncState warning:", err)
  );
  await flushDatabaseSync().catch((err) =>
    console.warn("inDrive flushDatabaseSync warning:", err)
  );

  return {
    syncedRecords: upsertPayloads.length,
    matchedVehicles,
    matchedDrivers,
    dateMin,
    dateMax,
    uniqueDrivers: uniquePhoneKeys.size,
  };
}

function addDaysUtcKey(dateKey: string, delta: number): string {
  const dt = new Date(`${dateKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

/**
 * Pulls daily performance CSV reports directly from inDrive Fleet M2M API v1
 * and upserts them into InDriveDailyPerf (including tenders).
 */
export async function syncInDrivePerfFromM2mApi(opts?: {
  fromDate?: string;
  toDate?: string;
  days?: number;
}): Promise<{
  syncedRecords: number;
  matchedVehicles: number;
  matchedDrivers: number;
  uniqueDrivers: number;
  dateMin: string | null;
  dateMax: string | null;
  syncedDates: string[];
  missingDates: string[];
  totalTenders: number;
  totalTrips: number;
  totalGmvMad: number;
  totalNetGmvMad: number;
}> {
  const {
    fetchInDriveDailyReportCsv,
    parseInDriveM2mReportCsv,
  } = await import("@/lib/services/indriveM2mClient");

  const yesterday = addDaysUtcKey(new Date().toISOString().slice(0, 10), -1);
  const days = Math.min(150, Math.max(1, Math.round(opts?.days ?? 7)));

  const toDate =
    opts?.toDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.toDate) ? opts.toDate : yesterday;
  const fromDate =
    opts?.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.fromDate)
      ? opts.fromDate
      : addDaysUtcKey(toDate, -(days - 1));

  const safeFrom = fromDate <= toDate ? fromDate : toDate;
  const safeTo = fromDate <= toDate ? toDate : fromDate;

  const dateKeys: string[] = [];
  let cur = safeFrom;
  while (cur <= safeTo && dateKeys.length < 150) {
    dateKeys.push(cur);
    cur = addDaysUtcKey(cur, 1);
  }

  const allRows: ParsedInDrivePerfRow[] = [];
  const syncedDates: string[] = [];
  const missingDates: string[] = [];

  const CONCURRENCY = 4;
  for (let i = 0; i < dateKeys.length; i += CONCURRENCY) {
    const chunk = dateKeys.slice(i, i + CONCURRENCY);
    const fetched = await Promise.all(
      chunk.map(async (dk) => {
        const res = await fetchInDriveDailyReportCsv(dk);
        return { dk, res };
      })
    );
    for (const { dk, res } of fetched) {
      if (res.status === 404 || !res.csv) {
        missingDates.push(dk);
        continue;
      }
      const parsed = parseInDriveM2mReportCsv(dk, res.csv);
      if (parsed.length > 0) {
        allRows.push(...parsed);
        syncedDates.push(dk);
      } else {
        missingDates.push(dk);
      }
    }
  }

  let totalTenders = 0;
  let totalTrips = 0;
  let totalGmvMad = 0;
  let totalNetGmvMad = 0;
  for (const r of allRows) {
    totalTenders += r.tenders ?? 0;
    totalTrips += r.trips;
    totalGmvMad += r.gmvMad;
    totalNetGmvMad += r.netGmvMad;
  }

  const stats = await syncInDrivePerfRows(allRows);
  return {
    ...stats,
    syncedDates,
    missingDates,
    totalTenders,
    totalTrips,
    totalGmvMad: Math.round(totalGmvMad * 100) / 100,
    totalNetGmvMad: Math.round(totalNetGmvMad * 100) / 100,
  };
}
