/**
 * Rules for sharing one live focus session between devices (website, Mac app).
 * Pure functions: no React, no database.
 */

/** Length of the built-in "Deep Work" preset, which has no Timer row. */
const DEFAULT_PLANNED_SECONDS = 90 * 60;
const DRIFT_TOLERANCE_SECONDS = 5;

export interface ActiveSession {
  id: string;
  timerId: string | null;
  name: string;
  type: string;
  plannedSeconds: number;
  elapsedSeconds: number;
  status: "RUNNING" | "PAUSED";
}

interface SessionRow {
  id: string;
  timerId: string | null;
  startTime: Date;
  duration: number;
  status: string;
  timer: { name: string; type: string; duration: number } | null;
}

/**
 * While a session is ACTIVE, `startTime` is kept at "now minus focused time"
 * (see `startTimeForResume`), so elapsed time needs no extra column.
 */
export function toActiveSession(row: SessionRow | null, now: Date): ActiveSession | null {
  if (!row || (row.status !== "ACTIVE" && row.status !== "PAUSED")) return null;

  const isRunning = row.status === "ACTIVE";
  const plannedSeconds = row.timer?.duration ?? DEFAULT_PLANNED_SECONDS;
  const elapsedSeconds = isRunning
    ? Math.max(0, (now.getTime() - row.startTime.getTime()) / 1000)
    : row.duration;
  if (elapsedSeconds >= plannedSeconds) return null;

  return {
    id: row.id,
    timerId: row.timerId,
    name: row.timer?.name ?? "Deep Work",
    type: row.timer?.type ?? "DEEP WORK",
    plannedSeconds,
    elapsedSeconds,
    status: isRunning ? "RUNNING" : "PAUSED",
  };
}

export function startTimeForResume(focusedSeconds: number, now: Date): Date {
  return new Date(now.getTime() - focusedSeconds * 1000);
}

export interface LocalSession {
  sessionId: string | null;
  status: "IDLE" | "RUNNING" | "PAUSED";
  elapsedSeconds: number;
  plannedSeconds: number;
}

/** What this device should do after hearing which session is live. */
export function reconcile(
  local: LocalSession,
  remote: ActiveSession | null
): "keep" | "adopt" | "clear" {
  const isLive = local.status !== "IDLE";
  // A countdown that just hit zero is finished here, not overwritten.
  if (isLive && local.elapsedSeconds >= local.plannedSeconds) return "keep";
  // Started here and not saved yet, so the server cannot know about it.
  if (isLive && !local.sessionId) return "keep";
  if (!remote) return isLive ? "clear" : "keep";

  const isSame =
    isLive &&
    local.sessionId === remote.id &&
    local.status === remote.status &&
    Math.abs(local.elapsedSeconds - remote.elapsedSeconds) <= DRIFT_TOLERANCE_SECONDS;
  return isSame ? "keep" : "adopt";
}
