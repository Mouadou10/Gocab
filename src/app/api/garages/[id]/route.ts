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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { id } = await context.params;
    const body = await request.json();

    const data: Record<string, any> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.city !== undefined) data.city = String(body.city).trim() || "Casablanca";
    if (body.address !== undefined) data.address = String(body.address).trim();
    if (body.maps_url !== undefined) data.maps_url = body.maps_url ? String(body.maps_url).trim() : null;
    if (Array.isArray(body.contacts)) {
      const normalized = normalizeContactsInput(body);
      if (normalized.contact_name) data.contact_name = normalized.contact_name;
      if (normalized.contact_phone) data.contact_phone = normalized.contact_phone;
    } else {
      if (body.contact_name !== undefined) data.contact_name = String(body.contact_name).trim();
      if (body.contact_phones !== undefined || body.contact_phone !== undefined) {
        data.contact_phone = normalizePhonesInput(body.contact_phones, body.contact_phone);
      }
    }
    if (body.notes !== undefined) data.notes = body.notes ? String(body.notes).trim() : null;
    if (typeof body.is_active === "boolean") data.is_active = body.is_active;
    if (Array.isArray(body.service_types)) {
      data.service_types = JSON.stringify(
        body.service_types.map((s: any) => String(s).trim()).filter(Boolean)
      );
    }
    if (body.default_prices && typeof body.default_prices === "object") {
      data.default_prices_json = JSON.stringify(body.default_prices);
    }

    const updated = await prisma.serviceGarage.update({
      where: { id },
      data,
    });

    await touchSyncState("settings");
    await flushDatabaseSync();

    return NextResponse.json({
      success: true,
      garage: serializeGarage(updated),
    });
  } catch (error: any) {
    console.error("PATCH /api/garages/[id] error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour du garage", details: error?.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const { id } = await context.params;
    await prisma.serviceGarage.delete({ where: { id } });

    await touchSyncState("settings");
    await flushDatabaseSync();

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/garages/[id] error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la suppression du garage", details: error?.message },
      { status: 500 }
    );
  }
}
