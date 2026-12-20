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
  updatedAt?: string;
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
