"use client";

import React, { useEffect, useId, useState } from "react";
import { AgentAvatarConfig, DEFAULT_AVATAR_CONFIG } from "@/lib/agent-avatar";

interface AgentAvatarRendererProps {
  config: Partial<AgentAvatarConfig>;
  lookX?: number; // -1 to 1
  lookY?: number; // -1 to 1
  size?: number;
  className?: string;
  interactiveTilt?: boolean;
}

function shadeHex(hex: string, percent: number): string {
  const clean = (hex || "#F1C9AE").replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export default function AgentAvatarRenderer({
  config: rawConfig,
  lookX = 0,
  lookY = 0,
  size = 240,
  className = "",
  interactiveTilt = true,
}: AgentAvatarRendererProps) {
  const uid = useId().replace(/:/g, "");
  const [isBlinking, setIsBlinking] = useState(false);

  const config: AgentAvatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...rawConfig };

  useEffect(() => {
    const interval = setInterval(() => {
      setIsBlinking(true);
      const t = setTimeout(() => setIsBlinking(false), 140);
      return () => clearTimeout(t);
    }, 4200 + Math.random() * 2000);
    return () => clearInterval(interval);
  }, []);

  const clampedX = Math.max(-1, Math.min(1, lookX));
  const clampedY = Math.max(-1, Math.min(1, lookY));
  const pupilDx = clampedX * 4.2;
  const pupilDy = clampedY * 3.0;

  const skinDark = shadeHex(config.skinTone, -14);
  const skinLight = shadeHex(config.skinTone, Math.round((config.skinGlow ?? 35) * 0.16));
  const hairDark = shadeHex(config.hairColor, -15);
  const outfitDark = shadeHex(config.outfitColor, -18);
  const lipColor = config.lipColor || shadeHex(config.skinTone, -28);
  const beardCol = config.beardColor || config.hairColor;

  const baseJaw =
    config.faceShape === "round"
      ? 55
      : config.faceShape === "square"
      ? 54
      : config.faceShape === "sharp"
      ? 47
      : 51;
  const jawRx = baseJaw + Math.round((((config.jawWidth ?? 50) - 50) / 50) * 5);
  const chinHalf =
    config.faceShape === "square" ? 30 : config.faceShape === "round" ? 27 : 22;

  const tiltTransform = interactiveTilt
    ? `perspective(600px) rotateY(${clampedX * 9}deg) rotateX(${-clampedY * 7}deg)`
    : undefined;

  const isHijab = config.hairStyle === "hijab" || config.hairStyle === "hijab_satin";
  const eyeScale = 0.88 + ((config.eyeSize ?? 52) / 100) * 0.24;
  const eyeRy = config.eyeShape === "round" ? 8.6 : config.eyeShape === "sharp" ? 6.5 : config.eyeShape === "hooded" ? 6.8 : 7.6;

  if (config.customImageUrl) {
    return (
      <div
        className={`select-none transition-transform duration-150 ease-out overflow-hidden ${className}`}
        style={{
          width: size,
          height: size,
          transform: tiltTransform,
          borderRadius: size >= 180 ? "1.75rem" : "9999px",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={config.customImageUrl}
          alt="Agent Avatar"
          draggable={false}
          className="w-full h-full object-cover object-top drop-shadow-[0_12px_24px_rgba(15,23,42,0.18)]"
        />
      </div>
    );
  }

  return (
    <div
      className={`select-none transition-transform duration-150 ease-out ${className}`}
      style={{ width: size, height: size, transform: tiltTransform }}
    >
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full overflow-visible drop-shadow-[0_12px_24px_rgba(15,23,42,0.18)]"
      >
        <defs>
          <radialGradient id={`skin-${uid}`} cx="45%" cy="38%" r="65%">
            <stop offset="0%" stopColor={skinLight} />
            <stop offset="75%" stopColor={config.skinTone} />
            <stop offset="100%" stopColor={skinDark} />
          </radialGradient>
        </defs>

        {/* === BACK HAIR LAYER === */}
        {!isHijab && config.hairStyle === "bob_streak" && (
          <path
            d="M52,115 C50,60 76,30 120,30 C164,30 190,60 188,115 L193,174 C180,180 168,180 162,175 L162,120 L78,120 L76,176 C68,180 56,178 47,172 Z"
            fill={hairDark}
          />
        )}
        {!isHijab && config.hairStyle === "straight_lob" && (
          <path
            d="M50,115 C50,56 76,28 120,28 C164,28 190,56 190,115 L192,196 L160,196 L160,120 L80,120 L80,196 L48,196 Z"
            fill={hairDark}
          />
        )}
        {!isHijab && config.hairStyle === "waves" && (
          <path
            d="M46,118 C46,56 76,26 120,26 C164,26 194,56 194,118 C198,150 202,178 190,204 C174,210 164,202 162,190 L162,120 L78,120 L78,192 C74,205 62,210 48,202 C40,176 42,148 46,118 Z"
            fill={hairDark}
          />
        )}
        {!isHijab && config.hairStyle === "ponytail" && (
          <g>
            <path
              d="M148,54 C178,46 198,74 192,124 C188,150 176,162 164,154 C170,126 170,92 152,72 Z"
              fill={hairDark}
            />
            <circle cx="154" cy="60" r="8" fill={config.hairHighlightColor} />
          </g>
        )}
        {!isHijab && config.hairStyle === "bun" && (
          <g>
            <circle cx="120" cy="24" r="20" fill={hairDark} />
            <path d="M104,36 Q120,30 136,36" stroke={config.hairHighlightColor} strokeWidth="3" fill="none" />
          </g>
        )}
        {!isHijab && config.hairStyle === "curly" && (
          <g fill={hairDark}>
            <circle cx="62" cy="86" r="24" />
            <circle cx="178" cy="86" r="24" />
            <circle cx="54" cy="120" r="22" />
            <circle cx="186" cy="120" r="22" />
            <circle cx="64" cy="152" r="20" />
            <circle cx="176" cy="152" r="20" />
            <circle cx="120" cy="48" r="34" />
          </g>
        )}
        {!isHijab && config.hairStyle === "medium_wavy" && (
          <path
            d="M54,116 C52,58 78,30 120,30 C162,30 188,58 186,116 C186,136 176,148 168,144 L164,112 L76,112 L72,144 C64,148 54,136 54,116 Z"
            fill={hairDark}
          />
        )}
        {isHijab && (
          <path
            d="M52,118 C52,52 78,24 120,24 C162,24 188,52 188,118 L196,216 L44,216 Z"
            fill={config.hairColor}
          />
        )}

        {/* === SHOULDERS & OUTFIT === */}
        <g>
          <path
            d="M34,234 C36,192 68,176 120,176 C172,176 204,192 206,234 Z"
            fill={config.outfitColor}
          />
          {config.outfitStyle === "suit_tie" && (
            <g>
              <path d="M88,176 L120,232 L152,176 Z" fill="#F8FAFC" />
              <path d="M84,176 L104,226 L92,234 L68,186 Z" fill={outfitDark} />
              <path d="M156,176 L136,226 L148,234 L172,186 Z" fill={outfitDark} />
              <path d="M115,186 L125,186 L127,232 L113,232 Z" fill={config.outfitAccentColor || "#F59E0B"} />
              <polygon points="113,180 127,180 124,188 116,188" fill={shadeHex(config.outfitAccentColor || "#F59E0B", -15)} />
            </g>
          )}
          {config.outfitStyle === "blazer" && (
            <g>
              <path d="M90,178 L120,226 L150,178 Z" fill="#F8FAFC" />
              <path d="M84,178 L104,224 L92,234 L70,186 Z" fill={outfitDark} />
              <path d="M156,178 L136,224 L148,234 L170,186 Z" fill={outfitDark} />
            </g>
          )}
          {config.outfitStyle === "gocab_polo" && (
            <g>
              <path d="M92,176 L120,204 L148,176" fill="none" stroke={outfitDark} strokeWidth="5" />
              <rect x="115" y="192" width="10" height="22" rx="3" fill={outfitDark} />
              <circle cx="158" cy="208" r="8" fill="#FFFFFF" opacity="0.92" />
              <text x="158" y="211" textAnchor="middle" fontSize="8" fontWeight="900" fill={config.outfitColor}>
                G
              </text>
            </g>
          )}
          {config.outfitStyle === "open_shirt" && (
            <g>
              <path d="M94,176 L120,214 L146,176 Z" fill={config.skinTone} opacity="0.9" />
              <path d="M92,176 L112,208 L100,212 L82,184 Z" fill={outfitDark} />
              <path d="M148,176 L128,208 L140,212 L158,184 Z" fill={outfitDark} />
            </g>
          )}
          {config.outfitStyle === "turtleneck" && (
            <rect x="97" y="164" width="46" height="22" rx="8" fill={outfitDark} />
          )}
          {config.outfitStyle === "hoodie" && (
            <g>
              <path d="M78,182 Q120,208 162,182" fill="none" stroke={outfitDark} strokeWidth="9" strokeLinecap="round" />
              <line x1="106" y1="195" x2="106" y2="222" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="134" y1="195" x2="134" y2="222" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          )}
          {config.outfitStyle === "bomber" && (
            <g>
              <path d="M88,178 L120,232 L152,178 Z" fill="#F8FAFC" />
              <line x1="102" y1="184" x2="102" y2="234" stroke={config.outfitAccentColor || "#F59E0B"} strokeWidth="4" />
              <line x1="138" y1="184" x2="138" y2="234" stroke={config.outfitAccentColor || "#F59E0B"} strokeWidth="4" />
            </g>
          )}
          {config.outfitStyle === "patterned" && (
            <g opacity="0.9">
              <path d="M52,192 Q68,210 56,234" stroke="#1E3A5F" strokeWidth="6" fill="none" />
              <path d="M188,192 Q172,210 184,234" stroke="#1E3A5F" strokeWidth="6" fill="none" />
              <path d="M72,182 L82,234" stroke="#FBBF24" strokeWidth="5" />
              <path d="M168,182 L158,234" stroke="#FBBF24" strokeWidth="5" />
              <ellipse cx="120" cy="184" rx="34" ry="12" fill="none" stroke="#E8A4AE" strokeWidth="8" />
            </g>
          )}
        </g>

        {/* === NECK === */}
        <rect x="103" y="150" width="34" height="36" rx="14" fill={skinDark} />
        <path d="M103,156 Q120,168 137,156 L137,166 Q120,176 103,166 Z" fill="#000000" opacity="0.09" />

        {/* === NECK JEWELRY === */}
        {config.accessory === "choker" && (
          <g>
            <rect x="101" y="164" width="38" height="5" rx="2.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
            <circle cx="120" cy="170" r="3" fill="#FBBF24" />
          </g>
        )}
        {config.accessory === "chain" && (
          <path d="M100,172 Q120,192 140,172" fill="none" stroke="#FBBF24" strokeWidth="3.5" strokeLinecap="round" />
        )}
        {config.accessory === "pearls" && (
          <g fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.5">
            {[102, 108, 114, 120, 126, 132, 138].map((px, i) => (
              <circle key={px} cx={px} cy={172 + Math.sin((i / 6) * Math.PI) * 8} r="2.6" />
            ))}
          </g>
        )}

        {/* === EARS & EAR ACCESSORIES === */}
        {!isHijab && (
          <g>
            <ellipse cx={120 - jawRx + 1} cy="116" rx="7" ry="12" fill={skinDark} />
            <ellipse cx={120 + jawRx - 1} cy="116" rx="7" ry="12" fill={skinDark} />
            {config.accessory === "hoops" && (
              <>
                <circle cx={120 - jawRx} cy="130" r="7" fill="none" stroke="#FBBF24" strokeWidth="2.4" />
                <circle cx={120 + jawRx} cy="130" r="7" fill="none" stroke="#FBBF24" strokeWidth="2.4" />
              </>
            )}
            {config.accessory === "earbuds" && (
              <>
                <rect x={120 - jawRx - 1} y="116" width="4" height="11" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.7" />
                <rect x={120 + jawRx - 3} y="116" width="4" height="11" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.7" />
              </>
            )}
          </g>
        )}

        {/* === HEAD / FACE === */}
        <path
          d={`M${120 - jawRx},104 C${120 - jawRx},64 ${120 - jawRx + 16},48 120,48 C${120 + jawRx - 16},48 ${120 + jawRx},64 ${120 + jawRx},104 C${120 + jawRx},140 ${120 + chinHalf},164 120,166 C${120 - chinHalf},164 ${120 - jawRx},140 ${120 - jawRx},104 Z`}
          fill={`url(#skin-${uid})`}
        />

        {/* === BLUSH, FRECKLES & BEAUTY MARK === */}
        {(config.blushIntensity ?? 35) > 0 && (
          <g opacity={((config.blushIntensity ?? 35) / 100) * 0.28}>
            <ellipse cx="90" cy="124" rx="10" ry="5" fill="#F43F5E" />
            <ellipse cx="150" cy="124" rx="10" ry="5" fill="#F43F5E" />
          </g>
        )}
        {config.freckles && (
          <g fill="#9A5B3C" opacity="0.45">
            <circle cx="86" cy="121" r="1" />
            <circle cx="91" cy="123" r="0.9" />
            <circle cx="95" cy="120" r="1" />
            <circle cx="145" cy="120" r="1" />
            <circle cx="149" cy="123" r="0.9" />
            <circle cx="154" cy="121" r="1" />
          </g>
        )}
        {config.beautyMark && <circle cx="142" cy="133" r="1.4" fill="#3D2B1F" opacity="0.85" />}

        {/* === BEARD / FACIAL HAIR === */}
        {config.beardStyle === "stubble" && (
          <path
            d={`M${120 - jawRx + 4},122 C${120 - jawRx + 6},148 ${120 - chinHalf},163 120,165 C${120 + chinHalf},163 ${120 + jawRx - 6},148 ${120 + jawRx - 4},122 C${120 + jawRx - 12},144 ${120 + 22},154 120,154 C${120 - 22},154 ${120 - jawRx + 12},144 ${120 - jawRx + 4},122 Z`}
            fill={beardCol}
            opacity="0.28"
          />
        )}
        {config.beardStyle === "short_boxed" && (
          <path
            d={`M${120 - jawRx + 3},120 C${120 - jawRx + 5},149 ${120 - chinHalf},165 120,167 C${120 + chinHalf},165 ${120 + jawRx - 5},149 ${120 + jawRx - 3},120 C${120 + jawRx - 10},140 ${120 + 22},149 120,149 C${120 - 22},149 ${120 - jawRx + 10},140 ${120 - jawRx + 3},120 Z`}
            fill={beardCol}
            opacity="0.9"
          />
        )}
        {config.beardStyle === "full_beard" && (
          <path
            d={`M${120 - jawRx + 2},116 C${120 - jawRx + 2},152 ${120 - chinHalf - 4},174 120,178 C${120 + chinHalf + 4},174 ${120 + jawRx - 2},152 ${120 + jawRx - 2},116 C${120 + jawRx - 10},138 ${120 + 22},148 120,148 C${120 - 22},148 ${120 - jawRx + 10},138 ${120 - jawRx + 2},116 Z`}
            fill={beardCol}
          />
        )}
        {(config.beardStyle === "goatee" || config.beardStyle === "mustache_goatee") && (
          <g fill={beardCol}>
            <path d="M104,148 Q120,168 136,148 Q128,162 120,163 Q112,162 104,148 Z" />
          </g>
        )}
        {(config.beardStyle === "mustache_goatee" ||
          config.beardStyle === "short_boxed" ||
          config.beardStyle === "full_beard") && (
          <path
            d="M105,134 Q120,128 135,134 Q126,137 120,135 Q114,137 105,134 Z"
            fill={beardCol}
          />
        )}

        {/* === EYES (MOUSE-TRACKING) === */}
        {[97, 143].map((cx, idx) => (
          <g
            key={cx}
            transform={`translate(${cx}, 108) scale(${eyeScale}) translate(${-cx}, -108)`}
          >
            {isBlinking ? (
              <path
                d={`M${cx - 11},108 Q${cx},113 ${cx + 11},108`}
                stroke="#1E293B"
                strokeWidth="2.4"
                fill="none"
                strokeLinecap="round"
              />
            ) : (
              <>
                {config.eyeliner === "smoky" && (
                  <ellipse cx={cx} cy="108" rx="13.5" ry={eyeRy + 2} fill="#1E293B" opacity="0.24" />
                )}
                <ellipse cx={cx} cy="108" rx="11.5" ry={eyeRy} fill="#FFFFFF" />
                <g transform={`translate(${pupilDx}, ${pupilDy})`}>
                  <circle cx={cx} cy="108" r="5.6" fill={config.eyeColor} />
                  <circle cx={cx} cy="108" r="2.8" fill="#0F172A" />
                  <circle cx={cx - 1.8} cy="106" r="1.4" fill="#FFFFFF" />
                  <circle cx={cx + 1.5} cy="109.5" r="0.7" fill="#FFFFFF" opacity="0.8" />
                </g>
                <path
                  d={`M${cx - 12},107 Q${cx},${106 - eyeRy} ${cx + 12},107`}
                  stroke="#1E293B"
                  strokeWidth={config.eyeliner === "winged" ? "3" : config.gender === "female" ? "2.4" : "1.8"}
                  fill="none"
                  strokeLinecap="round"
                />
                {(config.eyeliner === "winged" || (config.eyeliner === "natural" && config.gender === "female")) && (
                  <path
                    d={
                      idx === 0
                        ? `M${cx - 12},107 L${cx - 16},${config.eyeliner === "winged" ? 101 : 104}`
                        : `M${cx + 12},107 L${cx + 16},${config.eyeliner === "winged" ? 101 : 104}`
                    }
                    stroke="#1E293B"
                    strokeWidth={config.eyeliner === "winged" ? "2.2" : "1.6"}
                    strokeLinecap="round"
                  />
                )}
              </>
            )}
          </g>
        ))}

        {/* === EYEBROWS === */}
        {(() => {
          const browW =
            config.eyebrowStyle === "bold"
              ? 4.4
              : config.eyebrowStyle === "arched"
              ? 2.6
              : config.eyebrowStyle === "sharp"
              ? 3.4
              : 3.2;
          const lift = config.expression === "confident" ? -1.5 : 0;
          const arch =
            config.eyebrowStyle === "arched"
              ? -4.5
              : config.eyebrowStyle === "sharp"
              ? -3.5
              : -2;
          return (
            <g stroke={hairDark} strokeWidth={browW} strokeLinecap="round" fill="none">
              <path d={`M84,${94 + lift} Q97,${90 + arch + lift} 109,${94 + lift}`} />
              <path d={`M131,${94 + lift} Q143,${90 + arch + lift} 156,${94 + lift}`} />
            </g>
          );
        })()}

        {/* === NOSE === */}
        {config.noseStyle === "button" ? (
          <path d="M116,124 Q120,127 124,124" stroke={skinDark} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        ) : config.noseStyle === "strong" ? (
          <path d="M120,104 L117,125 Q120,129 124,125" stroke={skinDark} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        ) : config.noseStyle === "slim" ? (
          <path d="M120,108 L119,125 Q120,127 122,125" stroke={skinDark} strokeWidth="1.7" fill="none" strokeLinecap="round" />
        ) : (
          <path d="M120,108 L118,125 Q120,128 123,125" stroke={skinDark} strokeWidth="2" fill="none" strokeLinecap="round" />
        )}

        {/* === MOUTH / EXPRESSION === */}
        {(config.expression === "smile" || config.expression === "grin") && (
          <path
            d={
              config.expression === "grin"
                ? "M104,138 Q120,153 136,138 Q120,145 104,138 Z"
                : "M107,139 Q120,150 133,139 Q120,145 107,139 Z"
            }
            fill="#FFFFFF"
            stroke={lipColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {config.expression === "confident" && (
          <path d="M108,140 Q120,147 133,138" stroke={lipColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        )}
        {config.expression === "focused" && (
          <path d="M110,141 Q120,143 130,141" stroke={lipColor} strokeWidth="3" fill="none" strokeLinecap="round" />
        )}

        {/* === FRONT HAIR & HIGHLIGHT STREAK === */}
        {isHijab ? (
          <g>
            <path
              d="M62,114 C62,56 84,34 120,34 C156,34 178,56 178,114 C172,72 148,54 120,54 C92,54 68,72 62,114 Z"
              fill={config.hairColor}
            />
            {config.hairStyle === "hijab_satin" && (
              <path
                d="M64,102 C74,64 98,48 120,48 C142,48 166,64 176,102"
                fill="none"
                stroke={config.hairHighlightColor}
                strokeWidth="3.5"
                opacity="0.85"
              />
            )}
          </g>
        ) : config.hairStyle === "bob_streak" ? (
          <g>
            <path
              d="M62,112 C62,54 88,36 124,36 C158,36 180,58 180,108 C174,78 156,64 134,62 C110,60 88,78 62,112 Z"
              fill={config.hairColor}
            />
            <path
              d="M126,38 C98,42 74,72 64,126 C60,148 64,162 72,172 C76,144 82,112 96,86 C108,64 122,52 132,48 Z"
              fill={config.hairHighlightColor}
            />
          </g>
        ) : config.hairStyle === "straight_lob" ? (
          <path
            d="M60,112 C60,52 88,34 120,34 C152,34 180,52 180,112 C168,72 146,56 120,56 C94,56 72,72 60,112 Z"
            fill={config.hairColor}
          />
        ) : config.hairStyle === "waves" ? (
          <path
            d="M58,110 C58,52 86,32 120,32 C154,32 182,52 182,110 C170,74 146,58 120,62 C94,58 70,74 58,110 Z"
            fill={config.hairColor}
          />
        ) : config.hairStyle === "ponytail" || config.hairStyle === "bun" ? (
          <path
            d="M64,104 C64,52 90,36 120,36 C150,36 176,52 176,104 C166,68 144,54 120,54 C96,54 74,68 64,104 Z"
            fill={config.hairColor}
          />
        ) : config.hairStyle === "curly" ? (
          <g fill={config.hairColor}>
            <circle cx="88" cy="54" r="18" />
            <circle cx="120" cy="46" r="20" />
            <circle cx="152" cy="54" r="18" />
            <circle cx="72" cy="70" r="14" />
            <circle cx="168" cy="70" r="14" />
          </g>
        ) : config.hairStyle === "fade" ? (
          <g>
            <path
              d="M68,94 C68,54 88,36 120,36 C152,36 172,54 172,94 C166,70 152,60 120,60 C88,60 74,70 68,94 Z"
              fill={config.hairColor}
            />
            <path d="M84,48 Q120,32 156,48 Q144,58 120,58 Q96,58 84,48 Z" fill={config.hairColor} />
            <path d="M98,43 Q120,37 140,45" stroke={config.hairHighlightColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        ) : config.hairStyle === "slick_back" ? (
          <path
            d="M66,98 C66,48 88,30 120,30 C152,30 174,48 174,98 C166,64 146,52 120,52 C94,52 74,64 66,98 Z"
            fill={config.hairColor}
          />
        ) : config.hairStyle === "pompadour" ? (
          <g>
            <path
              d="M68,96 C66,44 86,22 122,22 C156,22 174,46 172,96 C164,62 146,52 120,54 C94,56 76,66 68,96 Z"
              fill={config.hairColor}
            />
            <path d="M92,34 Q124,24 148,38" stroke={config.hairHighlightColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        ) : config.hairStyle === "side_part" ? (
          <g>
            <path
              d="M66,98 C66,52 88,36 122,36 C154,36 174,56 174,98 C164,68 146,58 118,62 C92,66 76,74 66,98 Z"
              fill={config.hairColor}
            />
            <path d="M88,52 L116,42" stroke={config.hairHighlightColor} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        ) : config.hairStyle === "medium_wavy" ? (
          <path
            d="M62,106 C62,50 88,32 120,32 C152,32 178,50 178,106 C166,70 144,58 120,62 C96,58 74,70 62,106 Z"
            fill={config.hairColor}
          />
        ) : (
          <path
            d="M68,96 C68,56 90,40 120,40 C150,40 172,56 172,96 C166,68 148,58 120,58 C92,58 74,68 68,96 Z"
            fill={config.hairColor}
          />
        )}

        {/* === CAP === */}
        {config.accessory === "cap" && !isHijab && (
          <g>
            <path d="M64,74 C66,38 92,28 120,28 C148,28 174,38 176,74 Z" fill={config.outfitColor} />
            <path d="M58,72 Q120,60 186,74 Q146,82 58,72 Z" fill={outfitDark} />
            <circle cx="120" cy="52" r="7" fill="#FFFFFF" opacity="0.9" />
            <text x="120" y="55" textAnchor="middle" fontSize="8" fontWeight="900" fill={config.outfitColor}>
              G
            </text>
          </g>
        )}

        {/* === EYEWEAR === */}
        {config.eyewear !== "none" && (
          <g>
            {config.eyewear === "round_glasses" ? (
              <>
                <circle cx="97" cy="108" r="16" fill="rgba(255,255,255,0.16)" stroke="#1E293B" strokeWidth="2.4" />
                <circle cx="143" cy="108" r="16" fill="rgba(255,255,255,0.16)" stroke="#1E293B" strokeWidth="2.4" />
                <line x1="113" y1="108" x2="127" y2="108" stroke="#1E293B" strokeWidth="2.4" />
              </>
            ) : (
              <>
                <rect
                  x="79"
                  y="97"
                  width="35"
                  height={config.eyewear === "aviators" ? "25" : "22"}
                  rx={config.eyewear === "aviators" ? "10" : "6"}
                  fill={
                    config.eyewear === "sunglasses"
                      ? "#0F172A"
                      : config.eyewear === "aviators"
                      ? "rgba(217,119,6,0.28)"
                      : "rgba(255,255,255,0.16)"
                  }
                  fillOpacity={config.eyewear === "sunglasses" ? 0.9 : 1}
                  stroke="#1E293B"
                  strokeWidth="2.5"
                />
                <rect
                  x="126"
                  y="97"
                  width="35"
                  height={config.eyewear === "aviators" ? "25" : "22"}
                  rx={config.eyewear === "aviators" ? "10" : "6"}
                  fill={
                    config.eyewear === "sunglasses"
                      ? "#0F172A"
                      : config.eyewear === "aviators"
                      ? "rgba(217,119,6,0.28)"
                      : "rgba(255,255,255,0.16)"
                  }
                  fillOpacity={config.eyewear === "sunglasses" ? 0.9 : 1}
                  stroke="#1E293B"
                  strokeWidth="2.5"
                />
                <line x1="114" y1="106" x2="126" y2="106" stroke="#1E293B" strokeWidth="2.5" />
              </>
            )}
          </g>
        )}

        {/* === HEADSET === */}
        {config.accessory === "headset" && (
          <g>
            <path d="M62,110 C62,48 88,28 120,28 C152,28 178,48 178,110" fill="none" stroke="#1E293B" strokeWidth="5" />
            <rect x="56" y="100" width="12" height="28" rx="6" fill="#0F172A" />
            <rect x="172" y="100" width="12" height="28" rx="6" fill="#0F172A" />
            <path d="M62,126 Q72,146 104,146" fill="none" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="106" cy="146" r="3.5" fill="#10B981" />
          </g>
        )}
      </svg>
    </div>
  );
}
