import { type FormEvent, type RefObject, useEffect, useRef, useState } from "react";
import { type ApiError, deleteAccount, EXPORT_URL, isError, logout, me, requestCode, type User, verifyCode } from "./api.ts";
import { CardSettings } from "./cards/CardSettings.tsx";
import { CardsHome } from "./cards/CardsHome.tsx";
import { Study } from "./cards/Study.tsx";
import { AboutPage, LegalPage } from "./components/LegalPage.tsx";
import { Button, buttonVariants } from "./components/ui/button.tsx";
import { Input } from "./components/ui/input.tsx";
import { Label } from "./components/ui/label.tsx";
import { ThemeSwitch } from "./components/ThemeSwitch.tsx";
import { Turnstile } from "./components/Turnstile.tsx";
import { ExamAttempt } from "./exams/ExamAttempt.tsx";
import { ExamsHome } from "./exams/ExamsHome.tsx";
import { attemptIdFrom } from "./exams/format.ts";
import { t } from "./i18n/index.ts";
import { promptInstall, useInstallState } from "./pwa.ts";
import { linkClick, navigate, navigatedInApp, PATHS, usePath } from "./router.ts";

/** Empty outside production builds: no widget, and the local Worker has no Turnstile secret. */
const SITE_KEY = __TURNSTILE_SITE_KEY__;

const errorText = (e: ApiError) => t(`signIn.errors.${e.error}`, { seconds: e.retryAfter ?? 60 });

const footerLinks = [
  [PATHS.about, "legal.links.about"],
  [PATHS.privacy, "legal.links.privacy"],
  [PATHS.terms, "legal.links.terms"],
] as const;

/** One quiet line: the short notice links to About, which holds the full disclaimer. */
function Footer() {
  return (
    <footer className="mt-auto border-t border-border px-4 py-4 text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="space-y-1">
          <p>{t("legal.short")}</p>
          <nav aria-label={t("legal.links.nav")}>
            <ul className="flex flex-wrap gap-x-5">
              {footerLinks.map(([to, key]) => (
                <li key={to}>
                  <a href={to} onClick={linkClick(to)} className="inline-block py-1 underline underline-offset-4">
                    {t(key)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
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

/** "By signing in you agree to the {terms} and the {privacy}." with both as links. */
function AgreeNote() {
  const links: Record<string, { href: string; label: string }> = {
    terms: { href: PATHS.terms, label: t("legal.links.terms") },
    privacy: { href: PATHS.privacy, label: t("legal.links.privacy") },
  };
  const parts = t("legal.agree", { terms: "\u0000terms\u0000", privacy: "\u0000privacy\u0000" }).split("\u0000");
  return (
    <p className="text-sm text-muted-foreground" data-testid="agree">
      {parts.map((p, i) =>
        links[p] && i % 2 === 1 ? (
          <a key={p} href={links[p].href} onClick={linkClick(links[p].href)} className="underline underline-offset-4">
            {links[p].label}
          </a>
        ) : (
          p
        ),
      )}
    </p>
  );
}

/** Focuses a page's heading when it appears after a user action (not on first page load). */
function usePageHeading(afterAction: boolean) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focus = useRef(afterAction || navigatedInApp());
  useEffect(() => {
    if (focus.current) heading.current?.focus();
  }, []);
  return heading;
}

const ICONS: Record<string, string> = {
  cards: "M4 7h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm4-3h12a2 2 0 0 1 2 2v9",
  exams: "M9 4h6m-6 0a2 2 0 0 0-2 2v0h10v0a2 2 0 0 0-2-2M9 4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M7 6H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-1M8 13l3 3 5-6",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
};

function NavLink({ to, path, icon, children }: { to: string; path: string; icon: string; children: string }) {
  const current = path === to || (to === PATHS.home && path === PATHS.study) || (to === PATHS.exams && path.startsWith(`${PATHS.exams}/`));
  return (
    <a
      href={to}
      onClick={linkClick(to)}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-3 text-xs sm:min-h-0 sm:flex-row sm:py-2 sm:text-base ${current ? "font-semibold text-primary sm:underline sm:underline-offset-4" : "text-muted-foreground sm:text-foreground sm:hover:underline sm:underline-offset-4"}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-[1.75] sm:hidden" strokeLinecap="round" strokeLinejoin="round">
        <path d={ICONS[icon]} />
      </svg>
      {children}
    </a>
  );
}

function SignedIn({ user, path, afterAction, onSignedOut, onDeleted }: { user: User; path: string; afterAction: boolean; onSignedOut: () => void; onDeleted: () => void }) {
  const heading = usePageHeading(afterAction);
  if (path === PATHS.account) return <Account user={user} onSignedOut={onSignedOut} onDeleted={onDeleted} headingRef={heading} />;
  if (path === PATHS.study) return <Study headingRef={heading} />;
  if (path === PATHS.exams) return <ExamsHome headingRef={heading} />;
  const attemptId = attemptIdFrom(path);
  if (attemptId) return <ExamAttempt id={attemptId} headingRef={heading} />;
  return <CardsHome headingRef={heading} />;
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
        <AgreeNote />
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

/** "Install app" on the Account screen (decision 0020). Hidden where the browser can't install. */
function InstallApp() {
  const state = useInstallState();
  if (state === "unavailable") return null;
  return (
    <section aria-labelledby="install-app" className="space-y-2 border-t border-border pt-6" data-testid="install-app">
      <h2 id="install-app" className="text-lg font-semibold">
        {t("install.heading")}
      </h2>
      {state === "installed" ? (
        <p className="text-sm text-muted-foreground">{t("install.installed")}</p>
      ) : state === "ios" ? (
        <p className="text-sm text-muted-foreground">{t("install.ios")}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("install.help")}</p>
          <Button variant="outline" onClick={() => void promptInstall()}>
            {t("install.button")}
          </Button>
        </>
      )}
    </section>
  );
}

function Account({ user, onSignedOut, onDeleted, headingRef: heading }: { user: User; onSignedOut: () => void; onDeleted: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  async function remove() {
    setBusy(true);
    setError(null);
    const r = await deleteAccount();
    setBusy(false);
    if (isError(r)) return setError(t("account.deleteFailed"));
    onDeleted();
  }

  return (
    <section className="space-y-6">
      <div className="space-y-4">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {t("account.title")}
        </h1>
        <p data-testid="signed-in-as">{t("account.signedInAs", { email: user.email })}</p>
        <Button variant="outline" onClick={async () => { await logout(); onSignedOut(); }}>
          {t("account.signOut")}
        </Button>
      </div>
      <section className="flex items-center justify-between gap-4 border-t border-border pt-6">
        <p className="text-lg font-semibold" aria-hidden="true">
          {t("theme.label")}
        </p>
        <ThemeSwitch />
      </section>
      <InstallApp />
      <CardSettings />
      <section aria-labelledby="your-data" className="space-y-4 border-t border-border pt-6">
        <h2 id="your-data" className="text-lg font-semibold">
          {t("account.yourData")}
        </h2>
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("account.exportHelp")}</p>
          <a href={EXPORT_URL} download className={buttonVariants({ variant: "outline" })}>
            {t("account.export")}
          </a>
        </div>
        {confirming ? (
          <div role="group" aria-labelledby="confirm-delete" className="space-y-3 rounded-md border border-destructive p-4">
            <h3 id="confirm-delete" ref={confirmHeading} tabIndex={-1} className="font-semibold outline-none">
              {t("account.deleteConfirmTitle")}
            </h3>
            <p className="text-sm">{t("account.deleteConfirm")}</p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button variant="destructive" onClick={remove} disabled={busy}>
                {busy ? t("account.deleting") : t("account.deleteYes")}
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
                {t("account.deleteNo")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{t("account.deleteHelp")}</p>
            <Button ref={deleteButton} variant="outline" className="border-destructive text-destructive" onClick={() => setConfirming(true)}>
              {t("account.delete")}
            </Button>
          </div>
        )}
      </section>
    </section>
  );
}

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // false until the user signs in or out, so the first load keeps focus
  const [userAction, setUserAction] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const path = usePath();
  // Focus screens (a study session, an exam attempt) hide the main menu; each has its own way out.
  const focus = !!user && (path === PATHS.study || !!attemptIdFrom(path));
  // The study screen is exactly one screen tall, with no page scrolling (decision 0017).
  const fullScreen = !!user && path === PATHS.study;
  useEffect(() => void me().then(setUser), []);
  const changeUser = (u: User | null, message: string | null = null) => {
    setUserAction(true);
    const where = window.location.pathname;
    if (where === PATHS.account || where === PATHS.study || where === PATHS.exams || where.startsWith(`${PATHS.exams}/`)) navigate(PATHS.home);
    setNotice(message);
    setUser(u);
  };

  return (
    <div className={`flex flex-col ${fullScreen ? "h-dvh overflow-hidden" : "min-h-dvh"}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
        {t("app.skipToContent")}
      </a>
      <header className={`shrink-0 border-b border-border px-4 ${fullScreen ? "pb-2 [padding-top:max(0.5rem,env(safe-area-inset-top))] sm:py-3" : "pb-3 [padding-top:max(0.75rem,env(safe-area-inset-top))] sm:py-4"}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-6">
          <div>
            <a href={PATHS.home} onClick={linkClick(PATHS.home)} className="text-lg font-semibold tracking-tight">
              {t("app.name")}
            </a>
            <p className="hidden text-sm text-muted-foreground sm:block">{t("app.tagline")}</p>
          </div>
          {user && !focus && (
            <nav aria-label={t("nav.label")} className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <ul className="mx-auto grid max-w-md grid-cols-3 sm:flex sm:max-w-none sm:gap-4">
                <li>
                  <NavLink to={PATHS.home} path={path} icon="cards">
                    {t("nav.cards")}
                  </NavLink>
                </li>
                <li>
                  <NavLink to={PATHS.exams} path={path} icon="exams">
                    {t("nav.exams")}
                  </NavLink>
                </li>
                <li>
                  <NavLink to={PATHS.account} path={path} icon="account">
                    {t("nav.account")}
                  </NavLink>
                </li>
              </ul>
            </nav>
          )}
        </div>
      </header>
      <main
        id="main"
        className={`mx-auto w-full max-w-2xl px-4 ${fullScreen ? "flex min-h-0 flex-1 flex-col pt-3 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))] sm:py-6 [&>*:last-child]:min-h-0 [&>*:last-child]:flex-1" : focus ? "min-h-[calc(100dvh-3.5rem)] py-6 sm:min-h-0 sm:py-8" : "py-6 sm:py-8"}`}
      >
        {notice && (
          <p role="status" className="mb-6 rounded-md border border-border px-3 py-2 text-sm">
            {notice}
          </p>
        )}
        {path === PATHS.privacy ? (
          <LegalPage doc="privacy" />
        ) : path === PATHS.terms ? (
          <LegalPage doc="terms" />
        ) : path === PATHS.about ? (
          <AboutPage />
        ) : user === undefined ? (
          <p role="status">{t("app.loading")}</p>
        ) : user ? (
          <SignedIn
            key={path}
            user={user}
            path={path}
            afterAction={userAction}
            onSignedOut={() => changeUser(null)}
            onDeleted={() => changeUser(null, t("account.deleted"))}
          />
        ) : (
          <SignIn onSignedIn={changeUser} focusOnMount={userAction} />
        )}
      </main>
      {!fullScreen && <Footer />}
      {user && !focus && <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] sm:hidden" />}
    </div>
  );
}
