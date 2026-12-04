export type InvoiceCategoryKey =
  | "ASSURANCE"
  | "REPARATION"
  | "LAVAGE"
  | "VIDANGE"
  | "PNEUS"
  | "FOURRIERE_POLICE"
  | "REMORQUAGE"
  | "ADMINISTRATIF"
  | "AUTRE";

export type InvoicePaymentStatus = "UNPAID" | "PAID" | "REJECTED";
export type InvoicePaymentMethod = "VIREMENT" | "ESPECES" | "CHEQUE" | "CARTE" | "ASSURANCE";
export type InvoiceSourceType = "MANUAL_UPLOAD" | "ACCIDENT_CLAIM" | "VEHICLE_EXPENSE" | "VEHICLE_DOC";

export interface InvoiceCategoryDef {
  key: InvoiceCategoryKey;
  label: string;
  shortLabel: string;
  icon: string;
  accentHex: string;
}

export const INVOICE_CATEGORIES: InvoiceCategoryDef[] = [
  { key: "ASSURANCE", label: "Assurance & Sinistres", shortLabel: "Assurance", icon: "🛡️", accentHex: "#38BDF8" },
  { key: "REPARATION", label: "Réparation & Garage", shortLabel: "Réparation", icon: "🔧", accentHex: "#F59E0B" },
  { key: "LAVAGE", label: "Lavage & Nettoyage", shortLabel: "Lavage", icon: "🧼", accentHex: "#22D3EE" },
  { key: "VIDANGE", label: "Vidange & Entretien", shortLabel: "Vidange", icon: "🛢️", accentHex: "#A3F024" },
  { key: "PNEUS", label: "Pneumatiques", shortLabel: "Pneus", icon: "🛞", accentHex: "#A78BFA" },
  { key: "FOURRIERE_POLICE", label: "Fourrière / Police", shortLabel: "Fourrière", icon: "🚔", accentHex: "#FB7185" },
  { key: "REMORQUAGE", label: "Remorquage / Dépannage", shortLabel: "Remorquage", icon: "🚛", accentHex: "#FB923C" },
  { key: "ADMINISTRATIF", label: "Administratif / Vignette / Visite", shortLabel: "Admin", icon: "📄", accentHex: "#60A5FA" },
  { key: "AUTRE", label: "Autre Facturation", shortLabel: "Autre", icon: "🧾", accentHex: "#94A3B8" },
];

export const INVOICE_CATEGORY_MAP: Record<string, InvoiceCategoryDef> = Object.fromEntries(
  INVOICE_CATEGORIES.map((c) => [c.key, c])
);

export const INVOICE_PAYMENT_STATUSES: { key: InvoicePaymentStatus; label: string }[] = [
  { key: "UNPAID", label: "Non payée" },
  { key: "PAID", label: "Payée & Validée" },
  { key: "REJECTED", label: "Rejetée" },
];

export const INVOICE_PAYMENT_METHODS: { key: InvoicePaymentMethod; label: string }[] = [
  { key: "VIREMENT", label: "Virement Bancaire" },
  { key: "ESPECES", label: "Espèces / Caisse" },
  { key: "CHEQUE", label: "Chèque" },
  { key: "CARTE", label: "Carte Bancaire" },
  { key: "ASSURANCE", label: "Prise en charge Assurance" },
];

export const INVOICE_SOURCE_LABELS: Record<string, string> = {
  MANUAL_UPLOAD: "Upload Direct Agent",
  ACCIDENT_CLAIM: "Sinistre & Assurance",
  VEHICLE_EXPENSE: "Frais Flotte",
  VEHICLE_DOC: "Document Véhicule",
};

export const INVOICE_ALLOWED_ROLES = [
  "ADMIN",
  "OPS_MANAGER",
  "FINANCE_OFFICER",
  "FLEET_PERF_MANAGER",
  "FIELD_SUPERVISOR",
];

export const INVOICE_VALIDATOR_ROLES = ["ADMIN", "OPS_MANAGER", "FINANCE_OFFICER"];

export function isInvoiceValidator(role?: string | null): boolean {
  return Boolean(role && INVOICE_VALIDATOR_ROLES.includes(role));
}

export function mapExpenseCategoryToInvoiceCategory(cat?: string | null): InvoiceCategoryKey {
  const upper = String(cat || "").toUpperCase().trim();
  if (upper === "ACCIDENT" || upper === "ASSURANCE") return "ASSURANCE";
  if (upper === "REPAIR" || upper === "REPARATION") return "REPARATION";
  if (upper === "LAVAGE" || upper === "WASH" || upper === "NETTOYAGE") return "LAVAGE";
  if (upper === "MAINTENANCE" || upper === "VIDANGE") return "VIDANGE";
  if (upper === "TIRES" || upper === "PNEUS") return "PNEUS";
  if (upper === "POLICE" || upper === "FOURRIERE" || upper === "FOURRIERE_POLICE") return "FOURRIERE_POLICE";
  if (upper === "TOWING" || upper === "REMORQUAGE") return "REMORQUAGE";
  if (upper === "ADMINISTRATIVE" || upper === "ADMINISTRATIF") return "ADMINISTRATIF";
  return "AUTRE";
}

export function generateInvoiceNumber(prefixDate: Date = new Date()): string {
  const year = prefixDate.getFullYear();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const num = Math.floor(100 + Math.random() * 900);
  return `FAC-${year}-${num}${suffix.slice(0, 2)}`;
}
