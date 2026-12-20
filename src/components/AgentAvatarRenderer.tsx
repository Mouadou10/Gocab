"use client";

import React, { useEffect, useState } from "react";
import { AgentAvatarConfig } from "@/lib/agent-avatar";

interface AgentAvatarRendererProps {
  config: AgentAvatarConfig;
  lookX?: number; // -1 to 1
  lookY?: number; // -1 to 1
  size?: number;
  className?: string;
  interactiveTilt?: boolean;
}

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export default function AgentAvatarRenderer({
  config,
  lookX = 0,
  lookY = 0,
  size = 240,
  className = "",
  interactiveTilt = true,
}: AgentAvatarRendererProps) {
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural periodic blink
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
  const skinLight = shadeHex(config.skinTone, Math.round(config.skinGlow * 0.16));
  const hairDark = shadeHex(config.hairColor, -15);
  const outfitDark = shadeHex(config.outfitColor, -16);
  const lipColor = shadeHex(config.skinTone, -28);

  const jawRx = config.faceShape === "round" ? 56 : config.faceShape === "sharp" ? 48 : 52;
  const tiltTransform = interactiveTilt
    ? `perspective(600px) rotateY(${clampedX * 9}deg) rotateX(${-clampedY * 7}deg)`
    : undefined;

  const isHijab = config.hairStyle === "hijab";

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
          <radialGradient id={`skinGrad-${config.gender}`} cx="45%" cy="38%" r="65%">
            <stop offset="0%" stopColor={skinLight} />
            <stop offset="75%" stopColor={config.skinTone} />
            <stop offset="100%" stopColor={skinDark} />
          </radialGradient>
          <linearGradient id="studioSheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {/* === BACK HAIR LAYER === */}
        {!isHijab && config.hairStyle === "bob_streak" && (
          <path
            d="M52,115 C50,60 76,30 120,30 C164,30 190,60 188,115 L193,174 C180,180 168,180 162,175 L162,120 L78,120 L76,176 C68,180 56,178 47,172 Z"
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
        {isHijab && (
          <path
            d="M52,118 C52,52 78,24 120,24 C162,24 188,52 188,118 L196,216 L44,216 Z"
            fill={config.hairColor}
          />
        )}

        {/* === SHOULDERS & OUTFIT === */}
        <g>
          {/* Base torso */}
          <path
            d="M36,232 C38,192 70,176 120,176 C170,176 202,192 204,232 Z"
            fill={config.outfitColor}
          />
          {config.outfitStyle === "patterned" && (
            <g opacity="0.88">
              <path d="M52,192 Q68,210 56,232" stroke="#1E3A5F" strokeWidth="6" fill="none" />
              <path d="M188,192 Q172,210 184,232" stroke="#1E3A5F" strokeWidth="6" fill="none" />
              <path d="M72,182 L82,232" stroke="#FBBF24" strokeWidth="5" />
              <path d="M168,182 L158,232" stroke="#FBBF24" strokeWidth="5" />
              <ellipse cx="120" cy="184" rx="34" ry="12" fill="none" stroke="#E8A4AE" strokeWidth="8" />
            </g>
          )}
          {config.outfitStyle === "blazer" && (
            <g>
              <path d="M88,178 L120,228 L152,178 Z" fill="#F8FAFC" />
              <path d="M84,178 L104,224 L92,232 L70,186 Z" fill={outfitDark} />
              <path d="M156,178 L136,224 L148,232 L170,186 Z" fill={outfitDark} />
              <path d="M116,192 L124,192 L126,228 L114,228 Z" fill="#1E293B" />
            </g>
          )}
          {config.outfitStyle === "gocab_polo" && (
            <g>
              <path d="M92,178 L120,204 L148,178" fill="none" stroke={outfitDark} strokeWidth="5" />
              <rect x="115" y="192" width="10" height="22" rx="3" fill={outfitDark} />
              <circle cx="156" cy="208" r="7" fill="#FFFFFF" opacity="0.9" />
              <text x="156" y="211" textAnchor="middle" fontSize="7" fontWeight="900" fill={config.outfitColor}>
                G
              </text>
            </g>
          )}
          {config.outfitStyle === "hoodie" && (
            <g>
              <path
                d="M78,182 Q120,208 162,182"
                fill="none"
                stroke={outfitDark}
                strokeWidth="9"
                strokeLinecap="round"
              />
              <line x1="106" y1="195" x2="106" y2="220" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="134" y1="195" x2="134" y2="220" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          )}
          {config.outfitStyle === "shirt" && (
            <g>
              <path d="M96,176 L120,196 L144,176" fill="#FFFFFF" opacity="0.9" />
              <line x1="120" y1="194" x2="120" y2="232" stroke={outfitDark} strokeWidth="2" />
            </g>
          )}
        </g>

        {/* === NECK === */}
        <rect x="103" y="150" width="34" height="36" rx="14" fill={skinDark} />
        <path d="M103,156 Q120,168 137,156 L137,166 Q120,176 103,166 Z" fill="#000000" opacity="0.09" />

        {/* Optional Choker */}
        {config.accessory === "choker" && (
          <g>
            <rect x="101" y="164" width="38" height="5" rx="2.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
            <circle cx="120" cy="170" r="3" fill="#FBBF24" />
          </g>
        )}

        {/* === EARS === */}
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
          </g>
        )}

        {/* === HEAD / FACE === */}
        <path
          d={`M${120 - jawRx},104 C${120 - jawRx},64 ${120 - jawRx + 16},48 120,48 C${120 + jawRx - 16},48 ${120 + jawRx},64 ${120 + jawRx},104 C${120 + jawRx},142 ${120 + 26},164 120,166 C${120 - 26},164 ${120 - jawRx},142 ${120 - jawRx},104 Z`}
          fill={`url(#skinGrad-${config.gender})`}
        />

        {/* Subtle Cheek Blush & Optional Freckles */}
        <ellipse cx="90" cy="124" rx="10" ry="5" fill="#F43F5E" opacity="0.12" />
        <ellipse cx="150" cy="124" rx="10" ry="5" fill="#F43F5E" opacity="0.12" />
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

        {/* === EYES (MOUSE-TRACKING) === */}
        {[97, 143].map((cx, idx) => (
          <g key={cx}>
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
                <ellipse cx={cx} cy="108" rx="11.5" ry="7.8" fill="#FFFFFF" />
                <g transform={`translate(${pupilDx}, ${pupilDy})`}>
                  <circle cx={cx} cy="108" r="5.6" fill={config.eyeColor} />
                  <circle cx={cx} cy="108" r="2.8" fill="#0F172A" />
                  <circle cx={cx - 1.8} cy="106" r="1.4" fill="#FFFFFF" />
                  <circle cx={cx + 1.5} cy="109.5" r="0.7" fill="#FFFFFF" opacity="0.8" />
                </g>
                {/* Upper Eyelid Lash Line */}
                <path
                  d={`M${cx - 12},107 Q${cx},98 ${cx + 12},107`}
                  stroke="#1E293B"
                  strokeWidth={config.gender === "female" ? "2.4" : "1.8"}
                  fill="none"
                  strokeLinecap="round"
                />
                {idx === 0 && config.gender === "female" && (
                  <path d="M84,105 L81,102" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
                )}
                {idx === 1 && config.gender === "female" && (
                  <path d="M156,105 L159,102" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </>
            )}
          </g>
        ))}

        {/* === EYEBROWS === */}
        {(() => {
          const browW = config.eyebrowStyle === "bold" ? 4.2 : config.eyebrowStyle === "arched" ? 2.6 : 3.2;
          const lift = config.expression === "confident" ? -1.5 : 0;
          const arch = config.eyebrowStyle === "arched" ? -4 : -2;
          return (
            <g stroke={hairDark} strokeWidth={browW} strokeLinecap="round" fill="none">
              <path d={`M84,${94 + lift} Q97,${90 + arch + lift} 109,${94 + lift}`} />
              <path d={`M131,${94 + lift} Q143,${90 + arch + lift} 156,${94 + lift}`} />
            </g>
          );
        })()}

        {/* === NOSE === */}
        <path
          d="M120,108 L118,125 Q120,128 123,125"
          stroke={skinDark}
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />

        {/* === MOUTH / EXPRESSION === */}
        {config.expression === "smile" && (
          <path
            d="M107,139 Q120,150 133,139 Q120,145 107,139 Z"
            fill="#FFFFFF"
            stroke={lipColor}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {config.expression === "confident" && (
          <g>
            <path d="M108,140 Q120,147 133,138" stroke={lipColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />
            <path d="M111,142 Q120,146 129,141" stroke={shadeHex(lipColor, -12)} strokeWidth="1.2" fill="none" />
          </g>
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
            <path
              d="M66,94 C78,60 100,48 120,48 C140,48 162,60 174,94"
              fill="none"
              stroke={config.hairHighlightColor}
              strokeWidth="3"
              opacity="0.75"
            />
          </g>
        ) : config.hairStyle === "bob_streak" ? (
          <g>
            <path
              d="M62,112 C62,54 88,36 124,36 C158,36 180,58 180,108 C174,78 156,64 134,62 C110,60 88,78 62,112 Z"
              fill={config.hairColor}
            />
            {/* Iconic Sweeping Pink/Custom Highlight Streak */}
            <path
              d="M126,38 C98,42 74,72 64,126 C60,148 64,162 72,172 C76,144 82,112 96,86 C108,64 122,52 132,48 Z"
              fill={config.hairHighlightColor}
            />
            <path
              d="M122,42 C102,52 84,82 76,128"
              stroke={shadeHex(config.hairHighlightColor, 15)}
              strokeWidth="2.5"
              fill="none"
              opacity="0.7"
            />
          </g>
        ) : config.hairStyle === "waves" ? (
          <path
            d="M58,110 C58,52 86,32 120,32 C154,32 182,52 182,110 C170,74 146,58 120,62 C94,58 70,74 58,110 Z"
            fill={config.hairColor}
          />
        ) : config.hairStyle === "ponytail" ? (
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
            <path
              d="M84,48 Q120,34 156,48 Q144,58 120,58 Q96,58 84,48 Z"
              fill={config.hairColor}
            />
            <path d="M98,44 Q120,38 140,46" stroke={config.hairHighlightColor} strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        ) : config.hairStyle === "side_part" ? (
          <g>
            <path
              d="M66,98 C66,52 88,36 122,36 C154,36 174,56 174,98 C164,68 146,58 118,62 C92,66 76,74 66,98 Z"
              fill={config.hairColor}
            />
            <path d="M88,52 L116,42" stroke={config.hairHighlightColor} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        ) : (
          /* Buzz */
          <path
            d="M68,96 C68,56 90,40 120,40 C150,40 172,56 172,96 C166,68 148,58 120,58 C92,58 74,68 68,96 Z"
            fill={config.hairColor}
          />
        )}

        {/* === GLASSES / SUNGLASSES / HEADSET === */}
        {(config.accessory === "glasses" || config.accessory === "sunglasses") && (
          <g>
            <rect
              x="80"
              y="97"
              width="34"
              height="22"
              rx="7"
              fill={config.accessory === "sunglasses" ? "#0F172A" : "rgba(255,255,255,0.18)"}
              fillOpacity={config.accessory === "sunglasses" ? 0.88 : 1}
              stroke="#1E293B"
              strokeWidth="2.6"
            />
            <rect
              x="126"
              y="97"
              width="34"
              height="22"
              rx="7"
              fill={config.accessory === "sunglasses" ? "#0F172A" : "rgba(255,255,255,0.18)"}
              fillOpacity={config.accessory === "sunglasses" ? 0.88 : 1}
              stroke="#1E293B"
              strokeWidth="2.6"
            />
            <line x1="114" y1="106" x2="126" y2="106" stroke="#1E293B" strokeWidth="2.6" />
          </g>
        )}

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
