import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { type AttemptSummary, type ExamInfo, examsOverview, type ExamsOverview, isError, startAttempt, type StartAttempt } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { Label } from "../components/ui/label.tsx";
import { raw, t } from "../i18n/index.ts";
import { linkClick, navigate } from "../router.ts";
import { attemptName, attemptPath, clock, day } from "./format.ts";

const selectClass =
  "min-h-11 w-full min-w-0 truncate rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function BetaBadge() {
  return <span className="ml-2 inline-block rounded-full border border-border px-2 py-0.5 align-middle text-xs font-medium uppercase tracking-wide">{t("exams.beta")}</span>;
}

/**
 * Starts an attempt. On 409 active_attempt the caller gets the attempt in progress, so it
 * can ask before replacing it (one unfinished attempt per exam and mode, plan D17).
 */
export async function begin(body: StartAttempt): Promise<{ ok: true } | { active: AttemptSummary } | { error: string }> {
  const r = await startAttempt(body);
  if (isError(r)) {
    if (r.error === "active_attempt" && "attempt" in r) return { active: (r as unknown as { attempt: AttemptSummary }).attempt };
    return { error: r.error === "not_enough_questions" ? t("exams.notEnough") : t("exams.error") };
  }
  navigate(attemptPath(r.attempt.id));
  return { ok: true };
}

export function ExamsHome({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [data, setData] = useState<ExamsOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<{ body: StartAttempt; active: AttemptSummary } | null>(null);
  const [busy, setBusy] = useState(false);
  const confirmHeading = useRef<HTMLHeadingElement>(null);

  const load = async () => {
    const r = await examsOverview();
    if (isError(r)) return setFailed(true);
    setFailed(false);
    setData(r);
  };
  useEffect(() => void load(), []);
  useEffect(() => {
    if (pending) confirmHeading.current?.focus();
  }, [pending]);

  async function start(body: StartAttempt) {
    setBusy(true);
    setNotice(null);
    const r = await begin(body);
    setBusy(false);
    if ("active" in r) return setPending({ body, active: r.active });
    setPending(null);
    if ("error" in r) setNotice(r.error);
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {t("exams.title")}
          <BetaBadge />
        </h1>
        {data && <p className="text-muted-foreground">{t("exams.betaNote", { n: data.exams.reduce((s, e) => s + e.available, 0) })}</p>}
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
          <p>{t("exams.loadFailed")}</p>
          <Button variant="outline" onClick={load}>
            {t("app.retry")}
          </Button>
        </div>
      )}
      {!data && !failed && <p role="status">{t("exams.loading")}</p>}

      {pending && (
        <div role="group" aria-labelledby="replace-attempt" className="space-y-3 rounded-md border border-destructive p-4">
          <h2 id="replace-attempt" ref={confirmHeading} tabIndex={-1} className="font-semibold outline-none">
            {t("exams.replace.title")}
          </h2>
          <p className="text-sm">{t("exams.replace.body", { name: attemptName(pending.active) })}</p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => start({ ...pending.body, replace: true })} disabled={busy}>
              {t("exams.replace.yes")}
            </Button>
            <Button variant="outline" onClick={() => setPending(null)} disabled={busy}>
              {t("exams.replace.no")}
            </Button>
          </div>
        </div>
      )}

      {data && (
        <>
          {data.active.length > 0 && <InProgress items={data.active} now={data.now} />}
          {data.exams.map((exam) => (
            <div key={exam.code} className="space-y-8">
              <FullExam exam={exam} busy={busy} onStart={start} />
              <Drill exam={exam} busy={busy} onStart={start} />
            </div>
          ))}
          <History items={data.history} />
        </>
      )}
    </div>
  );
}

function InProgress({ items, now }: { items: AttemptSummary[]; now: number }) {
  return (
    <section aria-labelledby="in-progress" className="space-y-3 rounded-md border border-border p-4">
      <h2 id="in-progress" className="text-lg font-semibold">
        {t("exams.active.heading")}
      </h2>
      <ul className="space-y-3">
        {items.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("exams.active.summary", { name: attemptName(a), answered: a.answered ?? 0, total: a.total })}</p>
              <p className="text-sm text-muted-foreground">{a.endsAt ? t("exams.active.timeLeft", { time: clock(a.endsAt - now) }) : t("exams.active.untimed")}</p>
            </div>
            <a
              href={attemptPath(a.id)}
              onClick={linkClick(attemptPath(a.id))}
              aria-label={t("exams.active.continueName", { name: attemptName(a) })}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t("exams.active.continue")}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FullExam({ exam, busy, onStart }: { exam: ExamInfo; busy: boolean; onStart: (b: StartAttempt) => void }) {
  const rules = raw<string[]>("exams.full.rules").map((r) => r.replace("{count}", String(exam.questionCount)).replace("{minutes}", String(exam.durationMinutes)));
  return (
    <section aria-labelledby={`full-${exam.code}`} className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <h2 id={`full-${exam.code}`} className="text-lg font-semibold">
        {t("exams.full.heading", { exam: exam.code, name: exam.name })}
      </h2>
      <p className="text-muted-foreground">{t("exams.full.summary", { count: exam.questionCount, minutes: exam.durationMinutes })}</p>
      <details className="text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4">{t("exams.full.howItWorks")}</summary>
        <ul className="list-disc space-y-1 pt-2 pl-5" data-testid="exam-rules">
          {rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
      <p className="text-xs text-muted-foreground">{t("legal.disclaimer")}</p>
      <Button onClick={() => onStart({ exam: exam.code, mode: "full" })} disabled={busy || exam.available < exam.questionCount} className="min-h-14 w-full text-base sm:min-h-11 sm:w-auto sm:text-sm">
        {t("exams.full.start")}
      </Button>
    </section>
  );
}

function Drill({ exam, busy, onStart }: { exam: ExamInfo; busy: boolean; onStart: (b: StartAttempt) => void }) {
  const [domain, setDomain] = useState(exam.domains[0]?.id ?? "");
  const [count, setCount] = useState(20);
  const [timed, setTimed] = useState(true);
  const ids = { domain: useId(), count: useId(), timed: useId() };
  const chosen = exam.domains.find((d) => d.id === domain);
  const counts = [10, 20, 30].filter((n) => n <= (chosen?.available ?? 0));
  useEffect(() => {
    if (counts.length && !counts.includes(count)) setCount(counts[counts.length - 1]!);
  }, [domain]);

  function submit(e: FormEvent) {
    e.preventDefault();
    onStart({ exam: exam.code, mode: "drill", domain, count, timed });
  }

  return (
    <section aria-labelledby={`drill-${exam.code}`} className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <h2 id={`drill-${exam.code}`} className="text-lg font-semibold">
        {t("exams.drill.heading")}
      </h2>
      <p className="text-muted-foreground">{t("exams.drill.intro")}</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid w-full min-w-0 gap-2 sm:w-auto sm:flex-1">
            <Label htmlFor={ids.domain}>{t("exams.drill.domain")}</Label>
            <select id={ids.domain} value={domain} onChange={(e) => setDomain(e.target.value)} className={selectClass} aria-describedby={`${ids.domain}-help`}>
              {exam.domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={ids.count}>{t("exams.drill.count")}</Label>
            <select id={ids.count} value={count} onChange={(e) => setCount(Number(e.target.value))} className={selectClass}>
              {counts.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p id={`${ids.domain}-help`} className="text-sm text-muted-foreground">
          {t("exams.drill.available", { n: chosen?.available ?? 0 })}
        </p>
        <div className="flex min-h-11 items-center gap-3">
          <input id={ids.timed} type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} className="size-6 accent-primary" />
          <Label htmlFor={ids.timed}>{t("exams.drill.timed")}</Label>
        </div>
        <Button type="submit" variant="outline" disabled={busy || !counts.length} className="min-h-14 w-full text-base sm:min-h-11 sm:w-auto sm:text-sm">
          {t("exams.drill.start")}
        </Button>
      </form>
    </section>
  );
}

function History({ items }: { items: AttemptSummary[] }) {
  return (
    <section aria-labelledby="history" className="space-y-3 border-t border-border pt-6">
      <h2 id="history" className="text-lg font-semibold">
        {t("exams.history.heading")}
      </h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{t("exams.history.none")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border" data-testid="history">
          {items.map((a) => {
            const date = day(a.submittedAt ?? a.startedAt);
            return (
              <li key={a.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t("exams.history.row", { date, name: attemptName(a), correct: a.correct ?? 0, total: a.total })}</p>
                  {a.scaled != null && <p className="text-sm text-muted-foreground">{t("exams.history.scaled", { scaled: a.scaled })}</p>}
                </div>
                <a href={attemptPath(a.id)} onClick={linkClick(attemptPath(a.id))} aria-label={t("exams.history.viewName", { name: attemptName(a), date })} className="inline-block shrink-0 py-2 underline underline-offset-4">
                  {t("exams.history.view")}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
