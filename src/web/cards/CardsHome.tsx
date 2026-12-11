import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { cardsOverview, type DeckStats, endSession, isError, type Overview, restoreSkipped, saveCardSettings, startSession } from "../api.ts";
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
        <p className="text-muted-foreground">{t("cards.intro")}</p>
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
          <Today data={data} />

          {active && (
            <section aria-labelledby="active-session" className="space-y-3 rounded-md border border-border p-4">
              <h2 id="active-session" className="text-lg font-semibold">
                {t("cards.session.heading")}
              </h2>
              <p>{t("cards.session.summary", { deck: deckName(active.deck, data), remaining: active.remaining })}</p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => navigate(PATHS.study)}>{t("cards.session.continue")}</Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    await endSession();
                    await load();
                  }}
                >
                  {t("cards.session.end")}
                </Button>
              </div>
            </section>
          )}

          {pending && active && (
            <div role="group" aria-labelledby="replace-title" className="space-y-3 rounded-md border border-destructive p-4">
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
            <section key={exam.code} aria-labelledby={`decks-${exam.code}`} className="space-y-4">
              <h2 id={`decks-${exam.code}`} className="text-lg font-semibold">
                {t("cards.decks.heading")}: {exam.code} {exam.name}
              </h2>
              <ul className="divide-y divide-border rounded-md border border-border">
                {[{ ...exam.all, label: t("cards.decks.all", { exam: exam.code }) }, ...exam.domains.map((d) => ({ ...d, label: d.name }))].map((d) => (
                  <DeckRow key={d.deck} stats={d} label={d.label} busy={busy} onStudy={begin} onRestore={restore} />
                ))}
              </ul>
              <ServicePicker exam={exam} busy={busy} onStudy={begin} />
            </section>
          ))}

          <NewPerDay value={data.settings.newPerDay} onSaved={load} />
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
    [t("cards.today.streak"), today.streak === 1 ? t("cards.today.streakDay") : t("cards.today.streakDays", { n: today.streak })],
    [t("cards.today.retention"), today.retention === null ? t("cards.today.retentionNone") : `${Math.round(today.retention * 100)}%`],
  ];
  return (
    <section aria-labelledby="today" className="space-y-3">
      <h2 id="today" className="text-lg font-semibold">
        {t("cards.today.heading")}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="today">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-md border border-border p-3">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DeckRow({ stats: d, label, busy, onStudy, onRestore }: { stats: DeckStats; label: string; busy: boolean; onStudy: (deck: string) => void; onRestore: (deck: string) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-3">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{stats(d)}</p>
        {d.skipped > 0 && (
          <Button variant="link" className="text-sm" onClick={() => onRestore(d.deck)}>
            {t("cards.decks.restore", { n: d.skipped })}
          </Button>
        )}
      </div>
      <Button variant="outline" onClick={() => onStudy(d.deck)} disabled={busy} aria-label={t("cards.decks.studyDeck", { deck: label })}>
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
      <h3 className="font-semibold">{t("cards.decks.byService")}</h3>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor={id}>{t("cards.decks.service")}</Label>
          <select
            id={id}
            value={deck}
            onChange={(e) => setDeck(e.target.value)}
            className="min-h-11 rounded-md border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {exam.services.map((s) => (
              <option key={s.deck} value={s.deck}>
                {s.name} ({s.total})
              </option>
            ))}
          </select>
        </div>
        <Button variant="outline" onClick={() => onStudy(deck)} disabled={busy || !deck} aria-label={t("cards.decks.studyDeck", { deck: chosen?.name ?? "" })}>
          {t("cards.decks.study")}
        </Button>
      </div>
      {chosen && <p className="text-sm text-muted-foreground">{stats(chosen)}</p>}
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
    <section aria-labelledby="card-settings" className="space-y-3 border-t border-border pt-6">
      <h2 id="card-settings" className="text-lg font-semibold">
        {t("cards.settings.heading")}
      </h2>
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
