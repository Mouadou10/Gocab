import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { touchSyncState } from "@/lib/sync";
import { AgentAvatarConfig, DEFAULT_AVATAR_CONFIG } from "@/lib/agent-avatar";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id && !session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const email = session.user.email?.toLowerCase();
    const user = await prisma.user.findFirst({
      where: session.user.id
        ? { OR: [{ id: session.user.id }, ...(email ? [{ email }] : [])] }
        : { email },
      select: {
        id: true,
        name: true,
        fullName: true,
        role: true,
        avatarConfig: true,
      },
    });

    if (!user) {
      return NextResponse.json({
        hasAvatar: false,
        avatarConfig: null,
        userName: session.user.name || "Agent",
        userRole: session.user.role || "AGENT",
      });
    }

    let parsed: AgentAvatarConfig | null = null;
    if (user.avatarConfig) {
      try {
        parsed = { ...DEFAULT_AVATAR_CONFIG, ...JSON.parse(user.avatarConfig) };
      } catch {
        parsed = null;
      }
    }

    return NextResponse.json({
      hasAvatar: Boolean(parsed),
      avatarConfig: parsed,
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

    const sanitized: AgentAvatarConfig = {
      ...DEFAULT_AVATAR_CONFIG,
      ...rawConfig,
      updatedAt: new Date().toISOString(),
    };

    const email = session.user.email?.toLowerCase() || "";
    const existing = await prisma.user.findFirst({
      where: session.user.id
        ? { OR: [{ id: session.user.id }, ...(email ? [{ email }] : [])] }
        : { email },
      select: { id: true },
    });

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
