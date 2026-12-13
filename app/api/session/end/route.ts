import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { sessionId, duration } = await request.json();

    if (!sessionId) {
      return new NextResponse("Missing sessionId", { status: 400 });
    }

    const session = await prisma.focusSession.findUnique({
        where: { id: sessionId },
    });

    if (!session || session.userId !== userId) {
        return new NextResponse("Session not found", { status: 404 });
    }

    const now = new Date();
    // Use provided duration (accurate from frontend) or fallback to wall-clock delta (if missing)
    const durationSeconds = duration !== undefined ? duration : Math.floor((now.getTime() - new Date(session.startTime).getTime()) / 1000);

    // Two devices can finish the same countdown: only the first one earns XP.
    const { count } = await prisma.focusSession.updateMany({
      where: { id: sessionId, status: { not: "COMPLETED" } },
      data: {
        endTime: now,
        status: "COMPLETED",
        duration: durationSeconds
      },
    });
    if (count === 0) {
      return NextResponse.json({ success: true, duration: session.duration }, { status: 200 });
    }
    
    // Also update XP (Simple gamification hook)
    // 1 XP per minute
    const xpEarned = Math.floor(durationSeconds / 60);
    console.log(`[SESSION_END] Duration: ${durationSeconds}, XP Earned: ${xpEarned}`);
    
    if (xpEarned > 0) {
        console.log(`[SESSION_END] Updating User XP`);
        const user = await prisma.user.update({
            where: { id: userId },
            data: {
                xp: { increment: xpEarned }
            }
        });
        
        console.log(`[SESSION_END] Creating XPLog Entry`);
        await prisma.xpLog.create({
            data: {
                userId: userId,
                amount: xpEarned,
                source: "TIMER",
                description: "Focus Session"
            }
        });
    } else {
         console.log(`[SESSION_END] No XP gained (less than 1 min)`);
    }

    return NextResponse.json({ success: true, duration: durationSeconds }, { status: 200 });
  } catch (error: any) {
    console.error("Error ending session:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
