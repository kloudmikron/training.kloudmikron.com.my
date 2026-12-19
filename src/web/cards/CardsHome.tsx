import { type RefObject, useEffect, useState } from "react";
import { cardsOverview, type DeckStats, endSession, isError, type Overview, restoreSkipped, startSession } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { t } from "../i18n/index.ts";
import { navigate, PATHS } from "../router.ts";
import { deckName } from "./format.ts";

const pct = (d: DeckStats) => (d.total ? Math.round((d.mastered / d.total) * 100) : 0);
const stats = (d: DeckStats) => t("cards.decks.stats", { due: d.due, new: d.new, mastered: pct(d) });

export function CardsHome({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await cardsOverview();
    if (isError(r)) return setFailed(true);
    setFailed(false);
    setData(r);
  };
  useEffect(() => void load(), []);

  const active = data?.session && data.session.remaining > 0 ? data.session : null;

  async function begin(deck: string) {
    setBusy(true);
    setNotice(null);
    const r = await startSession(deck);
    setBusy(false);
    if (isError(r)) return setNotice(t("cards.study.error"));
    if (!r.session) return setNotice(t("cards.decks.nothingDue"));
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
