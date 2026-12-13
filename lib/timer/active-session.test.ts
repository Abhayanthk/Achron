import { describe, expect, it } from "vitest";

import {
  type ActiveSession,
  type LocalSession,
  reconcile,
  startTimeForResume,
  toActiveSession,
} from "./active-session";

const NOW = new Date("2026-12-13T10:00:00Z");
const secondsAgo = (n: number) => new Date(NOW.getTime() - n * 1000);

const row = (over: object = {}) => ({
  id: "s1",
  timerId: "t1",
  startTime: secondsAgo(60),
  duration: 0,
  status: "ACTIVE",
  timer: { name: "DL", type: "DL", duration: 1500 },
  ...over,
});

describe("toActiveSession", () => {
  it("derives running time from the start time", () => {
    expect(toActiveSession(row(), NOW)).toMatchObject({ elapsedSeconds: 60, status: "RUNNING" });
  });

  it("uses the stored duration while paused", () => {
    const paused = row({ status: "PAUSED", duration: 300, startTime: secondsAgo(9000) });
    expect(toActiveSession(paused, NOW)).toMatchObject({ elapsedSeconds: 300, status: "PAUSED" });
  });

  it("ignores finished, abandoned and missing sessions", () => {
    expect(toActiveSession(row({ status: "COMPLETED" }), NOW)).toBeNull();
    expect(toActiveSession(row({ startTime: secondsAgo(1500) }), NOW)).toBeNull();
    expect(toActiveSession(null, NOW)).toBeNull();
  });

  it("falls back to the built-in Deep Work preset", () => {
    const preset = row({ timerId: null, timer: null });
    expect(toActiveSession(preset, NOW)).toMatchObject({ name: "Deep Work", plannedSeconds: 5400 });
  });

  it("keeps counting from the focused time after a resume", () => {
    const resumed = row({ startTime: startTimeForResume(300, NOW) });
    expect(toActiveSession(resumed, NOW)?.elapsedSeconds).toBe(300);
  });
});

describe("reconcile", () => {
  const remote: ActiveSession = {
    id: "s1", timerId: "t1", name: "DL", type: "DL",
    plannedSeconds: 1500, elapsedSeconds: 60, status: "RUNNING",
  };
  const local: LocalSession = {
    sessionId: "s1", status: "RUNNING", elapsedSeconds: 62, plannedSeconds: 1500,
  };
  const idle: LocalSession = { ...local, sessionId: null, status: "IDLE", elapsedSeconds: 0 };

  it("keeps a matching session", () => expect(reconcile(local, remote)).toBe("keep"));
  it("adopts a session started elsewhere", () => expect(reconcile(idle, remote)).toBe("adopt"));
  it("follows a pause made elsewhere", () =>
    expect(reconcile(local, { ...remote, status: "PAUSED" })).toBe("adopt"));
  it("clears a session ended elsewhere", () => expect(reconcile(local, null)).toBe("clear"));
  it("keeps an unsaved session", () =>
    expect(reconcile({ ...local, sessionId: null }, null)).toBe("keep"));
  it("lets a finished countdown finish here", () =>
    expect(reconcile({ ...local, elapsedSeconds: 1500 }, null)).toBe("keep"));
  it("stays idle when nothing is live", () => expect(reconcile(idle, null)).toBe("keep"));
});
