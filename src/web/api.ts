import type { BundleCard } from "../shared/cards.ts";

export type { BundleCard };
export type User = { id: string; email: string; displayName: string | null };
export type ApiError = { error: string; retryAfter?: number; attemptsLeft?: number };

async function post<T>(path: string, body: unknown): Promise<T | ApiError> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
    return (await res.json()) as T | ApiError;
  } catch {
    return { error: "network" };
  }
}

export const isError = (r: unknown): r is ApiError => typeof r === "object" && r !== null && "error" in r;

export async function me(): Promise<User | null> {
  try {
    const res = await fetch("/api/me", { credentials: "same-origin" });
    return res.ok ? ((await res.json()) as { user: User }).user : null;
  } catch {
    return null;
  }
}
export const requestCode = (email: string, turnstileToken?: string) =>
  post<{ ok: true }>("/api/auth/request-code", turnstileToken ? { email, turnstileToken } : { email });
export const verifyCode = (email: string, code: string) => post<{ user: User }>("/api/auth/verify", { email, code });
export const logout = () => post<{ ok: true }>("/api/auth/logout", {});
export const EXPORT_URL = "/api/me/export";
export async function deleteAccount(): Promise<{ ok: true } | ApiError> {
  try {
    const res = await fetch("/api/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}", credentials: "same-origin" });
    return (await res.json()) as { ok: true } | ApiError;
  } catch {
    return { error: "network" };
  }
}

// Flash cards (/api/cards)

export type DeckStats = { deck: string; total: number; new: number; due: number; mastered: number; skipped: number };
export type Overview = {
  settings: { newPerDay: number; timeZone: string };
  today: { due: number; newLeft: number; reviewed: number; streak: number; retention: number | null; retentionSample: number };
  exams: { code: string; name: string; all: DeckStats; domains: (DeckStats & { id: string; name: string })[]; services: (DeckStats & { name: string })[] }[];
  session: { id: string; deck: string; total: number; done: number; remaining: number; updatedAt: number } | null;
};
export type Previews = Record<"1" | "2" | "3" | "4", number>;
export type StudySession = {
  id: string;
  deck: string;
  total: number;
  done: number;
  remaining: number;
  updatedAt: number;
  current: { card: BundleCard; isNew: boolean; previews: Previews } | null;
};
type SessionReply = { session: StudySession | null; nothingDue?: boolean; error?: string };

async function call<T>(method: string, path: string, body?: unknown): Promise<T | ApiError> {
  try {
    const res = await fetch(path, {
      method,
      credentials: "same-origin",
      ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json()) as T | ApiError;
    // 409 carries the latest session alongside the error, so callers can resync.
    return res.ok || res.status === 409 ? data : isError(data) ? data : { error: "server_error" };
  } catch {
    return { error: "network" };
  }
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const cardsOverview = () => call<Overview>("GET", `/api/cards/overview?tz=${encodeURIComponent(timeZone())}`);
export const currentSession = () => call<SessionReply>("GET", "/api/cards/session");
export const startSession = (deck: string) => call<SessionReply>("POST", "/api/cards/session", { deck, timeZone: timeZone() });
export const endSession = () => call<SessionReply>("DELETE", "/api/cards/session", {});
export const rateCard = (sessionId: string, cardId: string, rating: number, elapsedMs?: number) =>
  call<SessionReply>("POST", "/api/cards/review", { sessionId, cardId, rating, ...(elapsedMs !== undefined ? { elapsedMs: Math.min(elapsedMs, 3_600_000) } : {}) });
export const skipCard = (sessionId: string, cardId: string) => call<SessionReply>("POST", "/api/cards/skip", { sessionId, cardId });
export const restoreSkipped = (deck: string) => call<{ restored: number }>("POST", "/api/cards/restore", { deck });
export const saveCardSettings = (newPerDay: number) => call<{ settings: Overview["settings"] }>("PUT", "/api/cards/settings", { newPerDay });
