import { type Env, isLocal } from "./env.ts";

export class EmailUnavailable extends Error {}

const mask = (email: string) => email.replace(/^(.).*(@.*)$/, "$1***$2");

/**
 * Sends a sign-in code. Locally the code goes to the dev outbox and console (plan D7).
 * Real email is sent only when EMAIL_SENDING is "on" and a Resend key is set; that switch is
 * flipped only with the owner's go-ahead (rule 6). Logs never contain the full address.
 */
export async function sendCode(env: Env, email: string, code: string): Promise<void> {
  if (isLocal(env)) {
    await env.DB.prepare("INSERT INTO dev_outbox (email, code, created_at) VALUES (?1, ?2, ?3)").bind(email, code, Date.now()).run();
    console.log(`[dev-mail] sign-in code for ${mask(email)}: ${code}`);
    return;
  }
  if (env.EMAIL_SENDING !== "on" || !env.RESEND_API_KEY || !env.EMAIL_FROM) {
    if (env.APP_ENV === "preview") {
      console.log(`[preview-mail] sign-in code for ${mask(email)}: ${code}`);
      return;
    }
    throw new EmailUnavailable("email sending is not enabled");
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: `Your sign-in code: ${code}`,
      text: `Your sign-in code is ${code}. It expires in 10 minutes. If you didn't ask for it, you can ignore this email.`,
    }),
  });
  if (!res.ok) {
    // Resend error names are fixed codes (e.g. validation_error); the message can hold addresses, so it is not logged.
    const name = ((await res.json().catch(() => null)) as { name?: unknown } | null)?.name;
    const reason = typeof name === "string" ? name.replace(/[^a-z_]/gi, "").slice(0, 40) : "unknown";
    console.error(`[mail] provider rejected sign-in email: status ${res.status}, ${reason}`);
    throw new EmailUnavailable(`email provider returned ${res.status}`);
  }
}
