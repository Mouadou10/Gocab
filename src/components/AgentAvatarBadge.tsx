"use client";

import React from "react";
import AgentAvatarRenderer from "@/components/AgentAvatarRenderer";
import {
  AgentAvatarConfig,
  getDefaultSignatureColorForAgent,
} from "@/lib/agent-avatar";

interface AgentAvatarBadgeProps {
  name: string;
  email?: string | null;
  avatarConfig?: AgentAvatarConfig | null;
  signatureColor?: string | null;
  size?: number;
  className?: string;
}

function initialsOf(name: string): string {
  const parts = (name || "GC").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function AgentAvatarBadge({
  name,
  email,
  avatarConfig,
  signatureColor,
  size = 36,
  className = "",
}: AgentAvatarBadgeProps) {
  const color =
    signatureColor ||
    avatarConfig?.signatureColor ||
    getDefaultSignatureColorForAgent(email, name);

  if (avatarConfig) {
    return (
      <div
        className={`rounded-full shrink-0 overflow-hidden flex items-center justify-center border-2 shadow-2xs ${className}`}
        style={{
          width: size,
          height: size,
          borderColor: color,
          background: `radial-gradient(circle at 50% 35%, #ffffff 0%, ${color}28 100%)`,
        }}
        title={name}
      >
        <AgentAvatarRenderer
          config={avatarConfig}
          size={size + 2}
          interactiveTilt={false}
        />
      </div>
    );
  }

  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center font-bold text-white shadow-2xs ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.max(9, Math.round(size * 0.34)),
      }}
      title={name}
    >
      {initialsOf(name)}
    </div>
  );
}
