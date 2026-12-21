"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import AgentAvatarRenderer from "@/components/AgentAvatarRenderer";
import AgentAvatarStudioModal, { TakenAgentColor } from "@/components/AgentAvatarStudioModal";
import {
  AgentAvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  getDefaultAvatarForUser,
  pickDarijaMotivation,
} from "@/lib/agent-avatar";

const PUBLIC_OR_EXCLUDED_PREFIXES = [
  "/login",
  "/partenaire",
  "/zakaria",
  "/confirm-fleet-accident",
];

export default function AgentAvatarCompanion() {
  const { data: session, status } = useSession();
  const pathname = usePathname() || "";

  const isExcludedRoute = PUBLIC_OR_EXCLUDED_PREFIXES.some((p) =>
    pathname.startsWith(p)
  );

  const [avatarConfig, setAvatarConfig] = useState<AgentAvatarConfig | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [isForcedSetup, setIsForcedSetup] = useState(false);
  const [agentName, setAgentName] = useState("Agent");
  const [agentRole, setAgentRole] = useState("CRM");
  const [defaultSignatureColor, setDefaultSignatureColor] = useState<string | undefined>(undefined);
  const [takenColors, setTakenColors] = useState<TakenAgentColor[]>([]);

  // Mouse tracking state
  const [look, setLook] = useState({ x: 0, y: 0 });
  const avatarBoxRef = useRef<HTMLDivElement | null>(null);

  // Darija motivational bubble state
  const [motivationText, setMotivationText] = useState<string | null>(null);
  const [showBubble, setShowBubble] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerMotivation = useCallback(
    (cfg?: AgentAvatarConfig | null, name?: string) => {
      const activeCfg = cfg ?? avatarConfig;
      const msg = pickDarijaMotivation(activeCfg?.trait, name ?? agentName);
      setMotivationText(msg);
      setShowBubble(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => {
        setShowBubble(false);
      }, 8500);
    },
    [avatarConfig, agentName]
  );

  // Load agent avatar on authenticated CRM entry
  useEffect(() => {
    if (status !== "authenticated" || !session?.user || isExcludedRoute) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/avatar", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        setAgentName(data.userName || session.user.name || "Agent");
        setAgentRole(data.userRole || session.user.role || "CRM");
        if (data.defaultSignatureColor) setDefaultSignatureColor(data.defaultSignatureColor);
        if (Array.isArray(data.takenColors)) setTakenColors(data.takenColors);

        if (data.hasAvatar && data.avatarConfig) {
          setAvatarConfig(data.avatarConfig);
          setIsForcedSetup(false);
          setIsStudioOpen(false);
        } else {
          // Force agent to customize their avatar on first CRM entry
          setAvatarConfig(null);
          setIsForcedSetup(true);
          setIsStudioOpen(true);
        }
        setHasLoaded(true);
      } catch {
        setHasLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [status, session?.user, isExcludedRoute]);

  // Global mouse tracking for top-right avatar
  useEffect(() => {
    if (!avatarConfig || isStudioOpen || isExcludedRoute) return;

    const onMouseMove = (e: MouseEvent) => {
      if (!avatarBoxRef.current) return;
      const rect = avatarBoxRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 520));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 380));
      setLook({ x: dx, y: dy });
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [avatarConfig, isStudioOpen, isExcludedRoute]);

  // Periodic Moroccan Darija Arabic motivational messages
  useEffect(() => {
    if (!avatarConfig || isStudioOpen || isExcludedRoute) return;

    const initialTimer = setTimeout(() => {
      triggerMotivation(avatarConfig, agentName);
    }, 3500);

    const interval = setInterval(() => {
      triggerMotivation(avatarConfig, agentName);
    }, 55000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [avatarConfig, isStudioOpen, isExcludedRoute, agentName, triggerMotivation]);

  if (status !== "authenticated" || isExcludedRoute || !hasLoaded) {
    return null;
  }

  return (
    <>
      {/* === TOP-RIGHT FLOATING AVATAR COMPANION === */}
      {avatarConfig && !isStudioOpen && (
        <div className="fixed top-14 right-3 sm:top-1.5 sm:right-48 z-40 flex items-start gap-2.5 pointer-events-none">
          {/* Moroccan Darija Arabic Motivation Speech Bubble */}
          {showBubble && motivationText && (
            <div
              dir="rtl"
              className="pointer-events-auto relative max-w-[260px] rounded-2xl rounded-tr-sm bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] px-3.5 py-2.5 text-right animate-fade-in"
            >
              <div className="flex items-center justify-between gap-2 mb-1" dir="ltr">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-600">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{agentName.split(" ")[0]} AI</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowBubble(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close motivation"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <p className="text-xs font-bold text-slate-800 leading-relaxed">
                {motivationText}
              </p>
            </div>
          )}

          {/* Mouse-Following Avatar Badge */}
          <div ref={avatarBoxRef} className="pointer-events-auto relative group">
            <button
              type="button"
              onClick={() => {
                setIsForcedSetup(false);
                setIsStudioOpen(true);
              }}
              className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-white/95 to-slate-100/95 backdrop-blur-md border-2 border-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.28)] hover:shadow-[0_14px_34px_-6px_rgba(14,165,233,0.35)] hover:border-sky-300 transition-all overflow-hidden flex items-center justify-center cursor-pointer"
              title="Cliquer pour modifier votre avatar"
            >
              <AgentAvatarRenderer
                config={avatarConfig}
                lookX={look.x}
                lookY={look.y}
                size={66}
                interactiveTilt={true}
              />
            </button>

            {/* Quick Motivation Trigger Pill on Hover */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerMotivation(avatarConfig, agentName);
              }}
              className="absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md border border-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              title="Message de motivation (Darija)"
            >
              <Sparkles className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* === AVATAR STUDIO MODAL (FORCED ON FIRST ENTRY, EDITABLE ANYTIME) === */}
      <AgentAvatarStudioModal
        isOpen={isStudioOpen}
        forced={isForcedSetup}
        initialConfig={
          avatarConfig || getDefaultAvatarForUser(session?.user?.email, agentName)
        }
        defaultSignatureColor={defaultSignatureColor}
        takenColors={takenColors}
        agentName={agentName}
        agentEmail={session?.user?.email || ""}
        agentRole={agentRole}
        onClose={isForcedSetup ? undefined : () => setIsStudioOpen(false)}
        onSaved={(savedConfig) => {
          setAvatarConfig(savedConfig);
          setIsForcedSetup(false);
          setIsStudioOpen(false);
          setTimeout(() => triggerMotivation(savedConfig, agentName), 600);
        }}
      />
    </>
  );
}
