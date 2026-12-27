"use client";

import React, { useEffect, useRef, useState } from "react";

export type AvatarMood = "thriving" | "good" | "concerned" | "stressed";
export type AgentGender = "female" | "male";

export type AgentPersonaId =
  | "nour"
  | "kaoutar"
  | "salma"
  | "aziz"
  | "mehdi"
  | "ayoub_gsaib"
  | "ayoub_rassid"
  | "hamza"
  | "mouad"
  | "generic_female"
  | "generic_male";

interface InteractiveAgentAvatarProps {
  agentName: string;
  agentEmail?: string;
  role: string;
  mood: AvatarMood;
  attainmentPct: number;
}

interface PersonaConfig {
  id: AgentPersonaId;
  gender: AgentGender;
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  lipColor: string;
  hairColor: string;
  hairHighlight: string;
  irisColor: string;
  jacketPrimary: string;
  jacketSecondary: string;
  jacketAccent: string;
  hasHeadset: boolean;
  roleBadgeText: string;
}

export function resolveAgentPersona(
  name: string,
  email: string = "",
  role: string = ""
): PersonaConfig {
  const n = `${name} ${email}`.toLowerCase();

  // Explicit gender & persona mapping per GoCab roster:
  // Nour: female, Kaoutar: female, Salma: female,
  // Aziz: male, Ayoub Gsaib: male, Ayoub Rassid: male, Mouad: male, Hamza: male, Mehdi: male
  if (n.includes("nour")) {
    return {
      id: "nour",
      gender: "female",
      skinBase: "#DDA885",
      skinShadow: "#C28763",
      skinHighlight: "#F0C4A6",
      lipColor: "#B8565F",
      hairColor: "#1D1616",
      hairHighlight: "#3B2D2D",
      irisColor: "#4A3222",
      jacketPrimary: "#E06D2B", // Sporty vibrant jacket inspired by reference photo + GoCab accents
      jacketSecondary: "#35588F",
      jacketAccent: "#F8FAFC",
      hasHeadset: false,
      roleBadgeText: "BRAND & TRAFIC",
    };
  }

  if (n.includes("kaoutar")) {
    return {
      id: "kaoutar",
      gender: "female",
      skinBase: "#E5B694",
      skinShadow: "#C99572",
      skinHighlight: "#F6D2B6",
      lipColor: "#BE5B67",
      hairColor: "#241917",
      hairHighlight: "#49332E",
      irisColor: "#3D2B1F",
      jacketPrimary: "#35588F",
      jacketSecondary: "#5D6B2D",
      jacketAccent: "#E2E8F0",
      hasHeadset: true,
      roleBadgeText: "ACQUISITION",
    };
  }

  if (n.includes("salma")) {
    return {
      id: "salma",
      gender: "female",
      skinBase: "#E2B18E",
      skinShadow: "#C58F6B",
      skinHighlight: "#F4CBAE",
      lipColor: "#B55262",
      hairColor: "#2B1D19",
      hairHighlight: "#5A3E35",
      irisColor: "#4E3629",
      jacketPrimary: "#0F766E",
      jacketSecondary: "#35588F",
      jacketAccent: "#F1F5F9",
      hasHeadset: false,
      roleBadgeText: "SINISTRES & SAV",
    };
  }

  if (n.includes("gsaib") || (n.includes("ayoub") && role === "ONBOARDING_SPECIALIST")) {
    return {
      id: "ayoub_gsaib",
      gender: "male",
      skinBase: "#D7A17C",
      skinShadow: "#B8805B",
      skinHighlight: "#E9BA99",
      lipColor: "#A66A5E",
      hairColor: "#1A181B",
      hairHighlight: "#353238",
      irisColor: "#3B281E",
      jacketPrimary: "#2B4C7E",
      jacketSecondary: "#6E8034",
      jacketAccent: "#F8FAFC",
      hasHeadset: false,
      roleBadgeText: "FORMATION",
    };
  }

  if (n.includes("aziz")) {
    return {
      id: "aziz",
      gender: "male",
      skinBase: "#D19A73",
      skinShadow: "#B27A55",
      skinHighlight: "#E4B390",
      lipColor: "#9E6358",
      hairColor: "#18171A",
      hairHighlight: "#323036",
      irisColor: "#36251B",
      jacketPrimary: "#35588F",
      jacketSecondary: "#1E293B",
      jacketAccent: "#C8DF66",
      hasHeadset: false,
      roleBadgeText: "FLOTTE · AZIZ",
    };
  }

  if (n.includes("mehdi")) {
    return {
      id: "mehdi",
      gender: "male",
      skinBase: "#D9A47F",
      skinShadow: "#BA8360",
      skinHighlight: "#ECBE9E",
      lipColor: "#A2675B",
      hairColor: "#1E1B18",
      hairHighlight: "#3D3731",
      irisColor: "#422E22",
      jacketPrimary: "#4E5C24",
      jacketSecondary: "#223759",
      jacketAccent: "#F8FAFC",
      hasHeadset: false,
      roleBadgeText: "FLOTTE · MEHDI",
    };
  }

  if (n.includes("hamza")) {
    return {
      id: "hamza",
      gender: "male",
      skinBase: "#CE966F",
      skinShadow: "#AF7751",
      skinHighlight: "#E2B08D",
      lipColor: "#9B6054",
      hairColor: "#171619",
      hairHighlight: "#302E35",
      irisColor: "#38261C",
      jacketPrimary: "#233B63",
      jacketSecondary: "#5D6B2D",
      jacketAccent: "#38BDF8",
      hasHeadset: true,
      roleBadgeText: "SUPERVISEUR",
    };
  }

  if (n.includes("rassid") || (n.includes("ayoub") && role === "FIELD_SUPERVISOR")) {
    return {
      id: "ayoub_rassid",
      gender: "male",
      skinBase: "#D49E78",
      skinShadow: "#B47D58",
      skinHighlight: "#E7B796",
      lipColor: "#9F6559",
      hairColor: "#1B191D",
      hairHighlight: "#38343C",
      irisColor: "#3B281E",
      jacketPrimary: "#2A4365",
      jacketSecondary: "#5D6B2D",
      jacketAccent: "#A3BE4C",
      hasHeadset: true,
      roleBadgeText: "TERRAIN",
    };
  }

  if (n.includes("mouad") || role === "OPS_MANAGER" || role === "ADMIN") {
    return {
      id: "mouad",
      gender: "male",
      skinBase: "#D8A37E",
      skinShadow: "#B8815D",
      skinHighlight: "#EBBC9B",
      lipColor: "#A1665B",
      hairColor: "#19181C",
      hairHighlight: "#35333B",
      irisColor: "#3A281E",
      jacketPrimary: "#1E3557",
      jacketSecondary: "#5D6B2D",
      jacketAccent: "#C8DF66",
      hasHeadset: false,
      roleBadgeText: "OPS DIRECTOR",
    };
  }

  return {
    id: "generic_male",
    gender: "male",
    skinBase: "#D6A17C",
    skinShadow: "#B67F5A",
    skinHighlight: "#E9B998",
    lipColor: "#A0655A",
    hairColor: "#1C1A1E",
    hairHighlight: "#37333B",
    irisColor: "#3B281E",
    jacketPrimary: "#35588F",
    jacketSecondary: "#5D6B2D",
    jacketAccent: "#F8FAFC",
    hasHeadset: role === "LEAD_ACQUISITION_JR",
    roleBadgeText: role || "GOCAB TEAM",
  };
}

export default function InteractiveAgentAvatar({
  agentName,
  agentEmail,
  role,
  mood,
  attainmentPct,
}: InteractiveAgentAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef({ x: 0, y: 0 });
  const currentRef = useRef({ x: 0, y: 0 });
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);

  const persona = resolveAgentPersona(agentName, agentEmail, role);

  // Smooth 60fps spring-lerp mouse tracking across the viewport
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 340));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 280));
      targetRef.current = { x: nx, y: ny };
    };

    const handleMouseLeave = () => {
      targetRef.current = { x: 0, y: 0 };
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mouseleave", handleMouseLeave);

    let rafId = 0;
    const tick = () => {
      const dx = targetRef.current.x - currentRef.current.x;
      const dy = targetRef.current.y - currentRef.current.y;
      currentRef.current.x += dx * 0.12;
      currentRef.current.y += dy * 0.12;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        setLook({ x: currentRef.current.x, y: currentRef.current.y });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Natural periodic eye blink
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      const nextMs = 2600 + Math.random() * 3200;
      timeoutId = setTimeout(() => {
        setIsBlinking(true);
        setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, nextMs);
    };
    scheduleBlink();
    return () => clearTimeout(timeoutId);
  }, []);

  // Multi-layer 2.5D parallax offsets
  const ringX = -look.x * 7;
  const ringY = -look.y * 5;
  const bodyX = look.x * 4.5;
  const bodyY = look.y * 2.5;
  const headX = look.x * 10;
  const headY = look.y * 7;
  const faceX = look.x * 14;
  const faceY = look.y * 9.5;
  const pupilX = look.x * 4.6;
  const pupilY = look.y * 3.4;
  const backHairX = headX * 0.65;
  const backHairY = headY * 0.65;

  const moodGlowColor =
    mood === "thriving"
      ? "rgba(200, 223, 102, 0.36)"
      : mood === "good"
      ? "rgba(110, 162, 245, 0.28)"
      : mood === "concerned"
      ? "rgba(245, 158, 11, 0.30)"
      : "rgba(244, 63, 94, 0.34)";

  if (persona.id === "nour") {
    const tiltY = look.x * 11;
    const tiltX = -look.y * 8;
    const borderGlow =
      mood === "thriving"
        ? "rgba(235, 254, 129, 0.85)"
        : mood === "good"
        ? "rgba(110, 162, 245, 0.75)"
        : mood === "concerned"
        ? "rgba(245, 158, 11, 0.80)"
        : "rgba(244, 63, 94, 0.85)";
    return (
      <div
        ref={containerRef}
        className="relative w-full h-full flex items-end justify-center select-none pointer-events-none"
      >
        {/* Dynamic Mood Aura Glow */}
        <div
          style={{
            background: `radial-gradient(circle, ${moodGlowColor} 0%, transparent 68%)`,
            transform: `translate3d(${ringX}px, ${ringY}px, 0)`,
          }}
          className="absolute inset-x-4 top-2 bottom-6 rounded-full blur-2xl transition-colors duration-500"
        />

        {/* Concentric Radar Halo Rings behind custom 3D avatar */}
        <svg
          viewBox="0 0 320 330"
          className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
        >
          <g
            transform={`translate(${ringX}, ${ringY})`}
            stroke="rgba(255,255,255,0.10)"
            fill="none"
          >
            <circle cx="160" cy="165" r="102" strokeWidth="1" />
            <circle cx="160" cy="165" r="132" strokeWidth="1" strokeDasharray="4 6" />
            <circle cx="160" cy="165" r="158" strokeWidth="1" opacity="0.55" />
          </g>
        </svg>

        {/* Custom 3D Pixar Presenter Portrait with Live 2.5D Mouse Parallax */}
        <div
          className="relative z-10 mb-2 w-[238px] sm:w-[258px] h-[296px] sm:h-[316px] rounded-[2.25rem] overflow-hidden shadow-[0_24px_48px_rgba(0,0,0,0.52)] transition-transform duration-100 ease-out"
          style={{
            transform: `perspective(800px) translate3d(${headX * 0.55}px, ${headY * 0.45}px, 0) rotateY(${tiltY}deg) rotateX(${tiltX}deg)`,
            border: `3px solid ${borderGlow}`,
            background: "#F3F9FC",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/nour-avatar-full.jpg"
            alt={agentName}
            draggable={false}
            className="w-full h-full object-cover object-top scale-[1.02]"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
          <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center">
            <span className="px-3 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/25 text-[10px] font-extrabold tracking-widest text-[#EBFE81] uppercase">
              {persona.roleBadgeText} · {Math.round(attainmentPct)}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  const renderBackHair = () => {
    if (persona.gender !== "female") return null;
    if (persona.id === "nour") {
      // Twin high space-buns + long braided tendrils framing shoulders (inspired by reference photo!)
      return (
        <g transform={`translate(${backHairX}, ${backHairY})`}>
          <circle cx="114" cy="64" r="28" fill={persona.hairColor} />
          <circle cx="206" cy="64" r="28" fill={persona.hairColor} />
          <circle cx="108" cy="56" r="10" fill={persona.hairHighlight} opacity="0.45" />
          <circle cx="200" cy="56" r="10" fill={persona.hairHighlight} opacity="0.45" />
          {/* Braided tendrils */}
          <path
            d="M112 135 C104 175, 108 220, 102 272"
            stroke={persona.hairColor}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray="6 4"
            fill="none"
          />
          <path
            d="M208 135 C216 175, 212 220, 218 272"
            stroke={persona.hairColor}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray="6 4"
            fill="none"
          />
        </g>
      );
    }
    if (persona.id === "kaoutar") {
      // Flowing voluminous waves
      return (
        <g transform={`translate(${backHairX}, ${backHairY})`}>
          <path
            d="M96 118 C82 165, 86 232, 98 272 L222 272 C234 232, 238 165, 224 118 C210 70, 110 70, 96 118 Z"
            fill={persona.hairColor}
          />
          <path
            d="M104 128 C94 172, 98 225, 106 262"
            stroke={persona.hairHighlight}
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
            opacity="0.45"
          />
        </g>
      );
    }
    // Salma / Generic Female: High sculpted ponytail + sleek crown volume
    return (
      <g transform={`translate(${backHairX}, ${backHairY})`}>
        <ellipse cx="160" cy="62" rx="34" ry="22" fill={persona.hairColor} />
        <path
          d="M190 66 C228 84, 236 156, 222 238 C212 210, 206 165, 194 134 Z"
          fill={persona.hairColor}
        />
        <path
          d="M104 118 C96 165, 100 212, 110 245 L210 245 C220 212, 224 165, 216 118 Z"
          fill={persona.hairColor}
        />
      </g>
    );
  };

  const renderFrontHair = () => {
    if (persona.gender === "female") {
      if (persona.id === "nour") {
        return (
          <g>
            <path
              d="M107 118 C110 78, 210 78, 213 118 C202 96, 178 92, 160 95 C142 92, 118 96, 107 118 Z"
              fill={persona.hairColor}
            />
            {/* Baby hair & center part detail */}
            <path
              d="M160 83 L160 96"
              stroke={persona.skinBase}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        );
      }
      if (persona.id === "kaoutar") {
        return (
          <path
            d="M104 126 C104 76, 216 76, 216 126 C202 98, 175 90, 146 98 C126 104, 112 114, 104 126 Z"
            fill={persona.hairColor}
          />
        );
      }
      // Salma
      return (
        <path
          d="M105 122 C108 76, 212 76, 215 122 C200 96, 180 92, 160 92 C140 92, 120 96, 105 122 Z"
          fill={persona.hairColor}
        />
      );
    }

    // Male hairstyles differentiated by agent
    if (persona.id === "mehdi" || persona.id === "mouad") {
      // Textured executive quiff fade
      return (
        <g>
          <path
            d="M106 122 C104 82, 130 66, 164 66 C198 66, 216 84, 214 122 C208 100, 190 90, 160 90 C130 90, 112 100, 106 122 Z"
            fill={persona.hairColor}
          />
          <path
            d="M126 76 C148 68, 182 70, 198 82"
            stroke={persona.hairHighlight}
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
            opacity="0.5"
          />
        </g>
      );
    }

    if (persona.id === "hamza" || persona.id === "ayoub_gsaib") {
      // Wavy brushed-back top
      return (
        <g>
          <path
            d="M105 124 C102 80, 126 64, 160 64 C194 64, 218 80, 215 124 C207 98, 186 92, 160 92 C134 92, 113 98, 105 124 Z"
            fill={persona.hairColor}
          />
          <path
            d="M120 82 Q160 66 200 82"
            stroke={persona.hairHighlight}
            strokeWidth="4"
            fill="none"
            opacity="0.45"
          />
        </g>
      );
    }

    // Aziz / Ayoub Rassid: Clean athletic crop fade
    return (
      <path
        d="M107 122 C106 84, 128 70, 160 70 C192 70, 214 84, 213 122 C205 100, 186 93, 160 93 C134 93, 115 100, 107 122 Z"
        fill={persona.hairColor}
      />
    );
  };

  const renderFacialHair = () => {
    if (persona.gender === "female") return null;
    if (persona.id === "hamza" || persona.id === "aziz" || persona.id === "ayoub_rassid" || persona.id === "mouad") {
      // Groomed short boxed beard + mustache
      return (
        <g opacity="0.82">
          <path
            d="M114 156 C116 186, 136 205, 160 205 C184 205, 204 186, 206 156 C201 174, 186 190, 160 190 C134 190, 119 174, 114 156 Z"
            fill={persona.hairColor}
          />
          <path
            d="M141 168 Q160 162 179 168"
            stroke={persona.hairColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }
    // Mehdi / Ayoub Gsaib: Light refined jawline stubble + mustache
    return (
      <g opacity="0.45">
        <path
          d="M116 160 C120 188, 138 203, 160 203 C182 203, 200 188, 204 160 C198 176, 184 191, 160 191 C136 191, 122 176, 116 160 Z"
          fill={persona.hairColor}
        />
        <path
          d="M143 168 Q160 163 177 168"
          stroke={persona.hairColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    );
  };

  const renderEyebrows = () => {
    if (mood === "thriving") {
      // Confident lifted brows
      return (
        <g stroke={persona.hairColor} strokeWidth="4.2" strokeLinecap="round" fill="none">
          <path d="M124 123 Q138 116 149 121" />
          <path d="M171 121 Q182 116 196 123" />
        </g>
      );
    }
    if (mood === "good") {
      return (
        <g stroke={persona.hairColor} strokeWidth="4" strokeLinecap="round" fill="none">
          <path d="M124 125 Q137 120 149 124" />
          <path d="M171 124 Q183 120 196 125" />
        </g>
      );
    }
    if (mood === "concerned") {
      // Slightly furrowed determined/concerned brows
      return (
        <g stroke={persona.hairColor} strokeWidth="4.2" strokeLinecap="round" fill="none">
          <path d="M124 123 Q137 125 149 127" />
          <path d="M171 126 Q183 122 196 125" />
        </g>
      );
    }
    // Stressed / Bad result: Worried upturned inner brows
    return (
      <g stroke={persona.hairColor} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <path d="M123 129 Q136 125 149 119" />
        <path d="M171 119 Q184 125 197 129" />
      </g>
    );
  };

  const renderMouth = () => {
    if (mood === "thriving") {
      // Big proud beaming smile
      return (
        <g>
          <path
            d="M142 173 Q160 191 178 173 Z"
            fill="#7F1D1D"
          />
          <path
            d="M145 174 Q160 180 175 174"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M141 173 Q160 192 179 173"
            stroke={persona.lipColor}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }
    if (mood === "good") {
      // Warm confident smile
      return (
        <path
          d="M145 175 Q160 185 175 175"
          stroke={persona.lipColor}
          strokeWidth="3.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (mood === "concerned") {
      // Slight tense asymmetric line
      return (
        <path
          d="M147 179 Q160 176 173 180"
          stroke={persona.lipColor}
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    // Stressed / Bad result: Clear unhappy frown
    return (
      <path
        d="M144 184 Q160 171 176 184"
        stroke={persona.lipColor}
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-end justify-center select-none pointer-events-none"
    >
      {/* Dynamic Mood Aura Glow */}
      <div
        style={{
          background: `radial-gradient(circle, ${moodGlowColor} 0%, transparent 68%)`,
          transform: `translate3d(${ringX}px, ${ringY}px, 0)`,
        }}
        className="absolute inset-x-4 top-2 bottom-6 rounded-full blur-2xl transition-colors duration-500"
      />

      <svg
        viewBox="0 0 320 330"
        className="relative z-10 w-[290px] sm:w-[320px] h-[310px] sm:h-[335px] overflow-visible drop-shadow-[0_22px_32px_rgba(0,0,0,0.48)]"
      >
        <defs>
          <linearGradient id={`skinGrad-${persona.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={persona.skinHighlight} />
            <stop offset="55%" stopColor={persona.skinBase} />
            <stop offset="100%" stopColor={persona.skinShadow} />
          </linearGradient>
          <linearGradient id={`jacketGrad-${persona.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={persona.jacketPrimary} />
            <stop offset="100%" stopColor={persona.jacketSecondary} />
          </linearGradient>
        </defs>

        {/* Concentric Radar Halo Rings (inspired by Channel Analytics hero background) */}
        <g
          transform={`translate(${ringX}, ${ringY})`}
          stroke="rgba(255,255,255,0.08)"
          fill="none"
        >
          <circle cx="160" cy="165" r="95" strokeWidth="1" />
          <circle cx="160" cy="165" r="126" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="160" cy="165" r="154" strokeWidth="1" opacity="0.55" />
        </g>

        {/* Back Hair Layer */}
        {renderBackHair()}

        {/* Shoulders & Post-Specific Jacket */}
        <g transform={`translate(${bodyX}, ${bodyY})`}>
          <path
            d="M58 330 C62 252, 98 224, 160 224 C222 224, 258 252, 262 330 Z"
            fill={`url(#jacketGrad-${persona.id})`}
          />
          {/* Sporty / Executive Shoulder Stripes */}
          <path
            d="M78 258 L118 232 M84 267 L123 241"
            stroke={persona.jacketAccent}
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M242 258 L202 232 M236 267 L197 241"
            stroke={persona.jacketAccent}
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          {/* Center Collar & Zip Line */}
          <path
            d="M134 218 L160 256 L186 218"
            fill="#0F172A"
            opacity="0.82"
          />
          <line
            x1="160"
            y1="256"
            x2="160"
            y2="330"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="2.5"
          />
          {/* Role Crest Patch on Chest */}
          <g transform="translate(186, 266)">
            <rect
              x="0"
              y="0"
              width="52"
              height="18"
              rx="9"
              fill="rgba(15,23,42,0.65)"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
            />
            <text
              x="26"
              y="12"
              textAnchor="middle"
              fill="#C8DF66"
              fontSize="6.5"
              fontWeight="800"
              letterSpacing="0.06em"
            >
              {persona.roleBadgeText}
            </text>
          </g>
        </g>

        {/* Neck */}
        <g transform={`translate(${headX * 0.7}, ${headY * 0.7})`}>
          <rect
            x="141"
            y="188"
            width="38"
            height="46"
            rx="16"
            fill={persona.skinShadow}
          />
        </g>

        {/* Head, Ears, Hair & Headset */}
        <g transform={`translate(${headX}, ${headY})`}>
          {/* Ears */}
          <ellipse cx="105" cy="146" rx="9" ry="15" fill={persona.skinShadow} />
          <ellipse cx="215" cy="146" rx="9" ry="15" fill={persona.skinShadow} />

          {/* Female Earrings */}
          {persona.gender === "female" && (
            <g>
              <circle
                cx="104"
                cy="163"
                r="5.5"
                stroke="#FACC15"
                strokeWidth="2"
                fill="none"
              />
              <circle
                cx="216"
                cy="163"
                r="5.5"
                stroke="#FACC15"
                strokeWidth="2"
                fill="none"
              />
            </g>
          )}

          {/* Main Face Contour */}
          <path
            d="M107 124 C107 82, 213 82, 213 124 C213 172, 190 204, 160 204 C130 204, 107 172, 107 124 Z"
            fill={`url(#skinGrad-${persona.id})`}
          />

          {/* Facial Hair (for Male Agents) */}
          {renderFacialHair()}

          {/* Front Hair */}
          {renderFrontHair()}

          {/* Role Headset (for Acquisition & Field Comms) */}
          {persona.hasHeadset && (
            <g>
              <path
                d="M102 142 C100 76, 220 76, 218 142"
                stroke="#1E293B"
                strokeWidth="5"
                fill="none"
              />
              <rect x="95" y="132" width="12" height="26" rx="6" fill="#0F172A" stroke="#64748B" strokeWidth="1.5" />
              <path
                d="M101 155 Q112 184 142 186"
                stroke="#1E293B"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="144" cy="186" r="4" fill="#C8DF66" />
            </g>
          )}
        </g>

        {/* Interactive Facial Features Layer (Strongest Parallax + Eye Tracking) */}
        <g transform={`translate(${faceX}, ${faceY})`}>
          {/* Eyebrows */}
          {renderEyebrows()}

          {/* Cheek Blush when Thriving */}
          {mood === "thriving" && (
            <g opacity="0.32" fill="#F43F5E">
              <ellipse cx="127" cy="158" rx="11" ry="6" />
              <ellipse cx="193" cy="158" rx="11" ry="6" />
            </g>
          )}

          {/* Eyes (Blink or Mouse-Tracked Irises) */}
          {isBlinking ? (
            <g stroke={persona.hairColor} strokeWidth="3.4" strokeLinecap="round" fill="none">
              <path d="M126 141 Q137 146 148 141" />
              <path d="M172 141 Q183 146 194 141" />
            </g>
          ) : (
            <g>
              {/* Left Eye */}
              <ellipse cx="137" cy="140" rx="12" ry="8.5" fill="#FFFFFF" />
              <g transform={`translate(${pupilX}, ${pupilY})`}>
                <circle cx="137" cy="140" r="5.8" fill={persona.irisColor} />
                <circle cx="137" cy="140" r="3" fill="#090D16" />
                <circle cx="139" cy="138" r="1.8" fill="#FFFFFF" />
                {mood === "thriving" && (
                  <circle cx="134.8" cy="142" r="1" fill="#FFFFFF" />
                )}
              </g>
              {/* Eyelash / Upper Lid */}
              <path
                d="M124 138 Q137 130 149 138"
                stroke={persona.hairColor}
                strokeWidth={persona.gender === "female" ? "3.2" : "2.2"}
                strokeLinecap="round"
                fill="none"
              />

              {/* Right Eye */}
              <ellipse cx="183" cy="140" rx="12" ry="8.5" fill="#FFFFFF" />
              <g transform={`translate(${pupilX}, ${pupilY})`}>
                <circle cx="183" cy="140" r="5.8" fill={persona.irisColor} />
                <circle cx="183" cy="140" r="3" fill="#090D16" />
                <circle cx="185" cy="138" r="1.8" fill="#FFFFFF" />
                {mood === "thriving" && (
                  <circle cx="180.8" cy="142" r="1" fill="#FFFFFF" />
                )}
              </g>
              <path
                d="M171 138 Q183 130 196 138"
                stroke={persona.hairColor}
                strokeWidth={persona.gender === "female" ? "3.2" : "2.2"}
                strokeLinecap="round"
                fill="none"
              />
            </g>
          )}

          {/* Nose */}
          <path
            d="M160 139 L157 156 Q160 159 164 156"
            stroke={persona.skinShadow}
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />

          {/* Mouth (Reacts to KPI Mood) */}
          {renderMouth()}

          {/* Animated Sweat Drop when Stressed / Behind Target */}
          {mood === "stressed" && (
            <path
              d="M203 114 C203 114, 209 123, 209 127 A6 6 0 1 1 197 127 C197 123, 203 114, 203 114 Z"
              fill="#38BDF8"
              opacity="0.9"
              className="animate-bounce"
            />
          )}
        </g>
      </svg>

      {/* Live Mood Reaction Pill Floating on Shoulder */}
      <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full backdrop-blur-md bg-black/55 border border-white/15 text-[10.5px] font-semibold text-white flex items-center gap-1.5 shadow-lg">
        <span>
          {mood === "thriving"
            ? "🤩"
            : mood === "good"
            ? "😊"
            : mood === "concerned"
            ? "🤨"
            : "😟"}
        </span>
        <span className="font-mono text-[#C8DF66]">{Math.round(attainmentPct)}%</span>
      </div>
    </div>
  );
}
