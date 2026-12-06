import type { BadgeTone } from "../ui/Badge";

export type LogKind = "window" | "compound" | "reject" | "error" | "idle" | "note";

const KINDS: Record<LogKind, { label: string; tone: BadgeTone }> = {
  window: { label: "Window", tone: "solid" },
  compound: { label: "Compound", tone: "accent" },
  reject: { label: "Rejected", tone: "alert" },
  error: { label: "Error", tone: "expired" },
  idle: { label: "Idle", tone: "neutral" },
  note: { label: "Note", tone: "neutral" },
};

const HASH = /\((0x[0-9a-fA-F]{64})\)/;
const WINDOW = /reserve (\d+), sellable (\d+), start (\d+)/;

/** The agent log is free text for humans; this reads the planner's current phrasing and falls back to a note. */
export function classifyLog(message: string) {
  const text = message.toLowerCase();
  const kind: LogKind = text.startsWith("window opened")
    ? "window"
    : text.startsWith("compounded")
      ? "compound"
      : text.includes("rejected") || text.startsWith("scripted")
        ? "reject"
        : text.includes("failed")
          ? "error"
          : text.startsWith("no capacity")
            ? "idle"
            : "note";
  const window = WINDOW.exec(message);
  return {
    kind,
    ...KINDS[kind],
    hash: HASH.exec(message)?.[1] ?? null,
    text: message.replace(HASH, "").trim(),
    window: window ? { reserve: Number(window[1]), sellable: Number(window[2]), start: Number(window[3]) } : null,
  };
}
