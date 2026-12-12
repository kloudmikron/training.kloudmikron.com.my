import { type RefObject, useCallback, useEffect, useId, useRef, useState } from "react";
import { type ActiveAttempt, type AnyAttempt, type AttemptResults, type AttemptSummary, getAttempt, isError, type ReviewItem, saveAnswer, submitAttempt } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { t } from "../i18n/index.ts";
import { linkClick, PATHS } from "../router.ts";
import { attemptName, attemptPath, clock, duration, letter } from "./format.ts";
import { begin, BetaBadge } from "./ExamsHome.tsx";

const linkClass = "inline-block py-2 underline underline-offset-4";
const WARN_MINUTES = [10, 5, 1];

/**
 * /exams/<id>: an attempt in progress (Runner), its results, or a note that it was abandoned.
 * The h1 lives here so the page heading exists from first render (App focuses it on navigation).
 */
export function ExamAttempt({ id, headingRef }: { id: string; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [attempt, setAttempt] = useState<AnyAttempt | null>(null);
  const [failed, setFailed] = useState<"missing" | "error" | null>(null);

  const load = useCallback(async () => {
    const r = await getAttempt(id);
    if (isError(r)) return setFailed(r.error === "not_found" ? "missing" : "error");
    setFailed(null);
    setAttempt(r.attempt);
  }, [id]);
  useEffect(() => void load(), [load]);

  const finished = (r: AttemptResults) => {
    setAttempt(r);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const heading = !attempt ? t("exams.title") : attempt.status === "submitted" ? t("exams.results.heading", { name: attemptName(attempt) }) : attemptName(attempt);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {heading}
          <BetaBadge />
        </h1>
        <a href={PATHS.exams} onClick={linkClick(PATHS.exams)} className={linkClass}>
          {attempt?.status === "active" ? t("exams.run.leave") : t("exams.back")}
        </a>
      </div>
      {failed === "missing" && <p role="alert">{t("exams.loadFailed")}</p>}
      {failed === "error" && (
        <div role="alert" className="space-y-2">
          <p>{t("exams.loadFailed")}</p>
          <Button variant="outline" onClick={load}>
            {t("app.retry")}
          </Button>
        </div>
      )}
      {!attempt && !failed && <p role="status">{t("exams.loading")}</p>}
      {attempt?.status === "active" && <Runner initial={attempt} onFinished={finished} />}
      {attempt?.status === "submitted" && <Results r={attempt} />}
      {attempt?.status === "abandoned" && <p>{t("exams.results.abandoned")}</p>}
    </div>
  );
}

type Answer = { selected: string[]; flagged: boolean };
type SaveState = "saving" | "saved" | "failed" | null;

function Runner({ initial, onFinished }: { initial: ActiveAttempt; onFinished: (r: AttemptResults) => void }) {
  const qs = initial.questions;
  const [index, setIndex] = useState(() => {
    const first = qs.findIndex((q) => !(initial.answers[q.id]?.selected.length ?? 0));
    return first === -1 ? 0 : first;
  });
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(qs.map((q) => [q.id, initial.answers[q.id] ?? { selected: [], flagged: false }])));
  const [reviewing, setReviewing] = useState(false);
  const [save, setSave] = useState<SaveState>(null);
  const [failedQid, setFailedQid] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset] = useState(() => initial.now - Date.now());

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const shownAt = useRef(Date.now());
  const done = useRef(false);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const finish = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    setSubmitting(true);
    await queue.current;
    const r = await submitAttempt(initial.id);
    if (isError(r)) {
      done.current = false;
      setSubmitting(false);
      return setError(t("exams.error"));
    }
    onFinished(r.attempt);
  }, [initial.id, onFinished]);

  /** Time on the current question since it was shown or last saved, sent with the next save. */
  const takeTime = () => {
    const now = Date.now();
    const ms = Math.max(0, now - shownAt.current);
    shownAt.current = now;
    return ms;
  };

  /** Saves run one at a time, in order, so a slow request never overwrites a newer answer. */
  const enqueue = useCallback(
    (qid: string, body: { selected?: string[]; flagged?: boolean; timeMs?: number }) => {
      setSave("saving");
      queue.current = queue.current.then(async () => {
        if (done.current) return;
        const r = await saveAnswer(initial.id, qid, body);
        if (isError(r)) {
          if (r.error === "time_up" || r.error === "not_active") return void finish();
          setFailedQid(qid);
          return setSave("failed");
        }
        setFailedQid(null);
        setSave("saved");
      });
    },
    [initial.id, finish],
  );

  const q = qs[index]!;
  const current = answers[q.id]!;

  function choose(optionId: string, checked: boolean) {
    const selected = q.type === "single" ? [optionId] : checked ? [...current.selected, optionId] : current.selected.filter((s) => s !== optionId);
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id]!, selected } }));
    enqueue(q.id, { selected, timeMs: takeTime() });
  }

  function toggleFlag() {
    const flagged = !current.flagged;
    setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id]!, flagged } }));
    enqueue(q.id, { flagged, timeMs: takeTime() });
  }

  function retry() {
    if (!failedQid) return;
    const a = answersRef.current[failedQid]!;
    enqueue(failedQid, { selected: a.selected, flagged: a.flagged });
  }

  /** Leaving a question records the time spent on it, even without a change. */
  function go(to: number | "review") {
    const ms = takeTime();
    if (ms >= 1000 && !reviewing) enqueue(q.id, { timeMs: ms });
    moved.current = true;
    if (to === "review") return setReviewing(true);
    setReviewing(false);
    setIndex(to);
  }

  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0 });
    (reviewing ? reviewHeading : questionHeading).current?.focus();
  }, [index, reviewing]);

  const answered = qs.filter((x) => answers[x.id]!.selected.length > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Timer endsAt={initial.endsAt} offset={offset} onExpire={() => {
          setTimeUp(true);
          void finish();
        }} />
        <SaveStatus state={save} onRetry={retry} />
      </div>
      {timeUp && (
        <p role="alert" className="rounded-md border border-border px-3 py-2">
          {t("exams.run.timeUp")}
        </p>
      )}
      {error && (
        <div role="alert" className="space-y-2 rounded-md border border-destructive px-3 py-2">
          <p>{error}</p>
          <Button variant="outline" onClick={() => {
            setError(null);
            void finish();
          }}>
            {t("app.retry")}
          </Button>
        </div>
      )}
      <Navigator qs={qs} answers={answers} index={reviewing ? -1 : index} answered={answered} onGo={go} onReview={reviewing ? undefined : () => go("review")} />

      {reviewing ? (
        <ReviewScreen headingRef={reviewHeading} qs={qs} answers={answers} answered={answered} submitting={submitting || timeUp} onGo={go} onBack={() => go(qs.length - 1)} onSubmit={finish} />
      ) : (
        <Question key={q.id} q={q} total={qs.length} answer={current} headingRef={questionHeading} onChoose={choose} onFlag={toggleFlag} disabled={submitting || timeUp} />
      )}

      {!reviewing && (
        <div className="sticky bottom-0 -mx-4 grid grid-cols-3 gap-3 bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:flex sm:bg-transparent sm:p-0 sm:pt-4">
          <Button variant="outline" onClick={() => go(index - 1)} disabled={index === 0} className="min-h-14 sm:min-h-11">
            {t("exams.run.previous")}
          </Button>
          {index < qs.length - 1 ? (
            <Button onClick={() => go(index + 1)} className="col-span-2 min-h-14 sm:min-h-11">{t("exams.run.next")}</Button>
          ) : (
            <Button onClick={() => go("review")} className="col-span-2 min-h-14 sm:min-h-11">{t("exams.run.review")}</Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Counts down against server time; announces 10, 5 and 1 minute left, politely. */
function Timer({ endsAt, offset, onExpire }: { endsAt: number | null; offset: number; onExpire: () => void }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  const [announce, setAnnounce] = useState("");
  const warned = useRef(new Set<number>());
  const expired = useRef(false);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (endsAt === null) return;
    const left0 = endsAt - (Date.now() + offset);
    // Warnings already passed when the page opened are not announced.
    for (const m of WARN_MINUTES) if (left0 <= m * 60_000) warned.current.add(m);
    const tick = () => {
      const n = Date.now() + offset;
      setNow(n);
      const left = endsAt - n;
      for (const m of WARN_MINUTES) {
        if (left <= m * 60_000 && !warned.current.has(m)) {
          warned.current.add(m);
          setAnnounce(m === 1 ? t("exams.run.warn1") : t("exams.run.warn", { n: m }));
        }
      }
      if (left <= 0 && !expired.current) {
        expired.current = true;
        expire.current();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt, offset]);

  if (endsAt === null) return <p className="text-sm text-muted-foreground">{t("exams.run.untimed")}</p>;
  const left = endsAt - now;
  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className="sr-only" id="timer-label">
        {t("exams.run.timer")}
      </span>
      <span role="timer" aria-labelledby="timer-label" className={`font-mono text-lg tabular-nums ${left <= 5 * 60_000 ? "font-semibold" : ""}`} data-testid="timer">
        {clock(left)}
      </span>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <div aria-live="polite" className="text-sm text-muted-foreground">
      {state === "saving" && <span>{t("exams.run.saving")}</span>}
      {state === "saved" && <span data-testid="saved">{t("exams.run.saved")}</span>}
      {state === "failed" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-destructive px-3 py-2 text-foreground">
          <span>{t("exams.run.saveFailed")}</span>
          <Button variant="outline" onClick={onRetry}>
            {t("exams.run.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}

type Q = ActiveAttempt["questions"][number];

function stateWord(a: Answer) {
  if (a.flagged) return a.selected.length ? `${t("exams.run.stateAnswered")}, ${t("exams.run.stateFlagged")}` : `${t("exams.run.stateUnanswered")}, ${t("exams.run.stateFlagged")}`;
  return a.selected.length ? t("exams.run.stateAnswered") : t("exams.run.stateUnanswered");
}

function Navigator({ qs, answers, index, answered, onGo, onReview }: { qs: Q[]; answers: Record<string, Answer>; index: number; answered: number; onGo: (i: number) => void; onReview?: () => void }) {
  return (
    <details className="rounded-2xl border border-border bg-card">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-medium">{t("exams.run.navigator", { answered, total: qs.length })}</summary>
      <ol className="grid grid-cols-5 gap-2 p-3 sm:grid-cols-10" data-testid="navigator">
        {qs.map((x, i) => {
          const a = answers[x.id]!;
          const isCurrent = i === index;
          const state = stateWord(a) + (isCurrent ? `, ${t("exams.run.current")}` : "");
          return (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-label={t("exams.run.navItem", { n: i + 1, state })}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex min-h-11 w-full min-w-11 items-center justify-center gap-0.5 rounded-md border text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  a.selected.length ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"
                } ${isCurrent ? "ring-2 ring-ring ring-offset-2 ring-offset-background" : ""}`}
              >
                <span aria-hidden="true">{i + 1}</span>
                {a.flagged && <span aria-hidden="true" className={a.selected.length ? "" : "text-highlight"}>⚑</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {onReview && (
        <div className="px-3 pb-3">
          <Button variant="outline" onClick={onReview}>
            {t("exams.run.review")}
          </Button>
        </div>
      )}
    </details>
  );
}

function Question({
  q,
  total,
  answer,
  headingRef,
  onChoose,
  onFlag,
  disabled,
}: {
  q: Q;
  total: number;
  answer: Answer;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChoose: (id: string, checked: boolean) => void;
  onFlag: () => void;
  disabled: boolean;
}) {
  const name = useId();
  const hint = q.type === "single" ? t("exams.run.chooseOne") : t("exams.run.chooseN", { n: q.choose });
  const full = q.type === "multi" && answer.selected.length >= q.choose;
  return (
    <section aria-labelledby={`${name}-h`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${name}-h`} ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
          {t("exams.run.questionOf", { n: q.position, total })}
        </h2>
        <Button variant="outline" aria-pressed={answer.flagged} onClick={onFlag} disabled={disabled} className="aria-pressed:border-highlight aria-pressed:bg-highlight-soft">
          <span aria-hidden="true">⚑</span> {answer.flagged ? t("exams.run.flagged") : t("exams.run.flag")}
        </Button>
      </div>
      <fieldset className="space-y-4" aria-describedby={`${name}-hint`}>
        <legend className="whitespace-pre-line text-base" data-testid="stem">
          {q.stem}
        </legend>
        <p id={`${name}-hint`} className="text-sm text-muted-foreground">
          {hint}
          {q.type === "multi" && ` ${t("exams.run.chosenOf", { n: answer.selected.length, max: q.choose })}`}
        </p>
        <ul className="space-y-2">
          {q.options.map((o, i) => {
            const checked = answer.selected.includes(o.id);
            const id = `${name}-${o.id}`;
            return (
              <li key={o.id}>
                <label
                  htmlFor={id}
                  className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 ${checked ? "border-primary bg-accent" : "border-input"} has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60`}
                >
                  <input
                    id={id}
                    type={q.type === "single" ? "radio" : "checkbox"}
                    name={name}
                    value={o.id}
                    checked={checked}
                    disabled={disabled || (full && !checked)}
                    onChange={(e) => onChoose(o.id, e.target.checked)}
                    className="mt-1 size-5 shrink-0 accent-primary"
                  />
                  <span>
                    <span className="font-semibold">{letter(i)}.</span> {o.text}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
    </section>
  );
}

function ReviewScreen({
  headingRef,
  qs,
  answers,
  answered,
  submitting,
  onGo,
  onBack,
  onSubmit,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  qs: Q[];
  answers: Record<string, Answer>;
  answered: number;
  submitting: boolean;
  onGo: (i: number) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);
  const unanswered = qs.map((x, i) => ({ x, i })).filter(({ x }) => !answers[x.id]!.selected.length);
  const flagged = qs.map((x, i) => ({ x, i })).filter(({ x }) => answers[x.id]!.flagged);

  const list = (items: { i: number }[], label: string, testId: string) => (
    <div className="space-y-2">
      <h3 className="font-medium">{label}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("exams.reviewScreen.none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-2" data-testid={testId}>
          {items.map(({ i }) => (
            <li key={i}>
              <Button variant="outline" onClick={() => onGo(i)} aria-label={t("exams.reviewScreen.goTo", { n: i + 1 })}>
                {i + 1}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section aria-labelledby="review-heading" className="space-y-5">
      <h2 id="review-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
        {t("exams.reviewScreen.heading")}
      </h2>
      <p data-testid="review-counts">{t("exams.reviewScreen.counts", { answered, unanswered: unanswered.length, flagged: flagged.length })}</p>
      {list(unanswered, t("exams.reviewScreen.unanswered"), "review-unanswered")}
      {list(flagged, t("exams.reviewScreen.flagged"), "review-flagged")}
      {confirming ? (
        <div role="group" aria-labelledby="submit-confirm" className="space-y-3 rounded-md border border-destructive p-4">
          <h3 id="submit-confirm" ref={confirmHeading} tabIndex={-1} className="font-semibold outline-none">
            {t("exams.reviewScreen.confirmTitle")}
          </h3>
          <p className="text-sm">{t("exams.reviewScreen.confirmBody")}</p>
          {unanswered.length > 0 && <p className="text-sm font-medium">{t("exams.reviewScreen.confirmUnanswered", { n: unanswered.length })}</p>}
          <div className="flex flex-wrap gap-3">
            <Button onClick={onSubmit} disabled={submitting}>
              {submitting ? t("exams.reviewScreen.submitting") : t("exams.reviewScreen.confirmYes")}
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={submitting}>
              {t("exams.reviewScreen.confirmNo")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3 border-t border-border pt-4">
          <Button variant="outline" onClick={onBack}>
            {t("exams.reviewScreen.backToQuestions")}
          </Button>
          <Button onClick={() => setConfirming(true)} disabled={submitting}>
            {t("exams.reviewScreen.submit")}
          </Button>
        </div>
      )}
    </section>
  );
}

function Results({ r }: { r: AttemptResults }) {
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<AttemptSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const filterId = useId();
  const domainName = (id: string) => r.domains.find((d) => d.id === id)?.name ?? id;
  const weakest = r.weakest.map(domainName);
  const items = onlyWrong ? r.items.filter((i) => !i.isCorrect) : r.items;

  async function again(body: Parameters<typeof begin>[0]) {
    setBusy(true);
    setBlocked(null);
    setNotice(null);
    const res = await begin(body);
    setBusy(false);
    if ("active" in res) setBlocked(res.active);
    else if ("error" in res) setNotice(res.error);
  }

  const drillDomain = r.mode === "drill" ? r.domain : r.weakest[0];

  return (
    <div className="space-y-8">
      {r.autoSubmitted && (
        <p className="rounded-md border border-border px-3 py-2" data-testid="auto-submitted">
          {t("exams.results.autoSubmitted")}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3" data-testid="score">
        <div className="rounded-md border border-border p-3">
          <dt className="text-sm text-muted-foreground">{t("results.rawScore")}</dt>
          <dd className="text-lg font-semibold">{t("exams.results.raw", { correct: r.correct, total: r.total, percent: r.percent })}</dd>
        </div>
        <div className="rounded-md border border-border p-3">
          <dt className="text-sm text-muted-foreground">{t("results.estimatedScaledScore")}</dt>
          <dd className="text-lg font-semibold" aria-describedby="scaled-help">
            {r.scaled}
          </dd>
        </div>
        {r.passingScaledScore != null && (
          <div className="rounded-md border border-border p-3">
            <dt className="text-sm text-muted-foreground">{t("results.estimatedPassMark")}</dt>
            <dd className="text-lg font-semibold">{r.passingScaledScore}</dd>
          </div>
        )}
        <div className="rounded-md border border-border p-3">
          <dt className="text-sm text-muted-foreground">{t("exams.results.time")}</dt>
          <dd className="text-lg font-semibold">{duration(r.timeMs)}</dd>
        </div>
      </dl>
      <p id="scaled-help" className="text-sm text-muted-foreground">
        {t("results.estimatedScaledScoreHelp")}
      </p>
      {r.passed !== null && (
        <div className="space-y-1">
          <p className="font-semibold" data-testid="verdict">
            {r.passed ? t("exams.results.above") : t("exams.results.below")}
          </p>
          <p className="text-sm text-muted-foreground">{t("exams.results.notPrediction")}</p>
        </div>
      )}

      <section aria-labelledby="by-domain" className="space-y-3">
        <h2 id="by-domain" className="text-lg font-semibold">
          {t("exams.results.domains")}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="domain-table">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t("exams.results.domain")}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {t("exams.results.score")}
                </th>
              </tr>
            </thead>
            <tbody>
              {r.domains.map((d) => (
                <tr key={d.id} className="border-b border-border">
                  <th scope="row" className="py-2 pr-4 font-normal">
                    {d.name}
                  </th>
                  <td className="py-2 tabular-nums">
                    {d.correct} / {d.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {weakest.length > 0 && <p>{t("exams.results.weakest", { domains: weakest.join(", ") })}</p>}
        <div className="flex flex-wrap gap-3">
          {r.mode === "full" && (
            <Button onClick={() => again({ exam: r.exam, mode: "full" })} disabled={busy}>
              {t("exams.results.retake")}
            </Button>
          )}
          {drillDomain && (
            <Button
              variant={r.mode === "full" ? "outline" : "default"}
              onClick={() => again({ exam: r.exam, mode: "drill", domain: drillDomain, count: r.mode === "drill" ? r.total : 20, timed: r.mode === "drill" ? r.endsAt !== null : true })}
              disabled={busy}
            >
              {t("exams.results.drillWeakest", { domain: domainName(drillDomain) })}
            </Button>
          )}
        </div>
        <div aria-live="polite">
          {blocked && (
            <p role="status" className="rounded-md border border-border px-3 py-2 text-sm">
              {t("exams.results.inProgress")}{" "}
              <a href={attemptPath(blocked.id)} onClick={linkClick(attemptPath(blocked.id))} className="underline underline-offset-4">
                {t("exams.results.continueIt")}
              </a>
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-md border border-border px-3 py-2 text-sm">
              {notice}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="review-all" className="space-y-4">
        <h2 id="review-all" className="text-lg font-semibold">
          {t("exams.results.reviewHeading")}
        </h2>
        <div className="flex min-h-11 items-center gap-3">
          <input id={filterId} type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} className="size-6 accent-primary" />
          <label htmlFor={filterId}>{t("exams.results.onlyWrong")}</label>
        </div>
        <ol className="space-y-6" data-testid="review-list">
          {items.map((item) => (
            <ReviewEntry key={item.id} item={item} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function ReviewEntry({ item }: { item: ReviewItem }) {
  const status = !item.selected.length ? t("exams.results.skipped") : item.isCorrect ? t("exams.results.correct") : t("exams.results.wrong");
  return (
    <li className="space-y-3 rounded-md border border-border p-4" data-testid="review-item">
      <h3 className="flex flex-wrap items-baseline gap-x-3 font-semibold">
        <span>{t("exams.results.item", { n: item.position })}</span>
        <span className={item.isCorrect ? "" : "text-destructive"}>
          <span aria-hidden="true">{item.isCorrect ? "✓ " : "✗ "}</span>
          {status}
        </span>
        {item.flagged && <span className="text-sm font-normal">⚑ {t("exams.results.flagged")}</span>}
      </h3>
      <p className="text-sm text-muted-foreground">{t("exams.results.timeOn", { time: duration(item.timeMs) })}</p>
      {item.retired || item.stem === null ? (
        <p>{t("exams.results.retired")}</p>
      ) : (
        <>
          <p className="whitespace-pre-line">{item.stem}</p>
          <ul className="space-y-2">
            {item.options.map((o, i) => {
              const mine = item.selected.includes(o.id);
              const right = item.correct.includes(o.id);
              return (
                <li key={o.id} className={`rounded-md border px-3 py-2 ${right ? "border-primary" : mine ? "border-destructive" : "border-border"}`}>
                  <p>
                    <span className="font-semibold">{letter(i)}.</span> {o.text}
                  </p>
                  {(mine || right) && (
                    <p className="mt-1 flex flex-wrap gap-2 text-sm font-medium">
                      {mine && <span>{t("exams.results.yourAnswer")}</span>}
                      {right && <span>{t("exams.results.correctAnswer")}</span>}
                    </p>
                  )}
                  {!right && item.whyWrong[o.id] && <p className="mt-1 text-sm text-muted-foreground">{t("exams.results.whyNot", { text: item.whyWrong[o.id]! })}</p>}
                </li>
              );
            })}
          </ul>
          {item.explanation && (
            <div className="space-y-1">
              <h4 className="font-medium">{t("exams.results.why")}</h4>
              <p className="whitespace-pre-line">{item.explanation}</p>
            </div>
          )}
          {item.sources.length > 0 && (
            <div className="space-y-1">
              <h4 className="font-medium">{t("exams.results.sources")}</h4>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {item.sources.map((s) => (
                  <li key={s}>
                    <a href={s} target="_blank" rel="noopener noreferrer" className="inline-block break-all py-1 underline underline-offset-4">
                      {s}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </li>
  );
}
