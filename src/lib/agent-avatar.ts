export type AvatarGender = "female" | "male";
export type AvatarAgeGroup = "young" | "pro" | "senior";
export type AvatarTrait =
  | "PERFECTIONIST"
  | "CLOSER"
  | "HUSTLER"
  | "STRATEGIST"
  | "PROTECTOR";

export type AvatarFaceShape = "oval" | "round" | "square" | "sharp";
export type AvatarNoseStyle = "classic" | "button" | "strong" | "slim";
export type AvatarExpression = "smile" | "confident" | "grin" | "focused";
export type AvatarEyeShape = "almond" | "round" | "sharp" | "hooded";
export type AvatarEyebrowStyle = "natural" | "arched" | "bold" | "sharp";
export type AvatarEyelinerStyle = "none" | "natural" | "winged" | "smoky";

export type AvatarHairStyle =
  | "bob_streak"
  | "waves"
  | "ponytail"
  | "bun"
  | "straight_lob"
  | "curly"
  | "hijab"
  | "hijab_satin"
  | "fade"
  | "slick_back"
  | "side_part"
  | "pompadour"
  | "medium_wavy"
  | "buzz";

export type AvatarBeardStyle =
  | "none"
  | "stubble"
  | "goatee"
  | "short_boxed"
  | "full_beard"
  | "mustache_goatee";

export type AvatarOutfitStyle =
  | "suit_tie"
  | "blazer"
  | "gocab_polo"
  | "open_shirt"
  | "turtleneck"
  | "hoodie"
  | "patterned"
  | "bomber";

export type AvatarEyewear =
  | "none"
  | "round_glasses"
  | "square_glasses"
  | "aviators"
  | "sunglasses";

export type AvatarAccessory =
  | "none"
  | "hoops"
  | "pearls"
  | "choker"
  | "chain"
  | "headset"
  | "earbuds"
  | "cap";

export interface AgentAvatarConfig {
  gender: AvatarGender;
  ageGroup: AvatarAgeGroup;
  trait: AvatarTrait;
  desiredLife: string;
  skinTone: string;
  skinGlow: number;
  blushIntensity: number;
  faceShape: AvatarFaceShape;
  jawWidth: number; // 0..100
  noseStyle: AvatarNoseStyle;
  expression: AvatarExpression;
  lipColor: string;
  freckles: boolean;
  beautyMark: boolean;
  eyeShape: AvatarEyeShape;
  eyeSize: number; // 0..100
  eyeColor: string;
  eyebrowStyle: AvatarEyebrowStyle;
  eyeliner: AvatarEyelinerStyle;
  hairStyle: AvatarHairStyle;
  hairColor: string;
  hairHighlightColor: string;
  beardStyle: AvatarBeardStyle;
  beardColor: string;
  outfitStyle: AvatarOutfitStyle;
  outfitColor: string;
  outfitAccentColor: string;
  eyewear: AvatarEyewear;
  accessory: AvatarAccessory;
  signatureColor: string;
  customImageUrl?: string;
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
  if (key.includes("kaoutar")) return "#F472B6";
  if (key.includes("nour")) return "#A21CAF";
  if (key.includes("salma")) return "#E11D48";
  if (key.includes("mouad")) return "#1E3A5F";
  if (key.includes("aziz")) return "#2563EB";
  if (key.includes("mehdi")) return "#D97706";
  if (key.includes("hamza")) return "#059669";
  if (key.includes("ayoub")) return "#0D9488";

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
  blushIntensity: 35,
  faceShape: "oval",
  jawWidth: 50,
  noseStyle: "classic",
  expression: "confident",
  lipColor: "#C96A63",
  freckles: false,
  beautyMark: false,
  eyeShape: "almond",
  eyeSize: 55,
  eyeColor: "#6B8FA3",
  eyebrowStyle: "natural",
  eyeliner: "natural",
  hairStyle: "bob_streak",
  hairColor: "#1C1E26",
  hairHighlightColor: "#E8A4AE",
  beardStyle: "none",
  beardColor: "#1C1E26",
  outfitStyle: "blazer",
  outfitColor: "#1E3A5F",
  outfitAccentColor: "#F59E0B",
  eyewear: "none",
  accessory: "hoops",
  signatureColor: "#F472B6",
};

export function getDefaultAvatarForUser(
  email?: string | null,
  name?: string | null
): AgentAvatarConfig {
  const key = `${email || ""} ${name || ""}`.toLowerCase();
  const isFemale =
    key.includes("kaoutar") ||
    key.includes("nour") ||
    key.includes("salma") ||
    key.includes("fatima") ||
    key.includes("sara");
  const sigColor = getDefaultSignatureColorForAgent(email, name);

  if (!isFemale) {
    return {
      ...DEFAULT_AVATAR_CONFIG,
      gender: "male",
      trait: key.includes("mouad") ? "STRATEGIST" : key.includes("hamza") || key.includes("ayoub") ? "PROTECTOR" : "CLOSER",
      desiredLife: key.includes("mouad") ? "Excellence Opérationnelle" : "Top Performer GoCab",
      skinTone: "#D8A17A",
      faceShape: "square",
      jawWidth: 62,
      noseStyle: "strong",
      lipColor: "#A96B5E",
      eyeShape: "almond",
      eyeSize: 48,
      eyeColor: "#3D2B1F",
      eyebrowStyle: "bold",
      eyeliner: "none",
      hairStyle: "fade",
      hairColor: "#1C1E26",
      hairHighlightColor: "#38BDF8",
      beardStyle: "short_boxed",
      beardColor: "#1C1E26",
      outfitStyle: key.includes("mouad") ? "suit_tie" : "gocab_polo",
      outfitColor: "#1E3A5F",
      outfitAccentColor: "#F59E0B",
      eyewear: "none",
      accessory: "none",
      signatureColor: sigColor,
    };
  }

  return {
    ...DEFAULT_AVATAR_CONFIG,
    gender: "female",
    hairStyle: key.includes("salma") ? "waves" : "bob_streak",
    hairHighlightColor: sigColor,
    signatureColor: sigColor,
    ...(key.includes("nour") ? { customImageUrl: "/images/nour-avatar.jpg" } : {}),
  };
}

export const AVATAR_PRESETS: {
  id: string;
  label: string;
  gender: AvatarGender;
  config: Partial<AgentAvatarConfig>;
}[] = [
  {
    id: "exec_director",
    label: "Executive Director",
    gender: "male",
    config: {
      gender: "male",
      faceShape: "square",
      jawWidth: 64,
      hairStyle: "side_part",
      hairColor: "#1C1E26",
      hairHighlightColor: "#94A3B8",
      beardStyle: "short_boxed",
      beardColor: "#1C1E26",
      skinTone: "#D8A17A",
      eyeColor: "#3D2B1F",
      eyebrowStyle: "bold",
      eyeliner: "none",
      outfitStyle: "suit_tie",
      outfitColor: "#1E3A5F",
      outfitAccentColor: "#F59E0B",
      eyewear: "square_glasses",
      accessory: "none",
      trait: "STRATEGIST",
    },
  },
  {
    id: "casablanca_closer",
    label: "Casa Closer",
    gender: "male",
    config: {
      gender: "male",
      faceShape: "sharp",
      jawWidth: 58,
      hairStyle: "fade",
      hairColor: "#1B1B1F",
      hairHighlightColor: "#38BDF8",
      beardStyle: "stubble",
      beardColor: "#1B1B1F",
      skinTone: "#E2B290",
      eyeColor: "#2E4033",
      eyebrowStyle: "sharp",
      eyeliner: "none",
      outfitStyle: "open_shirt",
      outfitColor: "#0F172A",
      outfitAccentColor: "#38BDF8",
      eyewear: "aviators",
      accessory: "chain",
      trait: "CLOSER",
    },
  },
  {
    id: "fleet_commander",
    label: "Fleet Commander",
    gender: "male",
    config: {
      gender: "male",
      faceShape: "square",
      jawWidth: 68,
      hairStyle: "pompadour",
      hairColor: "#2B211B",
      hairHighlightColor: "#FBBF24",
      beardStyle: "full_beard",
      beardColor: "#2B211B",
      skinTone: "#C88C64",
      eyeColor: "#3D2B1F",
      eyebrowStyle: "bold",
      eyeliner: "none",
      outfitStyle: "gocab_polo",
      outfitColor: "#059669",
      outfitAccentColor: "#FFFFFF",
      eyewear: "none",
      accessory: "headset",
      trait: "PROTECTOR",
    },
  },
  {
    id: "zoi_rose",
    label: "Zoi Rose Streak",
    gender: "female",
    config: {
      gender: "female",
      faceShape: "oval",
      jawWidth: 46,
      hairStyle: "bob_streak",
      hairColor: "#1C1E26",
      hairHighlightColor: "#E8A4AE",
      beardStyle: "none",
      skinTone: "#F1C9AE",
      eyeColor: "#6B8FA3",
      eyebrowStyle: "arched",
      eyeliner: "winged",
      outfitStyle: "patterned",
      outfitColor: "#E8B4BC",
      eyewear: "none",
      accessory: "hoops",
      freckles: true,
      trait: "PERFECTIONIST",
    },
  },
  {
    id: "atlas_hijab",
    label: "Atlas Chic (Hijab)",
    gender: "female",
    config: {
      gender: "female",
      faceShape: "oval",
      jawWidth: 45,
      hairStyle: "hijab_satin",
      hairColor: "#A21CAF",
      hairHighlightColor: "#F59E0B",
      beardStyle: "none",
      skinTone: "#E6B898",
      eyeColor: "#4A3525",
      eyebrowStyle: "arched",
      eyeliner: "winged",
      outfitStyle: "blazer",
      outfitColor: "#0F172A",
      eyewear: "round_glasses",
      accessory: "pearls",
      trait: "STRATEGIST",
    },
  },
  {
    id: "modern_waves",
    label: "Glam Closer",
    gender: "female",
    config: {
      gender: "female",
      faceShape: "oval",
      jawWidth: 44,
      hairStyle: "waves",
      hairColor: "#4A3222",
      hairHighlightColor: "#E2C07D",
      beardStyle: "none",
      skinTone: "#ECC1A3",
      eyeColor: "#3B6E5C",
      eyebrowStyle: "arched",
      eyeliner: "smoky",
      outfitStyle: "turtleneck",
      outfitColor: "#E11D48",
      eyewear: "none",
      accessory: "hoops",
      beautyMark: true,
      trait: "CLOSER",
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
  "#8C2D38", "#A21CAF", "#1E3A5F", "#4F6D5A", "#CBD5E1",
];

export const HIGHLIGHT_COLORS: string[] = [
  "#E8A4AE", "#F472B6", "#F59E0B", "#38BDF8", "#A78BFA", "#34D399",
  "#FB7185", "#FDE047", "#94A3B8", "#FFFFFF", "#1C1E26",
];

export const EYE_COLORS: string[] = [
  "#3D2B1F", "#5C4033", "#6B8FA3", "#3B6E5C", "#4B5563", "#7C5295", "#2563EB", "#0F766E",
];

export const LIP_COLORS: string[] = [
  "#A96B5E", "#C96A63", "#D97777", "#B83B5E", "#8B2635", "#D48C70", "#9A5B4C",
];

export const OUTFIT_COLORS: string[] = [
  "#1E3A5F", "#0F172A", "#059669", "#2563EB", "#E11D48", "#E8B4BC",
  "#4F46E5", "#D97706", "#DC2626", "#475569", "#F8FAFC",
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
