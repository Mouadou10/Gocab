/**
 * Casablanca–Rabat Corridor & Surrounding Small Cities Classifier
 * Used to filter NEW_LEADS in KanbanBoard/KanbanColumn and classify out-of-zone leads.
 */

export type ZoneFilterValue =
  | "CASA_RABAT_ZONE"
  | "CASABLANCA"
  | "RABAT_SALE_TEMARA"
  | "AXE_COTIER"
  | "ENVIRONS_CASA"
  | "ALL";

export type LeadZoneBucket =
  | "CASABLANCA"
  | "RABAT_SALE_TEMARA"
  | "AXE_COTIER"
  | "ENVIRONS_CASA"
  | "OUT_OF_ZONE"
  | "UNKNOWN";

export function normalizeCityText(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CASABLANCA_PATTERNS: RegExp[] = [
  /\bcasablanca\b/,
  /\bcasa\b/,
  /\bcassa\b/,
  /\bcaza\b/,
  /\bcaze\b/,
  /\bcas\b/,
  /\bcaz\b/,
  /\bkaza\b/,
  /\bdar\s*el?\s*bida\b/,
  /\banfa\b/,
  /\bain\s*chok\b/,
  /\bain\s*chock\b/,
  /\bain\s*sebaa\b/,
  /\broches?\s*noires?\b/,
  /\bsidi\s*maarouf\b/,
  /\bsidi\s*bernoussi\b/,
  /\bsidi\s*moumen\b/,
  /\bsidi\s*othmane\b/,
  /\bmaarif\b/,
  /\blis+as+efa\b/,
  /\blissasfa\b/,
  /\boulfa\b/,
  /\bolfa\b/,
  /\bhay\s*hassani\b/,
  /\bhay\s*mohammadi\b/,
  /\bderb\s*sultan\b/,
  /\bsbata\b/,
  /\bmers\s*sultan\b/,
  /\bcalifornie\b/,
  /\bbourgogne\b/,
  /الدار\s*البيضاء/,
  /الدارالبيضاء/,
  /الداربيضاء/,
  /الدار\s*تلبيضاء/,
  /دار\s*البيضاء/,
  /دارلبيضاء/,
  /لدار\s*البيضاء/,
  /للدار\s*البيضاء/,
  /كازابلانكا/,
  /كازا/,
  /حي\s*حسني/,
  /سيدي\s*معروف/,
  /عين\s*الشق/,
  /عين\s*السبع/,
];

const AXE_COTIER_PATTERNS: RegExp[] = [
  /\bmoham+ed+i+a\b/,
  /\bmoham+ad+i+y?a\b/,
  /\bmoh+mad+i+y?a\b/,
  /\bmoham+adya\b/,
  /\bbouznika\b/,
  /\bskhirat+e?\b/,
  /\bskhayrat\b/,
  /\bben\s*slimane?\b/,
  /\bbenslimane?\b/,
  /\bcamp\s*boulhaut\b/,
  /\bain\s*atti[qk]\b/,
  /\bain\s*atik\b/,
  /\bmansouria\b/,
  /المحمديه/,
  /محمديه/,
  /بوزنيقه/,
  /الصخيرات/,
  /صخيرات/,
  /بن\s*سليمان/,
  /بنسليمان/,
  /عين\s*عتيق/,
];

const RABAT_SALE_TEMARA_PATTERNS: RegExp[] = [
  /\brabat\b/,
  /\brbat\b/,
  /\bsale\b/,
  /\bsala\b/,
  /\bsla\b/,
  /\bsali\b/,
  /\btemara\b/,
  /\btamara\b/,
  /\btamesna\b/,
  /\btamsna\b/,
  /\btemasna\b/,
  /\bharhoura\b/,
  /\bain\s*(el\s*)?aouda\b/,
  /\bbou?knadel\b/,
  /\bsidi\s*allal\s*(el\s*)?bahraoui\b/,
  /\ballal\s*(el\s*)?bahraoui\b/,
  /\bsala\s*al\s*jadida\b/,
  /\bsala\s*el\s*jadida\b/,
  /الرباط/,
  /رباط/,
  /سلا/,
  /تماره/,
  /تامسنا/,
  /عين\s*عوده/,
  /بوقنادل/,
  /علال\s*البحراوي/,
  /الهرهوره/,
];

const ENVIRONS_CASA_PATTERNS: RegExp[] = [
  /\bbous+koura\b/,
  /\bbos+akora\b/,
  /\bnouaceur\b/,
  /\bnouacer\b/,
  /\bnawasar\b/,
  /\bmediouna\b/,
  /\bmediuna\b/,
  /\btit\s*mellil\b/,
  /\bdar\s*bou?az+a\b/,
  /\bderoua\b/,
  /\bdarwa\b/,
  /\bberr?e?chid+e?\b/,
  /\bbar+chid+e?\b/,
  /\b(had\s*)?soualem\b/,
  /\bhad\s*so?ualem\b/,
  /\bbir\s*jdid\b/,
  /\bsidi\s*rahal\b/,
  /\bsidi\s*hajjaj\b/,
  /\btamaris\b/,
  /\berrahma\b/,
  /\brahma\b/,
  /\bain\s*harrouda\b/,
  /\bzenata\b/,
  /\bchellalat\b/,
  /\boulad\s*saleh\b/,
  /\bouled\s*saleh\b/,
  /بوسكوره/,
  /النواصر/,
  /مديونه/,
  /تيط\s*مليل/,
  /دار\s*بوعزه/,
  /الدروه/,
  /برشيد/,
  /حد\s*السوالم/,
  /حد\s*سولم/,
  /السوالم/,
  /سوالم/,
  /سيدي\s*رحال/,
  /سيدي\s*حجاج/,
  /بئر\s*جديد/,
  /عين\s*حروده/,
  /الرحمه/,
];

export function classifyLeadZone(city?: string | null): LeadZoneBucket {
  const norm = normalizeCityText(city);
  if (!norm) return "UNKNOWN";

  if (CASABLANCA_PATTERNS.some((rx) => rx.test(norm))) return "CASABLANCA";
  if (AXE_COTIER_PATTERNS.some((rx) => rx.test(norm))) return "AXE_COTIER";
  if (RABAT_SALE_TEMARA_PATTERNS.some((rx) => rx.test(norm))) return "RABAT_SALE_TEMARA";
  if (ENVIRONS_CASA_PATTERNS.some((rx) => rx.test(norm))) return "ENVIRONS_CASA";

  return "OUT_OF_ZONE";
}

export function isInCasaRabatZone(city?: string | null): boolean {
  const bucket = classifyLeadZone(city);
  return (
    bucket === "CASABLANCA" ||
    bucket === "AXE_COTIER" ||
    bucket === "RABAT_SALE_TEMARA" ||
    bucket === "ENVIRONS_CASA"
  );
}

export function matchesNewLeadsZoneFilter(
  city: string | null | undefined,
  filter: ZoneFilterValue
): boolean {
  if (filter === "ALL") return true;
  const bucket = classifyLeadZone(city);
  if (filter === "CASA_RABAT_ZONE") {
    return (
      bucket === "CASABLANCA" ||
      bucket === "AXE_COTIER" ||
      bucket === "RABAT_SALE_TEMARA" ||
      bucket === "ENVIRONS_CASA"
    );
  }
  return bucket === filter;
}
