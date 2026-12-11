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
