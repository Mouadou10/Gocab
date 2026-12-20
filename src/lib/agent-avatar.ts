export type AvatarGender = "female" | "male";
export type AvatarAgeGroup = "young" | "pro" | "senior";
export type AvatarTrait =
  | "PERFECTIONIST"
  | "CLOSER"
  | "HUSTLER"
  | "STRATEGIST"
  | "PROTECTOR";

export type AvatarFaceShape = "oval" | "round" | "sharp";
export type AvatarExpression = "smile" | "confident" | "focused";
export type AvatarEyebrowStyle = "natural" | "arched" | "bold";
export type AvatarHairStyle =
  | "bob_streak"
  | "waves"
  | "ponytail"
  | "curly"
  | "fade"
  | "side_part"
  | "buzz"
  | "hijab";

export type AvatarOutfitStyle =
  | "patterned"
  | "blazer"
  | "gocab_polo"
  | "hoodie"
  | "shirt";

export type AvatarAccessory =
  | "none"
  | "hoops"
  | "choker"
  | "glasses"
  | "sunglasses"
  | "headset";

export interface AgentAvatarConfig {
  gender: AvatarGender;
  ageGroup: AvatarAgeGroup;
  trait: AvatarTrait;
  desiredLife: string;
  skinTone: string;
  skinGlow: number;
  faceShape: AvatarFaceShape;
  expression: AvatarExpression;
  freckles: boolean;
  eyeColor: string;
  eyebrowStyle: AvatarEyebrowStyle;
  hairStyle: AvatarHairStyle;
  hairColor: string;
  hairHighlightColor: string;
  outfitStyle: AvatarOutfitStyle;
  outfitColor: string;
  accessory: AvatarAccessory;
  signatureColor: string;
  updatedAt?: string;
}

export const AGENT_COLOR_PALETTE: { hex: string; label: string }[] = [
  { hex: "#F472B6", label: "Rose Pastel (Kaoutar)" },
  { hex: "#A21CAF", label: "Rose Magenta Foncé (Nour)" },
  { hex: "#E11D48", label: "Rose Framboise Vif (Salma)" },
  { hex: "#1E3A5F", label: "Bleu Marine Direction" },
  { hex: "#2563EB", label: "Bleu Royal" },
  { hex: "#059669", label: "Vert Émeraude" },
  { hex: "#D97706", label: "Ambre Doré" },
  { hex: "#0D9488", label: "Turquoise Profond" },
  { hex: "#7C3AED", label: "Violet Électrique" },
  { hex: "#EA580C", label: "Orange Brûlé" },
  { hex: "#0284C7", label: "Bleu Ciel" },
  { hex: "#65A30D", label: "Vert Olive Vif" },
  { hex: "#4F46E5", label: "Indigo" },
  { hex: "#B91C1C", label: "Rouge Brique" },
  { hex: "#0F766E", label: "Sarcelle Sombre" },
  { hex: "#475569", label: "Gris Ardoise" },
];

export function getDefaultSignatureColorForAgent(
  email?: string | null,
  name?: string | null
): string {
  const key = `${email || ""} ${name || ""}`.toLowerCase();
  // Distinct degrees of pink for Kaoutar, Nour, Salma (high perceptual deltaE > 32)
  if (key.includes("kaoutar")) return "#F472B6"; // Soft Rose Pink
  if (key.includes("nour")) return "#A21CAF"; // Deep Magenta / Plum Pink
  if (key.includes("salma")) return "#E11D48"; // Vibrant Crimson / Berry Pink
  // Distinct signature colors for other core team members
  if (key.includes("mouad")) return "#1E3A5F";
  if (key.includes("aziz")) return "#2563EB";
  if (key.includes("mehdi")) return "#D97706";
  if (key.includes("hamza")) return "#059669";
  if (key.includes("ayoub")) return "#0D9488";

  // Deterministic fallback from non-pink palette
  const nonPinkPool = AGENT_COLOR_PALETTE.slice(3).map((c) => c.hex);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return nonPinkPool[Math.abs(hash) % nonPinkPool.length];
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const num = parseInt(clean, 16);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const toLin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const rl = toLin(r);
  const gl = toLin(g);
  const bl = toLin(b);

  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Perceptual color distance (CIE76 Delta-E). Values < 22 are visually too close. */
export function colorDeltaE(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return 999;
  const [L1, a1, b1] = rgbToLab(a[0], a[1], a[2]);
  const [L2, a2, b2] = rgbToLab(b[0], b[1], b[2]);
  return Math.sqrt((L1 - L2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

export const MIN_AGENT_COLOR_DELTA_E = 22;

export function validateUniqueAgentColor(
  candidateHex: string,
  otherAgents: { name: string; color: string }[]
): { ok: boolean; conflictName?: string; conflictColor?: string; deltaE?: number } {
  const normalized = candidateHex.trim().toUpperCase();
  for (const other of otherAgents) {
    if (!other.color) continue;
    const dE = colorDeltaE(normalized, other.color);
    if (dE < MIN_AGENT_COLOR_DELTA_E) {
      return {
        ok: false,
        conflictName: other.name,
        conflictColor: other.color,
        deltaE: Math.round(dE * 10) / 10,
      };
    }
  }
  return { ok: true };
}

export const DEFAULT_AVATAR_CONFIG: AgentAvatarConfig = {
  gender: "female",
  ageGroup: "pro",
  trait: "PERFECTIONIST",
  desiredLife: "Top Performer GoCab",
  skinTone: "#F1C9AE",
  skinGlow: 35,
  faceShape: "oval",
  expression: "confident",
  freckles: true,
  eyeColor: "#6B8FA3",
  eyebrowStyle: "natural",
  hairStyle: "bob_streak",
  hairColor: "#1C1E26",
  hairHighlightColor: "#E8A4AE",
  outfitStyle: "patterned",
  outfitColor: "#E8B4BC",
  accessory: "hoops",
  signatureColor: "#2563EB",
};

export const AVATAR_PRESETS: {
  id: string;
  label: string;
  config: Partial<AgentAvatarConfig>;
}[] = [
  {
    id: "zoi_rose",
    label: "Zoi Rose Streak",
    config: {
      gender: "female",
      hairStyle: "bob_streak",
      hairColor: "#1C1E26",
      hairHighlightColor: "#E8A4AE",
      skinTone: "#F1C9AE",
      eyeColor: "#6B8FA3",
      outfitStyle: "patterned",
      outfitColor: "#E8B4BC",
      accessory: "hoops",
      freckles: true,
      trait: "PERFECTIONIST",
    },
  },
  {
    id: "casablanca_closer",
    label: "Casa Closer",
    config: {
      gender: "male",
      hairStyle: "fade",
      hairColor: "#1B1B1F",
      hairHighlightColor: "#38BDF8",
      skinTone: "#D8A17A",
      eyeColor: "#3D2B1F",
      outfitStyle: "blazer",
      outfitColor: "#1E3A5F",
      accessory: "glasses",
      freckles: false,
      trait: "CLOSER",
    },
  },
  {
    id: "atlas_strategist",
    label: "Atlas Strategist",
    config: {
      gender: "female",
      hairStyle: "hijab",
      hairColor: "#1E3A5F",
      hairHighlightColor: "#F59E0B",
      skinTone: "#E6B898",
      eyeColor: "#4A3525",
      outfitStyle: "blazer",
      outfitColor: "#0F172A",
      accessory: "glasses",
      freckles: false,
      trait: "STRATEGIST",
    },
  },
  {
    id: "fleet_commander",
    label: "Fleet Commander",
    config: {
      gender: "male",
      hairStyle: "side_part",
      hairColor: "#2C221E",
      hairHighlightColor: "#FBBF24",
      skinTone: "#C68B59",
      eyeColor: "#2E4033",
      outfitStyle: "gocab_polo",
      outfitColor: "#059669",
      accessory: "headset",
      freckles: false,
      trait: "PROTECTOR",
    },
  },
];

export const SKIN_TONE_GRID: string[] = [
  "#FBE3D3", "#F7D6C1", "#F1C9AE", "#EAC0A2", "#E2B290", "#D6A17C",
  "#F5D0B5", "#ECC1A3", "#E2B18F", "#D59F79", "#C68C64", "#B67950",
  "#E6B898", "#D8A17A", "#C88C64", "#B57850", "#9E633D", "#87502E",
  "#C78F6B", "#B37A55", "#9B6441", "#825030", "#693D22", "#512C17",
];

export const HAIR_COLORS: string[] = [
  "#1C1E26", "#2B211B", "#4A3222", "#7C4D2B", "#B8844A", "#E2C07D",
  "#8C2D38", "#3B4B6B", "#4F6D5A", "#CBD5E1",
];

export const HIGHLIGHT_COLORS: string[] = [
  "#E8A4AE", "#F59E0B", "#38BDF8", "#A78BFA", "#34D399", "#FB7185",
  "#FDE047", "#FFFFFF", "#1C1E26",
];

export const EYE_COLORS: string[] = [
  "#3D2B1F", "#5C4033", "#6B8FA3", "#3B6E5C", "#4B5563", "#7C5295", "#2563EB",
];

export const OUTFIT_COLORS: string[] = [
  "#E8B4BC", "#1E3A5F", "#0F172A", "#059669", "#4F46E5", "#D97706", "#DC2626", "#F8FAFC",
];

export const TRAIT_METADATA: Record<
  AvatarTrait,
  {
    title: string;
    subtitle: string;
    tags: string[];
    emoji: string;
  }
> = {
  PERFECTIONIST: {
    title: "Perfectionist",
    subtitle: "Meticulous & Thorough",
    tags: ["Rational", "Responsible", "Methodical"],
    emoji: "⚖️",
  },
  CLOSER: {
    title: "Deal Closer",
    subtitle: "Persuasive & Result-Driven",
    tags: ["Confident", "Fast", "Goal-Focused"],
    emoji: "🎯",
  },
  HUSTLER: {
    title: "Top Hustler",
    subtitle: "High Energy & Unstoppable",
    tags: ["Relentless", "Positive", "Proactive"],
    emoji: "🔥",
  },
  STRATEGIST: {
    title: "Strategist",
    subtitle: "Analytical & Visionary",
    tags: ["Sharp", "Calm", "Data-Led"],
    emoji: "♟️",
  },
  PROTECTOR: {
    title: "Fleet Protector",
    subtitle: "Reliable & Field-Ready",
    tags: ["Loyal", "Vigilant", "Decisive"],
    emoji: "🛡️",
  },
};

export const DARIJA_MOTIVATION_GENERAL: string[] = [
  "تبارك الله عليك! كمّل بنفس الحماس 💪",
  "اليوم غادي نحققو التارغيت كاملين إن شاء الله 🔥",
  "راك غادي مزيان بزاف، غير زيد شوية ديال التركيز ✨",
  "كل مكالمة وكل متابعة كتقرّبنا من النجاح 🚀",
  "الخدمة النقية والجدية ديما كتعطي النتيجة 💼",
  "ما توقفش دابا، راك قريب توصل للهدف ديالك 💎",
  "الله يعاونك فهاد النهار، الطاقة ديالك واعرة 🌟",
  "شوية ديال الصبر والتركيز، وكلشي غادي يتقاد 👌",
  "أنت قدها وقدود! خلّي البصمة ديالك اليوم ⚡",
  "النجاح كيبدا بخطوة صغيرة كل صباح، برافو عليك 👏",
];

export const DARIJA_MOTIVATION_BY_TRAIT: Record<AvatarTrait, string[]> = {
  PERFECTIONIST: [
    "الدقة ديالك فالخدمة كتفرق بزاف، كمّل هاكا ⚖️✨",
    "كل تفصيل صغير كيدير الفرق، تبارك الله عليك 👌",
  ],
  CLOSER: [
    "وقت الكلوزينغ هذا! جيب لينا أحسن النتائج 🎯🔥",
    "الهضرة الموزونة والثقة فالنفس كيسدّو أي صفقة 💼🚀",
  ],
  HUSTLER: [
    "الحماس ديالك ما كيهبطش! زيد قدّام 🔥⚡",
    "اللي كيخدم بالنية والجهد ديما كيربح 💪🌟",
  ],
  STRATEGIST: [
    "تخطيط ذكي ونتائج مضمونة، واصل هاكا ♟️📊",
    "الأرقام كتجاوب مع الخدمة المنظمة، برافو عليك 🧠✨",
  ],
  PROTECTOR: [
    "الأسطول فامان معاك! ديما حاضر وواجد 🛡️🚗",
    "المتابعة القريبة هي سر الاستقرار والنجاح 💪🔑",
  ],
};

export function pickDarijaMotivation(trait?: AvatarTrait, name?: string): string {
  const firstName = (name || "").trim().split(" ")[0];
  const pool = [
    ...DARIJA_MOTIVATION_GENERAL,
    ...(trait ? DARIJA_MOTIVATION_BY_TRAIT[trait] || [] : []),
  ];
  const msg = pool[Math.floor(Math.random() * pool.length)];
  if (firstName && Math.random() > 0.45) {
    return `${firstName}، ${msg}`;
  }
  return msg;
}
