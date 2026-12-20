import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import {
  AgentAvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  getDefaultSignatureColorForAgent,
  validateUniqueAgentColor,
} from "@/lib/agent-avatar";

export const dynamic = "force-dynamic";

function resolveUserSignatureColor(
  email: string,
  name: string,
  rawAvatarConfig: string | null
): string {
  if (rawAvatarConfig) {
    try {
      const parsed = JSON.parse(rawAvatarConfig);
      if (parsed?.signatureColor) return String(parsed.signatureColor);
    } catch {}
  }
  return getDefaultSignatureColorForAgent(email, name);
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id && !session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const email = (session.user.email || "").toLowerCase();
    const allUsers = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        fullName: true,
        email: true,
        role: true,
        avatarConfig: true,
      },
    });

    const user = allUsers.find(
      (u) => (session.user.id && u.id === session.user.id) || (email && u.email.toLowerCase() === email)
    );

    const takenColors = allUsers
      .filter((u) => !user || u.id !== user.id)
      .map((u) => ({
        id: u.id,
        name: u.fullName || u.name || u.email,
        email: u.email.toLowerCase(),
        color: resolveUserSignatureColor(u.email, u.fullName || u.name, u.avatarConfig),
      }));

    const defaultColor = getDefaultSignatureColorForAgent(
      email || user?.email,
      user?.fullName || user?.name || session.user.name
    );

    if (!user) {
      return NextResponse.json({
        hasAvatar: false,
        avatarConfig: null,
        defaultSignatureColor: defaultColor,
        takenColors,
        userName: session.user.name || "Agent",
        userRole: session.user.role || "AGENT",
      });
    }

    let parsed: AgentAvatarConfig | null = null;
    if (user.avatarConfig) {
      try {
        const raw = JSON.parse(user.avatarConfig);
        parsed = {
          ...DEFAULT_AVATAR_CONFIG,
          ...raw,
          signatureColor: raw?.signatureColor || defaultColor,
        };
      } catch {
        parsed = null;
      }
    }

    return NextResponse.json({
      hasAvatar: Boolean(parsed),
      avatarConfig: parsed,
      defaultSignatureColor: defaultColor,
      takenColors,
      userName: user.fullName || user.name || session.user.name || "Agent",
      userRole: user.role || session.user.role || "AGENT",
    });
  } catch (err) {
    console.error("[GET /api/auth/avatar] Error:", err);
    return NextResponse.json({ error: "Failed to load avatar" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id && !session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const rawConfig = body?.avatarConfig as Partial<AgentAvatarConfig> | undefined;
    if (!rawConfig || typeof rawConfig !== "object") {
      return NextResponse.json({ error: "Invalid avatarConfig payload" }, { status: 400 });
    }

    const email = (session.user.email || "").toLowerCase();
    const allUsers = await prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, email: true, name: true, fullName: true, avatarConfig: true },
    });

    const existing = allUsers.find(
      (u) => (session.user.id && u.id === session.user.id) || (email && u.email.toLowerCase() === email)
    );

    const candidateColor =
      rawConfig.signatureColor ||
      getDefaultSignatureColorForAgent(email, session.user.name);

    const otherAgentColors = allUsers
      .filter((u) => !existing || u.id !== existing.id)
      .map((u) => ({
        name: u.fullName || u.name || u.email,
        color: resolveUserSignatureColor(u.email, u.fullName || u.name, u.avatarConfig),
      }));

    const colorCheck = validateUniqueAgentColor(candidateColor, otherAgentColors);
    if (!colorCheck.ok) {
      return NextResponse.json(
        {
          error: `Couleur trop proche ou déjà utilisée par ${colorCheck.conflictName}. Choisissez une couleur plus distincte.`,
          conflictName: colorCheck.conflictName,
          conflictColor: colorCheck.conflictColor,
        },
        { status: 409 }
      );
    }

    const sanitized: AgentAvatarConfig = {
      ...DEFAULT_AVATAR_CONFIG,
      ...rawConfig,
      signatureColor: candidateColor,
      updatedAt: new Date().toISOString(),
    };

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { avatarConfig: JSON.stringify(sanitized) },
      });
    } else if (email) {
      await prisma.user.create({
        data: {
          id: session.user.id || undefined,
          email,
          name: session.user.name || email.split("@")[0],
          fullName: session.user.name || email.split("@")[0],
          role: session.user.role || "LEAD_ACQUISITION_JR",
          avatarConfig: JSON.stringify(sanitized),
        },
      });
    }

    await touchSyncState("settings");

    return NextResponse.json({
      ok: true,
      hasAvatar: true,
      avatarConfig: sanitized,
    });
  } catch (err) {
    console.error("[POST /api/auth/avatar] Error:", err);
    return NextResponse.json({ error: "Failed to save avatar" }, { status: 500 });
  }
}
