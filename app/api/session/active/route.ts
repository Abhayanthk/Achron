import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toActiveSession } from "@/lib/timer/active-session";

/** Unfinished sessions older than this were left behind, not paused. */
const ABANDONED_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** The session running or paused right now, on whichever device started it. */
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const now = new Date();
    const latest = await prisma.focusSession.findFirst({
      where: {
        userId,
        status: { in: ["ACTIVE", "PAUSED"] },
        startTime: { gte: new Date(now.getTime() - ABANDONED_AFTER_MS) },
      },
      orderBy: { startTime: "desc" },
      include: { timer: { select: { name: true, type: true, duration: true } } },
    });

    return NextResponse.json({ session: toActiveSession(latest, now) });
  } catch (error) {
    console.error("Error fetching active session:", error);
    return NextResponse.json({ error: "Could not load the active session" }, { status: 500 });
  }
}
