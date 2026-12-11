import type { AttemptSummary } from "../api.ts";
import { t } from "../i18n/index.ts";

export const attemptPath = (id: string) => `/exams/${encodeURIComponent(id)}`;
export const attemptIdFrom = (path: string) => (path.startsWith("/exams/") ? decodeURIComponent(path.slice("/exams/".length)) : null);

/** "1:59:07" or "9:05": the countdown. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "1 h 12 min", "4 min 05 s", "42 s": a time taken. */
export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s >= 3600) return t("exams.time.h", { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
  if (s >= 60) return t("exams.time.m", { m: Math.floor(s / 60), s: String(s % 60).padStart(2, "0") });
  return t("exams.time.s", { s });
}

/** "SAA-C03 mock exam" or "SAA-C03 drill: Design Secure Architectures". */
export const attemptName = (a: Pick<AttemptSummary, "exam" | "mode" | "domainName" | "domain">) =>
  `${a.exam} ${a.mode === "full" ? t("exams.mode.full") : t("exams.mode.drill", { domain: a.domainName ?? a.domain ?? "" })}`;

export const letter = (i: number) => String.fromCharCode(65 + i);
export const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
