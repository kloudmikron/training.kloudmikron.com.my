export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** development | test | preview | production */
  APP_ENV: string;
  /** Real email is sent only when this is "on" (owner go-ahead, rule 6). */
  EMAIL_SENDING?: string;
  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  TURNSTILE_SECRET_KEY?: string;
}

export const isLocal = (env: Env) => env.APP_ENV === "development" || env.APP_ENV === "test";

export type User = { id: string; email: string; displayName: string | null };
export type AppEnv = { Bindings: Env; Variables: { user: User | null } };
