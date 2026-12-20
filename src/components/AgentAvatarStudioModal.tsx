"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  RotateCcw,
  Shuffle,
  Sparkles,
  User,
  Palette,
  Eye,
  Scissors,
  Shirt,
  Glasses,
  Smile,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import AgentAvatarRenderer from "@/components/AgentAvatarRenderer";
import {
  AgentAvatarConfig,
  AvatarAccessory,
  AvatarAgeGroup,
  AvatarBeardStyle,
  AvatarEyebrowStyle,
  AvatarEyelinerStyle,
  AvatarEyeShape,
  AvatarEyewear,
  AvatarExpression,
  AvatarFaceShape,
  AvatarHairStyle,
  AvatarNoseStyle,
  AvatarOutfitStyle,
  AvatarTrait,
  AGENT_COLOR_PALETTE,
  AVATAR_PRESETS,
  DEFAULT_AVATAR_CONFIG,
  EYE_COLORS,
  HAIR_COLORS,
  HIGHLIGHT_COLORS,
  LIP_COLORS,
  OUTFIT_COLORS,
  SKIN_TONE_GRID,
  TRAIT_METADATA,
  getDefaultAvatarForUser,
  pickDarijaMotivation,
  validateUniqueAgentColor,
} from "@/lib/agent-avatar";

type StudioTab =
  | "PRESETS"
  | "SKIN"
  | "HAIR"
  | "BEARD"
  | "FACE"
  | "EYES"
  | "OUTFIT"
  | "ACCESSORIES";

export interface TakenAgentColor {
  id: string;
  name: string;
  email: string;
  color: string;
}

interface AgentAvatarStudioModalProps {
  isOpen: boolean;
  forced?: boolean;
  initialConfig?: AgentAvatarConfig | null;
  defaultSignatureColor?: string;
  takenColors?: TakenAgentColor[];
  agentName?: string;
  agentEmail?: string;
  agentRole?: string;
  onClose?: () => void;
  onSaved: (config: AgentAvatarConfig) => void;
}

export default function AgentAvatarStudioModal({
  isOpen,
  forced = false,
  initialConfig,
  defaultSignatureColor,
  takenColors = [],
  agentName = "Agent GoCab",
  agentEmail = "",
  agentRole = "CRM",
  onClose,
  onSaved,
}: AgentAvatarStudioModalProps) {
  const [config, setConfig] = useState<AgentAvatarConfig>(() => ({
    ...getDefaultAvatarForUser(agentEmail, agentName),
    ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
    ...(initialConfig || {}),
  }));
  const [activeTab, setActiveTab] = useState<StudioTab>("PRESETS");
  const [isSaving, setIsSaving] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [previewDarija, setPreviewDarija] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const base = getDefaultAvatarForUser(agentEmail, agentName);
    if (initialConfig) {
      setConfig({
        ...base,
        ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
        ...initialConfig,
      });
    } else {
      setConfig({
        ...base,
        ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
      });
    }
  }, [initialConfig, defaultSignatureColor, agentEmail, agentName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 280));
      setLook({ x: dx, y: dy });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [isOpen]);

  if (!isOpen) return null;

  const traitKeys = Object.keys(TRAIT_METADATA) as AvatarTrait[];
  const currentTrait = TRAIT_METADATA[config.trait] || TRAIT_METADATA.PERFECTIONIST;
  const colorValidation = validateUniqueAgentColor(
    config.signatureColor,
    takenColors.map((t) => ({ name: t.name, color: t.color }))
  );

  const toggleGender = () => {
    setConfig((c) => {
      const nextGender = c.gender === "female" ? "male" : "female";
      return {
        ...c,
        gender: nextGender,
        hairStyle: nextGender === "male" ? "fade" : "bob_streak",
        beardStyle: nextGender === "male" ? "short_boxed" : "none",
        eyeliner: nextGender === "male" ? "none" : "natural",
        outfitStyle: nextGender === "male" ? "suit_tie" : "blazer",
        accessory: nextGender === "male" ? "none" : "hoops",
      };
    });
  };

  const handleRandomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const maleHairs: AvatarHairStyle[] = ["fade", "slick_back", "side_part", "pompadour", "medium_wavy", "buzz", "curly"];
    const femaleHairs: AvatarHairStyle[] = ["bob_streak", "waves", "ponytail", "bun", "straight_lob", "curly", "hijab", "hijab_satin"];
    const beards: AvatarBeardStyle[] = ["none", "stubble", "goatee", "short_boxed", "full_beard", "mustache_goatee"];
    const outfits: AvatarOutfitStyle[] = ["suit_tie", "blazer", "gocab_polo", "open_shirt", "turtleneck", "hoodie", "bomber", "patterned"];
    const eyewearList: AvatarEyewear[] = ["none", "none", "round_glasses", "square_glasses", "aviators", "sunglasses"];
    const maleAcc: AvatarAccessory[] = ["none", "none", "chain", "headset", "earbuds", "cap"];
    const femaleAcc: AvatarAccessory[] = ["none", "hoops", "pearls", "choker", "headset", "earbuds"];
    const expressions: AvatarExpression[] = ["smile", "confident", "grin", "focused"];
    const hairCol = pick(HAIR_COLORS);

    setConfig((prev) => ({
      ...prev,
      skinTone: pick(SKIN_TONE_GRID),
      hairStyle: prev.gender === "male" ? pick(maleHairs) : pick(femaleHairs),
      hairColor: hairCol,
      hairHighlightColor: pick(HIGHLIGHT_COLORS),
      beardStyle: prev.gender === "male" ? pick(beards) : "none",
      beardColor: hairCol,
      eyeColor: pick(EYE_COLORS),
      eyeliner: prev.gender === "female" ? pick(["none", "natural", "winged", "smoky"]) : "none",
      outfitStyle: pick(outfits),
      outfitColor: pick(OUTFIT_COLORS),
      eyewear: pick(eyewearList),
      accessory: prev.gender === "male" ? pick(maleAcc) : pick(femaleAcc),
      expression: pick(expressions),
      trait: pick(traitKeys),
      freckles: Math.random() > 0.7,
    }));
  };

  const handleSave = async () => {
    if (!colorValidation.ok) {
      toast.error(
        `Couleur trop proche de ${colorValidation.conflictName}. Choisissez une couleur plus distincte.`
      );
      return;
    }
    try {
      setIsSaving(true);
      const res = await fetch("/api/auth/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ avatarConfig: config }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Erreur lors de la sauvegarde");
      }
      const data = await res.json();
      toast.success("Avatar GoCab enregistré !");
      onSaved(data.avatarConfig || config);
    } catch (err: any) {
      toast.error(err?.message || "Impossible d'enregistrer l'avatar");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      ref={stageRef}
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#5D6470] via-[#838A96] to-[#4A505C] text-white select-none"
    >
      {/* Studio Soft Spotlight */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(255,255,255,0.38)_0%,rgba(255,255,255,0.08)_42%,rgba(15,23,42,0.45)_100%)]" />

      {/* === TOP STUDIO BAR === */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-7 py-3">
        <div className="flex items-center gap-3">
          {!forced && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/40 border border-white/15 text-xs font-semibold transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Retour CRM</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Configuration Obligatoire</span>
            </span>
          )}
          <div className="hidden sm:block">
            <h2 className="text-sm font-extrabold tracking-tight text-white">
              GoCab Avatar Studio · {agentName}
            </h2>
            <p className="text-[11px] text-white/70">
              Studio Complet Homme &amp; Femme ({agentRole}) — votre avatar vous suit partout !
            </p>
          </div>
        </div>

        {/* Center Floating Tools */}
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 backdrop-blur-md border border-white/15">
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Aléatoire</span>
          </button>
          <span className="w-px h-4 bg-white/20" />
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...getDefaultAvatarForUser(agentEmail, agentName),
                ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !colorValidation.ok}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-extrabold text-xs shadow-lg shadow-sky-900/30 transition-all cursor-pointer disabled:opacity-60"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
          <span>{isSaving ? "Enregistrement..." : "Valider & Entrer"}</span>
        </button>
      </header>

      {/* === MAIN 3-COLUMN STUDIO BODY === */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-center gap-4 px-4 sm:px-7 overflow-y-auto py-1">
        {/* LEFT PANEL */}
        <aside className="lg:col-span-3 space-y-2.5 max-w-xs w-full mx-auto lg:mx-0">
          {/* Profile Card */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                Profile
              </span>
              <span className="text-[11px] font-mono text-sky-200">{agentName}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">Age Group</span>
              <div className="flex items-center gap-1">
                {(["young", "pro", "senior"] as AvatarAgeGroup[]).map((ag) => (
                  <button
                    key={ag}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, ageGroup: ag }))}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer transition-all ${
                      config.ageGroup === ag
                        ? "bg-white text-slate-900"
                        : "bg-white/10 text-white/75 hover:bg-white/20"
                    }`}
                  >
                    {ag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">Gender</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={toggleGender} className="p-1 rounded-full hover:bg-white/15 cursor-pointer">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="w-14 text-center font-bold capitalize">
                  {config.gender === "male" ? "Male" : "Female"}
                </span>
                <button type="button" onClick={toggleGender} className="p-1 rounded-full hover:bg-white/15 cursor-pointer">
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Traits Tarot Card */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">Traits</span>
              <span className="text-[10px] text-amber-200/90">Darija Persona</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-12 h-16 rounded-xl bg-gradient-to-b from-[#D7C4B0] to-[#A48B73] border border-amber-100/50 flex items-center justify-center shadow-inner shrink-0">
                <span className="text-xl">{currentTrait.emoji}</span>
              </div>
              <div className="space-y-0.5 min-w-0">
                <p className="text-[10px] text-white/75 leading-tight">{currentTrait.subtitle}</p>
                <h4 className="text-sm font-black text-white leading-tight">{currentTrait.title}</h4>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {currentTrait.tags.map((t) => (
                    <span key={t} className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/85 font-semibold">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {traitKeys.map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, trait: tk }))}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    config.trait === tk ? "bg-amber-300 text-slate-950" : "bg-white/10 text-white/80 hover:bg-white/20"
                  }`}
                >
                  {TRAIT_METADATA[tk].emoji} {TRAIT_METADATA[tk].title}
                </button>
              ))}
            </div>
          </div>

          {/* Desired Life / Motto */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/75 block">
              Desired Goal / Motto
            </span>
            <input
              type="text"
              value={config.desiredLife}
              onChange={(e) => setConfig((c) => ({ ...c, desiredLife: e.target.value }))}
              maxLength={40}
              className="w-full bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs font-semibold text-white placeholder:text-white/40 focus:outline-none focus:border-sky-300"
            />
          </div>

          {/* Unique Chat Signature Color Picker */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                Couleur Unique Chat
              </span>
              <span className="w-4 h-4 rounded-full border border-white/60" style={{ backgroundColor: config.signatureColor }} />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AGENT_COLOR_PALETTE.map((swatch) => {
                const check = validateUniqueAgentColor(
                  swatch.hex,
                  takenColors.map((t) => ({ name: t.name, color: t.color }))
                );
                const isSelected = config.signatureColor.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    disabled={!check.ok}
                    onClick={() => setConfig((c) => ({ ...c, signatureColor: swatch.hex }))}
                    className={`relative w-5 h-5 rounded-full border transition-all ${
                      isSelected
                        ? "ring-2 ring-white scale-110 border-white cursor-pointer"
                        : check.ok
                        ? "border-white/40 hover:scale-110 cursor-pointer"
                        : "border-white/15 opacity-30 cursor-not-allowed"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                    title={check.ok ? swatch.label : `Indisponible — trop proche de ${check.conflictName}`}
                  />
                );
              })}

              <label
                className="w-5 h-5 rounded-full border border-white/50 bg-white/15 hover:bg-white/25 flex items-center justify-center text-[10px] font-bold cursor-pointer"
                title="Couleur personnalisée"
              >
                +
                <input
                  type="color"
                  value={config.signatureColor}
                  onChange={(e) => setConfig((c) => ({ ...c, signatureColor: e.target.value.toUpperCase() }))}
                  className="sr-only"
                />
              </label>
            </div>

            {!colorValidation.ok ? (
              <p className="text-[10px] font-bold text-rose-300 leading-tight">
                ⚠️ Trop proche de {colorValidation.conflictName}. Choisissez une couleur plus distincte.
              </p>
            ) : (
              <p className="text-[10px] text-emerald-200/90 leading-tight">
                ✓ Couleur unique vérifiée
              </p>
            )}
          </div>
        </aside>

        {/* CENTER STAGE */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center py-1 relative">
          {previewDarija && (
            <div
              dir="rtl"
              className="mb-2 max-w-xs rounded-2xl bg-white/95 text-slate-900 px-4 py-2 text-xs font-bold shadow-xl border border-white"
            >
              {previewDarija}
            </div>
          )}

          <AgentAvatarRenderer config={config} lookX={look.x} lookY={look.y} size={310} interactiveTilt={true} />

          <div className="mt-2 flex items-center gap-2">
            <span className="text-[11px] text-white/75 font-medium">
              Bougez la souris — suivi du regard en direct 👀
            </span>
            <button
              type="button"
              onClick={() => setPreviewDarija(pickDarijaMotivation(config.trait, agentName))}
              className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[10px] font-bold cursor-pointer transition-all"
            >
              ✨ Tester Darija
            </button>
          </div>
        </div>

        {/* RIGHT PANEL: Full Customization Inspector */}
        <aside className="lg:col-span-4 w-full max-w-sm mx-auto lg:ml-auto rounded-3xl bg-white/95 text-slate-900 shadow-2xl border border-white p-5 space-y-4 max-h-[68vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-black text-slate-900">
              {activeTab === "PRESETS" && "Presets Homme & Femme"}
              {activeTab === "SKIN" && "Peau, Teint & Éclat"}
              {activeTab === "HAIR" && "Coiffures & Mèches (14 Styles)"}
              {activeTab === "BEARD" && "Barbe & Moustache"}
              {activeTab === "FACE" && "Visage, Nez & Lèvres"}
              {activeTab === "EYES" && "Yeux, Sourcils & Maquillage"}
              {activeTab === "OUTFIT" && "Tenues Professionnelles (8 Styles)"}
              {activeTab === "ACCESSORIES" && "Lunettes, Bijoux & Tech"}
            </h3>
            {!forced && onClose && (
              <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {activeTab === "PRESETS" && (
            <div className="grid grid-cols-2 gap-2.5">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, ...preset.config }))}
                  className="p-3 rounded-2xl border border-slate-200 hover:border-sky-500 hover:bg-sky-50/50 text-left transition-all cursor-pointer"
                >
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {preset.gender === "male" ? "Homme" : "Femme"}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900 block mt-1">{preset.label}</span>
                </button>
              ))}
            </div>
          )}

          {activeTab === "SKIN" && (
            <div className="space-y-4">
              <div className="grid grid-cols-6 gap-1.5">
                {SKIN_TONE_GRID.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, skinTone: hex }))}
                    className={`h-8 rounded-lg border transition-transform cursor-pointer ${
                      config.skinTone === hex ? "ring-2 ring-sky-500 scale-105 border-white" : "border-slate-200 hover:scale-105"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Skin Glow (Lumière)</span>
                  <span className="font-mono text-slate-900">{config.skinGlow}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.skinGlow}
                  onChange={(e) => setConfig((c) => ({ ...c, skinGlow: Number(e.target.value) }))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Blush (Joues)</span>
                  <span className="font-mono text-slate-900">{config.blushIntensity}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.blushIntensity}
                  onChange={(e) => setConfig((c) => ({ ...c, blushIntensity: Number(e.target.value) }))}
                  className="w-full accent-rose-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {activeTab === "HAIR" && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">
                  Styles Homme
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "fade", label: "Dégradé (Fade)" },
                      { id: "slick_back", label: "Coiffé Arrière" },
                      { id: "side_part", label: "Raie Latérale" },
                      { id: "pompadour", label: "Pompadour" },
                      { id: "medium_wavy", label: "Mi-Long Ondulé" },
                      { id: "buzz", label: "Court (Buzz)" },
                    ] as { id: AvatarHairStyle; label: string }[]
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairStyle: h.id }))}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                        config.hairStyle === h.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">
                  Styles Femme &amp; Hijab
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "bob_streak", label: "Bob + Mèche" },
                      { id: "waves", label: "Longues Ondulations" },
                      { id: "straight_lob", label: "Carré Lisse" },
                      { id: "ponytail", label: "Queue de Cheval" },
                      { id: "bun", label: "Chignon Élégant" },
                      { id: "curly", label: "Bouclé Volumineux" },
                      { id: "hijab", label: "Hijab Classique" },
                      { id: "hijab_satin", label: "Hijab Satiné" },
                    ] as { id: AvatarHairStyle; label: string }[]
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairStyle: h.id }))}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                        config.hairStyle === h.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">
                  Couleur Principale
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairColor: hex }))}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        config.hairColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">
                  Mèche / Reflet
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HIGHLIGHT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairHighlightColor: hex }))}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        config.hairHighlightColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "BEARD" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "none", label: "Rasé de près" },
                    { id: "stubble", label: "Barbe 3 Jours" },
                    { id: "goatee", label: "Bouc" },
                    { id: "mustache_goatee", label: "Moustache + Bouc" },
                    { id: "short_boxed", label: "Barbe Soignée" },
                    { id: "full_beard", label: "Barbe Complète" },
                  ] as { id: AvatarBeardStyle; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, beardStyle: b.id }))}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                      config.beardStyle === b.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">
                  Couleur de Barbe
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_COLORS.slice(0, 7).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, beardColor: hex }))}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
                        config.beardColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "FACE" && (
            <div className="space-y-3.5">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Forme du Visage</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["oval", "round", "square", "sharp"] as AvatarFaceShape[]).map((fs) => (
                    <button
                      key={fs}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, faceShape: fs }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.faceShape === fs ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {fs}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Largeur Mâchoire</span>
                  <span className="font-mono text-slate-900">{config.jawWidth}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={config.jawWidth}
                  onChange={(e) => setConfig((c) => ({ ...c, jawWidth: Number(e.target.value) }))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Nez</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["classic", "button", "strong", "slim"] as AvatarNoseStyle[]).map((ns) => (
                    <button
                      key={ns}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, noseStyle: ns }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.noseStyle === ns ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {ns}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Expression</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["smile", "confident", "grin", "focused"] as AvatarExpression[]).map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, expression: ex }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.expression === ex ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Couleur des Lèvres</span>
                <div className="flex flex-wrap gap-1.5">
                  {LIP_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, lipColor: hex }))}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        config.lipColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-[11px] font-bold text-slate-700">
                  <span>Freckles</span>
                  <input
                    type="checkbox"
                    checked={config.freckles}
                    onChange={(e) => setConfig((c) => ({ ...c, freckles: e.target.checked }))}
                    className="accent-sky-500"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-[11px] font-bold text-slate-700">
                  <span>Grain de Beauté</span>
                  <input
                    type="checkbox"
                    checked={config.beautyMark}
                    onChange={(e) => setConfig((c) => ({ ...c, beautyMark: e.target.checked }))}
                    className="accent-sky-500"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "EYES" && (
            <div className="space-y-3.5">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Forme des Yeux</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["almond", "round", "sharp", "hooded"] as AvatarEyeShape[]).map((es) => (
                    <button
                      key={es}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyeShape: es }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.eyeShape === es ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {es}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Taille des Yeux</span>
                  <span className="font-mono text-slate-900">{config.eyeSize}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={90}
                  value={config.eyeSize}
                  onChange={(e) => setConfig((c) => ({ ...c, eyeSize: Number(e.target.value) }))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Couleur Iris</span>
                <div className="flex flex-wrap gap-1.5">
                  {EYE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyeColor: hex }))}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
                        config.eyeColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Sourcils</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["natural", "arched", "bold", "sharp"] as AvatarEyebrowStyle[]).map((eb) => (
                    <button
                      key={eb}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyebrowStyle: eb }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.eyebrowStyle === eb ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {eb}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Eyeliner / Maquillage</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["none", "natural", "winged", "smoky"] as AvatarEyelinerStyle[]).map((el) => (
                    <button
                      key={el}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyeliner: el }))}
                      className={`py-1.5 rounded-xl text-[11px] font-bold capitalize border cursor-pointer ${
                        config.eyeliner === el ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {el}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "OUTFIT" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "suit_tie", label: "Costume & Cravate" },
                    { id: "blazer", label: "Blazer Pro" },
                    { id: "gocab_polo", label: "Polo GoCab" },
                    { id: "open_shirt", label: "Chemise Ouverte" },
                    { id: "turtleneck", label: "Col Roulé" },
                    { id: "hoodie", label: "Hoodie Casual" },
                    { id: "bomber", label: "Veste Bomber" },
                    { id: "patterned", label: "Style Zoi Motif" },
                  ] as { id: AvatarOutfitStyle; label: string }[]
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, outfitStyle: o.id }))}
                    className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                      config.outfitStyle === o.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">Couleur Principale</span>
                <div className="flex flex-wrap gap-1.5">
                  {OUTFIT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, outfitColor: hex }))}
                      className={`w-6 h-6 rounded-full border cursor-pointer ${
                        config.outfitColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "ACCESSORIES" && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">Lunettes</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "none", label: "Aucune" },
                      { id: "round_glasses", label: "Lunettes Rondes" },
                      { id: "square_glasses", label: "Lunettes Carrées" },
                      { id: "aviators", label: "Aviators" },
                      { id: "sunglasses", label: "Solaires Noires" },
                    ] as { id: AvatarEyewear; label: string }[]
                  ).map((ew) => (
                    <button
                      key={ew.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyewear: ew.id }))}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                        config.eyewear === ew.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {ew.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1.5">
                  Bijoux, Casque &amp; Casquette
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "none", label: "Aucun" },
                      { id: "hoops", label: "Boucles Créoles" },
                      { id: "pearls", label: "Collier Perles" },
                      { id: "choker", label: "Choker" },
                      { id: "chain", label: "Chaîne Or" },
                      { id: "headset", label: "Casque Call Center" },
                      { id: "earbuds", label: "Écouteurs" },
                      { id: "cap", label: "Casquette GoCab" },
                    ] as { id: AvatarAccessory; label: string }[]
                  ).map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, accessory: acc.id }))}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                        config.accessory === acc.id
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* === BOTTOM FLOATING CATEGORY DOCK === */}
      <footer className="relative z-10 flex items-center justify-center gap-1.5 px-4 py-3 overflow-x-auto">
        <div className="inline-flex items-center gap-1 bg-black/30 backdrop-blur-xl border border-white/15 rounded-2xl p-1.5">
          {(
            [
              { id: "PRESETS", label: "Presets", icon: Sparkles },
              { id: "SKIN", label: "Skin", icon: Palette },
              { id: "HAIR", label: "Hair", icon: Scissors },
              { id: "BEARD", label: "Beard", icon: Smile },
              { id: "FACE", label: "Face", icon: User },
              { id: "EYES", label: "Eyes", icon: Eye },
              { id: "OUTFIT", label: "Outfit", icon: Shirt },
              { id: "ACCESSORIES", label: "Accessories", icon: Glasses },
            ] as { id: StudioTab; label: string; icon: any }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active ? "bg-white text-slate-900 shadow-sm" : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}
