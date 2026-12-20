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
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import AgentAvatarRenderer from "@/components/AgentAvatarRenderer";
import {
  AgentAvatarConfig,
  AvatarAccessory,
  AvatarAgeGroup,
  AvatarEyebrowStyle,
  AvatarExpression,
  AvatarFaceShape,
  AvatarHairStyle,
  AvatarOutfitStyle,
  AvatarTrait,
  AVATAR_PRESETS,
  DEFAULT_AVATAR_CONFIG,
  AGENT_COLOR_PALETTE,
  EYE_COLORS,
  HAIR_COLORS,
  HIGHLIGHT_COLORS,
  OUTFIT_COLORS,
  SKIN_TONE_GRID,
  TRAIT_METADATA,
  validateUniqueAgentColor,
} from "@/lib/agent-avatar";

type StudioTab = "PRESETS" | "SKIN" | "HAIR" | "FACE" | "EYES" | "OUTFIT" | "ACCESSORIES";

export interface TakenAgentColor {
  id: string;
  name: string;
  email: string;
  color: string;
}

interface AgentAvatarStudioModalProps {
  isOpen: boolean;
  forced?: boolean; // True on first login until agent saves an avatar
  initialConfig?: AgentAvatarConfig | null;
  defaultSignatureColor?: string;
  takenColors?: TakenAgentColor[];
  agentName?: string;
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
  agentRole = "CRM",
  onClose,
  onSaved,
}: AgentAvatarStudioModalProps) {
  const [config, setConfig] = useState<AgentAvatarConfig>(() => ({
    ...DEFAULT_AVATAR_CONFIG,
    ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
    ...(initialConfig || {}),
  }));
  const [activeTab, setActiveTab] = useState<StudioTab>("SKIN");
  const [isSaving, setIsSaving] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialConfig) {
      setConfig({
        ...DEFAULT_AVATAR_CONFIG,
        ...(defaultSignatureColor ? { signatureColor: defaultSignatureColor } : {}),
        ...initialConfig,
      });
    } else if (defaultSignatureColor) {
      setConfig((prev) => ({ ...prev, signatureColor: defaultSignatureColor }));
    }
  }, [initialConfig, defaultSignatureColor]);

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

  const handleRandomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const hairStyles: AvatarHairStyle[] = [
      "bob_streak",
      "waves",
      "ponytail",
      "curly",
      "fade",
      "side_part",
      "buzz",
      "hijab",
    ];
    const outfits: AvatarOutfitStyle[] = ["patterned", "blazer", "gocab_polo", "hoodie", "shirt"];
    const accessories: AvatarAccessory[] = ["none", "hoops", "choker", "glasses", "sunglasses", "headset"];
    const expressions: AvatarExpression[] = ["smile", "confident", "focused"];
    setConfig((prev) => ({
      ...prev,
      skinTone: pick(SKIN_TONE_GRID),
      hairStyle: pick(hairStyles),
      hairColor: pick(HAIR_COLORS),
      hairHighlightColor: pick(HIGHLIGHT_COLORS),
      eyeColor: pick(EYE_COLORS),
      outfitStyle: pick(outfits),
      outfitColor: pick(OUTFIT_COLORS),
      accessory: pick(accessories),
      expression: pick(expressions),
      trait: pick(traitKeys),
      freckles: Math.random() > 0.5,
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
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#646B78] via-[#8A919E] to-[#525864] text-white select-none"
    >
      {/* Studio Soft Spotlight */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(255,255,255,0.38)_0%,rgba(255,255,255,0.08)_42%,rgba(15,23,42,0.42)_100%)]" />

      {/* === TOP STUDIO BAR === */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-7 py-3.5">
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
              Personnalisez votre compagnon CRM ({agentRole}) — il vous suivra partout !
            </p>
          </div>
        </div>

        {/* Center Floating Tools (like inZOI top pill) */}
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 backdrop-blur-md border border-white/15">
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
            title="Style aléatoire"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Aléatoire</span>
          </button>
          <span className="w-px h-4 bg-white/20" />
          <button
            type="button"
            onClick={() => setConfig(DEFAULT_AVATAR_CONFIG)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
            title="Réinitialiser"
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
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-center gap-4 px-4 sm:px-7 overflow-y-auto py-2">
        {/* LEFT PANEL: Profile, Traits Tarot Card, Desired Life */}
        <aside className="lg:col-span-3 space-y-3 max-w-xs w-full mx-auto lg:mx-0">
          {/* Profile Card */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white/85">
                Profile
              </span>
              <span className="text-[11px] font-mono text-sky-200">{agentName}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">Age Group</span>
              <div className="flex items-center gap-1.5">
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
                <button
                  type="button"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      gender: c.gender === "female" ? "male" : "female",
                      hairStyle: c.gender === "female" ? "fade" : "bob_streak",
                    }))
                  }
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="w-14 text-center font-bold capitalize">{config.gender}</span>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      gender: c.gender === "female" ? "male" : "female",
                      hairStyle: c.gender === "female" ? "fade" : "bob_streak",
                    }))
                  }
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Traits Tarot-Style Card */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-white/85">
                Traits
              </span>
              <span className="text-[10px] text-amber-200/90">Darija Persona</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-14 h-20 rounded-xl bg-gradient-to-b from-[#D7C4B0] to-[#A48B73] border border-amber-100/50 flex flex-col items-center justify-center shadow-inner shrink-0">
                <span className="text-2xl">{currentTrait.emoji}</span>
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-[10px] text-white/75 leading-tight">{currentTrait.subtitle}</p>
                <h4 className="text-base font-black text-white leading-tight">
                  {currentTrait.title}
                </h4>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {currentTrait.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/85 font-semibold"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1 pt-1">
              {traitKeys.map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, trait: tk }))}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    config.trait === tk
                      ? "bg-amber-300 text-slate-950"
                      : "bg-white/10 text-white/80 hover:bg-white/20"
                  }`}
                >
                  {TRAIT_METADATA[tk].emoji} {TRAIT_METADATA[tk].title}
                </button>
              ))}
            </div>
          </div>

          {/* Desired Life / Motto */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3.5 space-y-1.5">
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
          <div className="rounded-2xl bg-black/25 backdrop-blur-xl border border-white/15 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                Couleur Unique Chat
              </span>
              <span
                className="w-4 h-4 rounded-full border border-white/60"
                style={{ backgroundColor: config.signatureColor }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AGENT_COLOR_PALETTE.map((swatch) => {
                const check = validateUniqueAgentColor(
                  swatch.hex,
                  takenColors.map((t) => ({ name: t.name, color: t.color }))
                );
                const isSelected =
                  config.signatureColor.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    disabled={!check.ok}
                    onClick={() => setConfig((c) => ({ ...c, signatureColor: swatch.hex }))}
                    className={`relative w-6 h-6 rounded-full border transition-all ${
                      isSelected
                        ? "ring-2 ring-white scale-110 border-white cursor-pointer"
                        : check.ok
                        ? "border-white/40 hover:scale-110 cursor-pointer"
                        : "border-white/15 opacity-30 cursor-not-allowed"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                    title={
                      check.ok
                        ? swatch.label
                        : `Indisponible — trop proche de ${check.conflictName}`
                    }
                  />
                );
              })}

              <label
                className="w-6 h-6 rounded-full border border-white/50 bg-white/15 hover:bg-white/25 flex items-center justify-center text-[10px] font-bold cursor-pointer"
                title="Couleur personnalisée"
              >
                +
                <input
                  type="color"
                  value={config.signatureColor}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, signatureColor: e.target.value.toUpperCase() }))
                  }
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
                ✓ Couleur unique vérifiée (aucun conflit avec l&apos;équipe)
              </p>
            )}
          </div>
        </aside>

        {/* CENTER STAGE: Live Mouse-Tracking Character */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
          <div className="relative flex items-center justify-center">
            <AgentAvatarRenderer
              config={config}
              lookX={look.x}
              lookY={look.y}
              size={300}
              interactiveTilt={true}
            />
          </div>
          <p className="mt-2 text-[11px] text-white/75 font-medium">
            Bougez la souris — votre avatar suit votre regard en temps réel 👀
          </p>
        </div>

        {/* RIGHT PANEL: Context-Sensitive Customization Card (inZOI Palette Style) */}
        <aside className="lg:col-span-4 w-full max-w-sm mx-auto lg:ml-auto rounded-3xl bg-white/95 text-slate-900 shadow-2xl border border-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-black text-slate-900">
              {activeTab === "PRESETS" && "Presets Rapides"}
              {activeTab === "SKIN" && "Skin & Teint"}
              {activeTab === "HAIR" && "Coiffure & Mèches"}
              {activeTab === "FACE" && "Visage & Expression"}
              {activeTab === "EYES" && "Yeux & Sourcils"}
              {activeTab === "OUTFIT" && "Tenue GoCab"}
              {activeTab === "ACCESSORIES" && "Accessoires"}
            </h3>
            {!forced && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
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
                  <span className="text-xs font-extrabold text-slate-900 block">
                    {preset.label}
                  </span>
                  <span className="text-[10px] text-slate-500">Appliquer le style</span>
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
                      config.skinTone === hex
                        ? "ring-2 ring-sky-500 scale-105 border-white"
                        : "border-slate-200 hover:scale-105"
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Skin Glow</span>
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
            </div>
          )}

          {activeTab === "HAIR" && (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Style de Coiffure
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "bob_streak", label: "Bob + Mèche" },
                      { id: "waves", label: "Ondulé Long" },
                      { id: "ponytail", label: "Queue de Cheval" },
                      { id: "curly", label: "Bouclé" },
                      { id: "fade", label: "Dégradé (Fade)" },
                      { id: "side_part", label: "Raie Latérale" },
                      { id: "buzz", label: "Court (Buzz)" },
                      { id: "hijab", label: "Hijab Chic" },
                    ] as { id: AvatarHairStyle; label: string }[]
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairStyle: h.id }))}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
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
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Couleur Principale
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairColor: hex }))}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
                        config.hairColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Mèche / Reflet (Highlight)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HIGHLIGHT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, hairHighlightColor: hex }))}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
                        config.hairHighlightColor === hex
                          ? "ring-2 ring-sky-500 scale-110"
                          : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "FACE" && (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Forme du Visage
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["oval", "round", "sharp"] as AvatarFaceShape[]).map((fs) => (
                    <button
                      key={fs}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, faceShape: fs }))}
                      className={`py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer ${
                        config.faceShape === fs
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {fs}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Expression
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["smile", "confident", "focused"] as AvatarExpression[]).map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, expression: ex }))}
                      className={`py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer ${
                        config.expression === ex
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="text-xs font-bold text-slate-700">Taches de rousseur (Freckles)</span>
                <input
                  type="checkbox"
                  checked={config.freckles}
                  onChange={(e) => setConfig((c) => ({ ...c, freckles: e.target.checked }))}
                  className="w-4 h-4 accent-sky-500"
                />
              </label>
            </div>
          )}

          {activeTab === "EYES" && (
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Couleur des Yeux
                </span>
                <div className="flex flex-wrap gap-2">
                  {EYE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyeColor: hex }))}
                      className={`w-8 h-8 rounded-full border cursor-pointer ${
                        config.eyeColor === hex ? "ring-2 ring-sky-500 scale-110" : "border-slate-300"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Style de Sourcils
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["natural", "arched", "bold"] as AvatarEyebrowStyle[]).map((eb) => (
                    <button
                      key={eb}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, eyebrowStyle: eb }))}
                      className={`py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer ${
                        config.eyebrowStyle === eb
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {eb}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "OUTFIT" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "patterned", label: "Style Zoi / Motif" },
                    { id: "blazer", label: "Blazer Pro" },
                    { id: "gocab_polo", label: "Polo GoCab" },
                    { id: "hoodie", label: "Hoodie Casual" },
                    { id: "shirt", label: "Chemise" },
                  ] as { id: AvatarOutfitStyle; label: string }[]
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, outfitStyle: o.id }))}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border text-left cursor-pointer ${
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
                <span className="text-[11px] font-bold text-slate-500 uppercase block mb-1.5">
                  Couleur de Tenue
                </span>
                <div className="flex flex-wrap gap-2">
                  {OUTFIT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, outfitColor: hex }))}
                      className={`w-7 h-7 rounded-full border cursor-pointer ${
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
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "none", label: "Aucun" },
                  { id: "hoops", label: "Boucles d'oreilles" },
                  { id: "choker", label: "Collier Choker" },
                  { id: "glasses", label: "Lunettes Pro" },
                  { id: "sunglasses", label: "Solaires" },
                  { id: "headset", label: "Casque Call Center" },
                ] as { id: AvatarAccessory; label: string }[]
              ).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, accessory: acc.id }))}
                  className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                    config.accessory === acc.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* === BOTTOM FLOATING CATEGORY DOCK (like inZOI bottom bar) === */}
      <footer className="relative z-10 flex items-center justify-center gap-1.5 px-4 py-3.5 overflow-x-auto">
        <div className="inline-flex items-center gap-1 bg-black/30 backdrop-blur-xl border border-white/15 rounded-2xl p-1.5">
          {(
            [
              { id: "PRESETS", label: "Presets", icon: Sparkles },
              { id: "SKIN", label: "Skin", icon: Palette },
              { id: "HAIR", label: "Hair", icon: Scissors },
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
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-white/80 hover:text-white hover:bg-white/10"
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
