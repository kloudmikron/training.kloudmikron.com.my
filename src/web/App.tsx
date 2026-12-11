import { useEffect, useRef, useState, type FormEvent } from "react";
import { type ApiError, isError, logout, me, requestCode, type User, verifyCode } from "./api.ts";
import { Button } from "./components/ui/button.tsx";
import { Input } from "./components/ui/input.tsx";
import { Label } from "./components/ui/label.tsx";
import { Turnstile } from "./components/Turnstile.tsx";
import { t } from "./i18n/index.ts";

/** Empty outside production builds: no widget, and the local Worker has no Turnstile secret. */
const SITE_KEY = __TURNSTILE_SITE_KEY__;

const errorText = (e: ApiError) => t(`signIn.errors.${e.error}`, { seconds: e.retryAfter ?? 60 });

function Footer() {
  return (
    <footer className="mt-auto border-t border-border px-4 py-6 text-sm text-muted-foreground">
      <div className="mx-auto max-w-2xl space-y-2">
        <p data-testid="disclaimer">{t("legal.disclaimer")}</p>
        <p>{t("legal.noGuarantee")}</p>
      </div>
    </footer>
  );
}

/**
 * Moves focus to the heading when the view changes after a user action.
 * On first page load focus is left alone so the skip link stays first.
 */
const NOT_SEEN = Symbol("not-seen");

function useHeadingFocus(focusOnMount: boolean, key?: unknown) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Compares keys instead of counting mounts: StrictMode runs effects twice.
  const last = useRef<unknown>(focusOnMount ? NOT_SEEN : key);
  useEffect(() => {
    if (last.current !== key) heading.current?.focus();
    last.current = key;
  }, [key]);
  return heading;
}

function SignIn({ onSignedIn, focusOnMount }: { onSignedIn: (u: User) => void; focusOnMount: boolean }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useHeadingFocus(focusOnMount, step);
  // A Turnstile token works once, so each code request remounts the widget for a fresh one.
  const [token, setToken] = useState<string | null>(null);
  const [widget, setWidget] = useState(0);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (SITE_KEY && !token) return setError(t("signIn.errors.challenge_pending"));
    setBusy(true);
    setError(null);
    const r = await requestCode(email, token ?? undefined);
    setBusy(false);
    if (SITE_KEY) {
      setToken(null);
      setWidget((n) => n + 1);
    }
    if (isError(r)) return setError(errorText(r));
    setCode("");
    setStep("code");
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await verifyCode(email, code);
    setBusy(false);
    if (isError(r)) return setError(errorText(r));
    onSignedIn(r.user);
  }

  const challenge = SITE_KEY && <Turnstile key={widget} siteKey={SITE_KEY} onToken={setToken} />;

  const errorBox = error && (
    <p id="form-error" role="alert" className="rounded-md border border-destructive px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  );

  if (step === "email")
    return (
      <form onSubmit={send} className="space-y-4" noValidate={false}>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {t("signIn.title")}
        </h1>
        <p className="text-muted-foreground">{t("signIn.intro")}</p>
        <div className="grid gap-2">
          <Label htmlFor="email">{t("signIn.emailLabel")}</Label>
          <Input id="email" type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "form-error" : undefined} />
        </div>
        {challenge}
        {errorBox}
        <Button type="submit" disabled={busy}>
          {busy ? t("signIn.sending") : t("signIn.sendCode")}
        </Button>
      </form>
    );

  return (
    <form onSubmit={verify} className="space-y-4">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {t("signIn.codeSentTitle")}
      </h1>
      <p className="text-muted-foreground">{t("signIn.codeSent", { email })}</p>
      <div className="grid gap-2">
        <Label htmlFor="code">{t("signIn.codeLabel")}</Label>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          aria-invalid={!!error}
          aria-describedby={error ? "form-error" : undefined}
          className="max-w-48 tracking-widest"
        />
      </div>
      {errorBox}
      {challenge}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy || code.length !== 6}>
          {busy ? t("signIn.verifying") : t("signIn.verify")}
        </Button>
        <Button type="button" variant="link" onClick={() => send()} disabled={busy}>
          {t("signIn.resend")}
        </Button>
        <Button type="button" variant="link" onClick={() => setStep("email")}>
          {t("signIn.useDifferentEmail")}
        </Button>
      </div>
    </form>
  );
}

function Account({ user, onSignedOut, focusOnMount }: { user: User; onSignedOut: () => void; focusOnMount: boolean }) {
  const heading = useHeadingFocus(focusOnMount);
  return (
    <section className="space-y-4">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {t("account.title")}
      </h1>
      <p data-testid="signed-in-as">{t("account.signedInAs", { email: user.email })}</p>
      <p className="text-muted-foreground">{t("account.comingSoon")}</p>
      <Button variant="outline" onClick={async () => { await logout(); onSignedOut(); }}>
        {t("account.signOut")}
      </Button>
    </section>
  );
}

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // false until the user signs in or out, so the first load keeps focus
  const [userAction, setUserAction] = useState(false);
  useEffect(() => void me().then(setUser), []);
  const changeUser = (u: User | null) => {
    setUserAction(true);
    setUser(u);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
        {t("app.skipToContent")}
      </a>
      <header className="border-b border-border px-4 py-4">
        <div className="mx-auto max-w-2xl">
          <p className="font-semibold">{t("app.name")}</p>
          <p className="text-sm text-muted-foreground">{t("app.tagline")}</p>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl px-4 py-8">
        {user === undefined ? (
          <p role="status">{t("app.loading")}</p>
        ) : user ? (
          <Account user={user} onSignedOut={() => changeUser(null)} focusOnMount={userAction} />
        ) : (
          <SignIn onSignedIn={changeUser} focusOnMount={userAction} />
        )}
      </main>
      <Footer />
    </div>
  );
}
