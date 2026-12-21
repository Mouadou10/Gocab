import { NextResponse } from "next/server";
import { prisma, flushDatabaseSync } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import { requireAuth } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

function parseContactPhones(raw?: string | null): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      String(raw)
        .split(/[\/,;\n]+/)
        .map((p) => p.trim())
        .filter(Boolean)
    )
  );
}

function normalizePhonesInput(contact_phones: unknown, contact_phone: unknown): string {
  if (Array.isArray(contact_phones)) {
    const cleaned = Array.from(
      new Set(
        contact_phones
          .map((p) => String(p || "").trim())
          .filter(Boolean)
      )
    );
    if (cleaned.length > 0) return cleaned.join(" / ");
  }
  const fallback = parseContactPhones(
    typeof contact_phone === "string" ? contact_phone : ""
  );
  return fallback.join(" / ");
}

function parseGarageContacts(
  contactName?: string | null,
  contactPhone?: string | null
): { name: string; phone: string }[] {
  const phones = parseContactPhones(contactPhone);
  const rawNames = String(contactName || "")
    .split(/\s*\/\s*/)
    .map((n) => n.trim());
  const defaultName = rawNames.find(Boolean) || "";
  if (phones.length === 0) {
    return defaultName ? [{ name: defaultName, phone: "" }] : [];
  }
  return phones.map((phone, idx) => ({
    name: rawNames[idx] !== undefined ? rawNames[idx] || defaultName : defaultName,
    phone,
  }));
}

function normalizeContactsInput(body: any): {
  contact_name: string;
  contact_phone: string;
} {
  if (Array.isArray(body.contacts)) {
    const cleaned = body.contacts
      .map((c: any) => ({
        name: String(c?.name || "").trim(),
        phone: String(c?.phone || "").trim(),
      }))
      .filter((c: { name: string; phone: string }) => c.phone.length > 0);
    if (cleaned.length > 0) {
      const firstName = cleaned.find((c: { name: string; phone: string }) => c.name)?.name || "";
      const namesJoined = cleaned.map((c: { name: string; phone: string }) => c.name || firstName).join(" / ");
      const phonesJoined = cleaned.map((c: { name: string; phone: string }) => c.phone).join(" / ");
      return {
        contact_name: namesJoined,
        contact_phone: phonesJoined,
      };
    }
  }
  return {
    contact_name: String(body.contact_name || "").trim(),
    contact_phone: normalizePhonesInput(body.contact_phones, body.contact_phone),
  };
}

function serializeGarage(g: any) {
  let serviceTypes: string[] = [];
  let defaultPrices: Record<string, number> = {};
  try {
    serviceTypes = JSON.parse(g.service_types || "[]");
  } catch {}
  try {
    defaultPrices = JSON.parse(g.default_prices_json || "{}");
  } catch {}
  return {
    id: g.id,
    name: g.name,
    service_types: Array.isArray(serviceTypes) ? serviceTypes : [],
    city: g.city,
    address: g.address,
    maps_url: g.maps_url || "",
    contact_name: g.contact_name,
    contact_phone: g.contact_phone,
    contact_phones: parseContactPhones(g.contact_phone),
    contacts: parseGarageContacts(g.contact_name, g.contact_phone),
    default_prices: defaultPrices && typeof defaultPrices === "object" ? defaultPrices : {},
    notes: g.notes || "",
    is_active: g.is_active,
    created_by: g.created_by,
    created_at: g.created_at,
    updated_at: g.updated_at,
  };
}

export async function GET(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("active") === "true";

    const garages = await prisma.serviceGarage.findMany({
      where: activeOnly ? { is_active: true } : undefined,
      orderBy: [{ is_active: "desc" }, { name: "asc" }],
    });

    return NextResponse.json({
      success: true,
      garages: garages.map(serializeGarage),
    });
  } catch (error: any) {
    console.error("GET /api/garages error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des garages", details: error?.message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const body = await request.json();
    const name = String(body.name || "").trim();
    const address = String(body.address || "").trim();
    const { contact_name, contact_phone } = normalizeContactsInput(body);
    const city = String(body.city || "Casablanca").trim() || "Casablanca";
    const maps_url = body.maps_url ? String(body.maps_url).trim() : null;
    const notes = body.notes ? String(body.notes).trim() : null;
    const service_types = Array.isArray(body.service_types)
      ? body.service_types.map((s: any) => String(s).trim()).filter(Boolean)
      : ["Vidange", "AdBleu", "Repair"];
    const default_prices =
      body.default_prices && typeof body.default_prices === "object"
        ? body.default_prices
        : {};

    if (!name || !address || !contact_name || !contact_phone) {
      return NextResponse.json(
        { error: "Nom, adresse, personne à contacter et téléphone sont obligatoires." },
        { status: 400 }
      );
    }

    const created = await prisma.serviceGarage.create({
      data: {
        name,
        service_types: JSON.stringify(service_types),
        city,
        address,
        maps_url,
        contact_name,
        contact_phone,
        default_prices_json: JSON.stringify(default_prices),
        notes,
        is_active: true,
        created_by: authResult.user.name || authResult.user.email || "Salma",
      },
    });

    await touchSyncState("settings");
    await flushDatabaseSync();

    return NextResponse.json({
      success: true,
      garage: serializeGarage(created),
    });
  } catch (error: any) {
    console.error("POST /api/garages error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la création du garage", details: error?.message },
      { status: 500 }
    );
  }
}
