import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { cardsOverview, type DeckStats, endSession, isError, type Overview, resetCardProgress, restoreSkipped, saveCardSettings, startSession } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { t } from "../i18n/index.ts";
import { navigate, PATHS } from "../router.ts";
import { deckName } from "./format.ts";

const pct = (d: DeckStats) => (d.total ? Math.round((d.mastered / d.total) * 100) : 0);
const stats = (d: DeckStats) => t("cards.decks.stats", { due: d.due, new: d.new, mastered: pct(d) });

export function CardsHome({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null); // deck waiting for "replace session?"
  const [busy, setBusy] = useState(false);
  const confirmHeading = useRef<HTMLHeadingElement>(null);

  const load = async () => {
    const r = await cardsOverview();
    if (isError(r)) return setFailed(true);
    setFailed(false);
    setData(r);
  };
  useEffect(() => void load(), []);
  useEffect(() => {
    if (pending) confirmHeading.current?.focus();
  }, [pending]);

  const active = data?.session && data.session.remaining > 0 ? data.session : null;

  async function begin(deck: string, replace = false) {
    if (active && !replace) return setPending(deck);
    setBusy(true);
    setNotice(null);
    const r = await startSession(deck);
    setBusy(false);
    setPending(null);
    if (isError(r)) return setNotice(t("cards.study.error"));
    if (!r.session) return setNotice(t("cards.decks.nothingDue", { deck: deckName(deck, data) }));
    navigate(PATHS.study);
  }

  async function restore(deck: string) {
    const r = await restoreSkipped(deck);
    if (isError(r)) return setNotice(t("cards.study.error"));
    setNotice(t("cards.decks.restored", { n: r.restored }));
    await load();
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {t("cards.title")}
        </h1>
        <p className="hidden text-muted-foreground sm:block">{t("cards.intro")}</p>
      </div>

      <div aria-live="polite">
        {notice && (
          <p role="status" className="rounded-md border border-border px-3 py-2 text-sm">
            {notice}
          </p>
        )}
      </div>

      {failed && (
        <div role="alert" className="space-y-2">
          <p>{t("cards.loadFailed")}</p>
          <Button variant="outline" onClick={load}>
            {t("app.retry")}
          </Button>
        </div>
      )}
      {!data && !failed && <p role="status">{t("cards.loading")}</p>}

      {data && (
        <>
          {data.exams.map((exam) => (
            <section key={exam.code} aria-labelledby="today" className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6">
              <Today data={data} />
              {active ? (
                <div className="space-y-3">
                  <p>{t("cards.session.summary", { deck: deckName(active.deck, data), remaining: active.remaining })}</p>
                  <Button onClick={() => navigate(PATHS.study)} className="min-h-14 w-full text-base">
                    {t("cards.session.continue")}
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={async () => {
                      await endSession();
                      await load();
                    }}
                  >
                    {t("cards.session.end")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button onClick={() => begin(exam.all.deck)} disabled={busy} className="min-h-14 w-full text-base">
                    {t("cards.start")}
                    <span className="sr-only">: {t("cards.decks.all", { exam: exam.code })}</span>
                  </Button>
                  <p className="text-center text-sm text-muted-foreground">{stats(exam.all)}</p>
                </div>
              )}
              {exam.all.skipped > 0 && (
                <p className="text-center">
                  <Button variant="link" className="text-sm" onClick={() => restore(exam.all.deck)}>
                    {t("cards.decks.restore", { n: exam.all.skipped })}
                  </Button>
                </p>
              )}
            </section>
          ))}

          {pending && active && (
            <div role="group" aria-labelledby="replace-title" className="space-y-3 rounded-3xl border border-destructive p-5">
              <h2 id="replace-title" ref={confirmHeading} tabIndex={-1} className="font-semibold outline-none">
                {t("cards.replace.title")}
              </h2>
              <p className="text-sm">{t("cards.replace.body", { remaining: active.remaining, deck: deckName(active.deck, data), next: deckName(pending, data) })}</p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => begin(pending, true)} disabled={busy}>
                  {t("cards.replace.yes")}
                </Button>
                <Button variant="outline" onClick={() => setPending(null)} disabled={busy}>
                  {t("cards.replace.no")}
                </Button>
              </div>
            </div>
          )}

          {data.exams.map((exam) => (
            <details key={exam.code} className="group rounded-3xl border border-border bg-card">
              <summary className="flex min-h-14 cursor-pointer items-center px-5 font-medium">{t("cards.decks.byTopic")}</summary>
              <div className="space-y-5 px-5 pb-5">
                <ul className="divide-y divide-border">
                  {exam.domains.map((d) => (
                    <DeckRow key={d.deck} stats={d} label={d.name} busy={busy} onStudy={begin} onRestore={restore} />
                  ))}
                </ul>
                <ServicePicker exam={exam} busy={busy} onStudy={begin} />
              </div>
            </details>
          ))}

          <details className="rounded-3xl border border-border bg-card">
            <summary className="flex min-h-14 cursor-pointer items-center px-5 font-medium">{t("cards.settings.heading")}</summary>
            <div className="px-5 pb-5">
              <NewPerDay value={data.settings.newPerDay} onSaved={load} />
              <ResetProgress
                onReset={async () => {
                  setNotice(t("cards.reset.done"));
                  await load();
                }}
                onFailed={() => setNotice(t("cards.study.error"))}
              />
            </div>
          </details>
        </>
      )}
    </div>
  );
}

function Today({ data }: { data: Overview }) {
  const { today } = data;
  const items: [string, string][] = [
    [t("cards.today.due"), String(today.due)],
    [t("cards.today.newLeft"), String(today.newLeft)],
    [t("cards.today.reviewed"), String(today.reviewed)],
  ];
  const streak = today.streak === 1 ? t("cards.today.streakDay") : t("cards.today.streakDays", { n: today.streak });
  const recall = today.retention === null ? t("cards.today.retentionNone") : `${Math.round(today.retention * 100)}%`;
  return (
    <div className="space-y-3">
      <h2 id="today" className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
        {t("cards.today.heading")}
      </h2>
      <dl className="grid grid-cols-3 gap-2 text-center" data-testid="today">
        {items.map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse gap-1 rounded-2xl bg-muted px-2 py-3">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-center text-sm text-muted-foreground">
        {t("cards.today.streak")}: {streak} · {t("cards.today.retention")}: {recall}
      </p>
    </div>
  );
}

function DeckRow({ stats: d, label, busy, onStudy, onRestore }: { stats: DeckStats; label: string; busy: boolean; onStudy: (deck: string) => void; onRestore: (deck: string) => void }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{stats(d)}</p>
        {d.skipped > 0 && (
          <Button variant="link" className="text-sm" onClick={() => onRestore(d.deck)}>
            {t("cards.decks.restore", { n: d.skipped })}
          </Button>
        )}
      </div>
      <Button variant="outline" className="shrink-0" onClick={() => onStudy(d.deck)} disabled={busy} aria-label={t("cards.decks.studyDeck", { deck: label })}>
        {t("cards.decks.study")}
      </Button>
    </li>
  );
}

function ServicePicker({ exam, busy, onStudy }: { exam: Overview["exams"][number]; busy: boolean; onStudy: (deck: string) => void }) {
  const [deck, setDeck] = useState(exam.services[0]?.deck ?? "");
  const id = useId();
  const chosen = exam.services.find((s) => s.deck === deck);
  if (!exam.services.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="pt-2 font-semibold">{t("cards.decks.byService")}</h3>
      <div className="grid min-w-0 gap-2">
        <Label htmlFor={id}>{t("cards.decks.service")}</Label>
        <select
          id={id}
          value={deck}
          onChange={(e) => setDeck(e.target.value)}
          className="min-h-11 w-full min-w-0 truncate rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {exam.services.map((s) => (
            <option key={s.deck} value={s.deck}>
              {s.name} ({s.total})
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{chosen && stats(chosen)}</p>
        <Button variant="outline" className="shrink-0" onClick={() => onStudy(deck)} disabled={busy || !deck} aria-label={t("cards.decks.studyDeck", { deck: chosen?.name ?? "" })}>
          {t("cards.decks.study")}
        </Button>
      </div>
    </div>
  );
}

function NewPerDay({ value, onSaved }: { value: number; onSaved: () => void }) {
  const [n, setN] = useState(String(value));
  const [msg, setMsg] = useState<string | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    const r = await saveCardSettings(Number(n));
    setMsg(isError(r) ? t("cards.study.error") : t("cards.settings.saved"));
    if (!isError(r)) onSaved();
  }
  return (
    <section aria-label={t("cards.settings.heading")} className="space-y-3">
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-per-day">{t("cards.settings.newPerDay")}</Label>
          <Input id="new-per-day" type="number" inputMode="numeric" min={0} max={200} required value={n} onChange={(e) => setN(e.target.value)} aria-describedby="new-per-day-help" className="w-28" />
        </div>
        <Button type="submit" variant="outline">
          {t("cards.settings.save")}
        </Button>
      </form>
      <p id="new-per-day-help" className="text-sm text-muted-foreground">
        {t("cards.settings.newPerDayHelp")}
      </p>
      <p role="status" className="text-sm">
        {msg}
      </p>
    </section>
  );
}

function ResetProgress({ onReset, onFailed }: { onReset: () => Promise<void>; onFailed: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) cancel.current?.focus();
  }, [asking]);

  const close = () => {
    setAsking(false);
    requestAnimationFrame(() => opener.current?.focus());
  };

  async function reset() {
    setBusy(true);
    const r = await resetCardProgress();
    setBusy(false);
    setAsking(false);
    if (isError(r)) return onFailed();
    await onReset();
    requestAnimationFrame(() => opener.current?.focus());
  }

  return (
    <section aria-labelledby="reset-help" className="mt-6 space-y-3 border-t border-border pt-5">
      <p id="reset-help" className="text-sm text-muted-foreground">
        {t("cards.reset.help")}
      </p>
      {!asking ? (
        <Button ref={opener} variant="outline" className="min-h-11" onClick={() => setAsking(true)}>
          {t("cards.reset.button")}
        </Button>
      ) : (
        <div
          role="group"
          aria-labelledby="reset-title"
          aria-describedby="reset-body"
          className="space-y-3 rounded-2xl border border-destructive p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) {
              e.stopPropagation();
              close();
            }
          }}
        >
          <h3 id="reset-title" className="font-semibold">
            {t("cards.reset.title")}
          </h3>
          <p id="reset-body" className="text-sm">
            {t("cards.reset.body")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button ref={cancel} variant="outline" className="min-h-11" onClick={close} disabled={busy}>
              {t("cards.reset.no")}
            </Button>
            <Button variant="destructive" className="min-h-11" onClick={reset} disabled={busy}>
              {t("cards.reset.yes")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
