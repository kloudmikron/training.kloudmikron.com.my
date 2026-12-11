import { type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { clozeParts } from "../../shared/cards.ts";
import { type BundleCard, cardsOverview, currentSession, isError, type Overview, rateCard, skipCard, type StudySession } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { t } from "../i18n/index.ts";
import { linkClick, navigate, PATHS } from "../router.ts";
import { deckName, interval } from "./format.ts";

const RATINGS = [
  { value: 1, key: "again" },
  { value: 2, key: "hard" },
  { value: 3, key: "good" },
  { value: 4, key: "easy" },
] as const;
const SWIPE_PX = 80;

/** Keys typed into these never trigger study shortcuts. */
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
/** Space on a focused control presses that control; don't also flip. */
const control = (el: EventTarget | null) => el instanceof HTMLElement && ["BUTTON", "A", "SUMMARY"].includes(el.tagName);

function Front({ card, revealed }: { card: BundleCard; revealed: boolean }) {
  if (card.type !== "cloze") return <>{card.front}</>;
  return (
    <>
      {clozeParts(card.front).map((p, i) =>
        !p.answer ? (
          <span key={i}>{p.text}</span>
        ) : revealed ? (
          <strong key={i} className="underline decoration-2 underline-offset-4">
            {p.text}
          </strong>
        ) : (
          <span key={i} className="inline-block min-w-16 border-b-2 border-foreground text-center" aria-label={t("cards.study.blank")} role="img">
            {" "}
          </span>
        ),
      )}
    </>
  );
}

export function Study({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [session, setSession] = useState<StudySession | null | undefined>(undefined);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const answerRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLParagraphElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [dragX, setDragX] = useState(0);
  const moved = useRef(false); // a new card replaced the previous one after a user action

  useEffect(() => {
    void currentSession().then((r) => setSession(isError(r) ? null : r.session));
    void cardsOverview().then((r) => !isError(r) && setOverview(r));
  }, []);

  const cardId = session?.current?.card.id;
  useEffect(() => {
    setRevealed(false);
    shownAt.current = Date.now();
    if (moved.current) frontRef.current?.focus();
  }, [cardId, session?.updatedAt]);

  useEffect(() => {
    if (revealed) answerRef.current?.focus();
  }, [revealed]);

  const apply = useCallback((r: Awaited<ReturnType<typeof rateCard>>) => {
    moved.current = true;
    if (isError(r) && r.error !== "session_changed") return setMessage(t("cards.study.error"));
    const reply = r as { session: StudySession | null; error?: string };
    setMessage(reply.error === "session_changed" ? t("cards.study.moved") : null);
    setSession(reply.session);
  }, []);

  const rate = useCallback(
    async (rating: number) => {
      if (!session?.current || busy) return;
      setBusy(true);
      const r = await rateCard(session.id, session.current.card.id, rating, Date.now() - shownAt.current);
      setBusy(false);
      apply(r);
    },
    [session, busy, apply],
  );

  async function skip() {
    if (!session?.current || busy) return;
    setBusy(true);
    const r = await skipCard(session.id, session.current.card.id);
    setBusy(false);
    apply(r);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!session?.current || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === " " && !revealed && !control(e.target)) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void rate(Number(e.key));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, revealed, rate]);

  // Touch: tap the card to flip; once flipped, swipe right for Good, left for Again.
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!swipeStart.current || !revealed) return;
    setDragX(e.clientX - swipeStart.current.x);
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    setDragX(0);
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!revealed) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) setRevealed(true);
      return;
    }
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) void rate(dx > 0 ? 3 : 1);
  };

  if (session === undefined) return <p role="status">{t("cards.loading")}</p>;

  const header = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {session ? deckName(session.deck, overview) : t("cards.title")}
      </h1>
      <a href={PATHS.home} onClick={linkClick(PATHS.home)} className="text-sm underline underline-offset-4">
        {t("cards.study.leave")}
      </a>
    </div>
  );

  if (!session || !session.current)
    return (
      <div className="space-y-4">
        {header}
        <h2 className="text-lg font-semibold">{t("cards.study.doneTitle")}</h2>
        <p role="status">{t("cards.study.doneBody", { done: session?.done ?? 0 })}</p>
        <Button onClick={() => navigate(PATHS.home)}>{t("cards.study.leave")}</Button>
      </div>
    );

  const { card, isNew, previews } = session.current;
  const done = Math.min(session.done, session.total);

  return (
    <div className="space-y-6">
      {header}
      <div className="space-y-1">
        <label htmlFor="study-progress" className="text-sm text-muted-foreground">
          {t("cards.study.progress", { done, total: session.total })}
        </label>
        <progress id="study-progress" max={session.total} value={done} className="block h-2 w-full accent-foreground" />
      </div>
      <div aria-live="polite">
        {message && (
          <p role="status" className="rounded-md border border-border px-3 py-2 text-sm">
            {message}
          </p>
        )}
      </div>

      <section
        aria-label={isNew ? t("cards.study.newCard") : t("cards.study.reviewCard")}
        data-testid="flash-card"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
          setDragX(0);
        }}
        style={dragX ? { transform: `translateX(${dragX}px) rotate(${dragX / 40}deg)` } : undefined}
        className="touch-pan-y space-y-4 rounded-lg border border-border p-5 shadow-sm transition-transform select-none"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{isNew ? t("cards.study.newCard") : t("cards.study.reviewCard")}</p>
        <h2 className="sr-only">{t("cards.study.front")}</h2>
        <p ref={frontRef} tabIndex={-1} className="text-lg outline-none" data-testid="card-front">
          <Front card={card} revealed={revealed} />
        </p>

        {revealed ? (
          <div ref={answerRef} tabIndex={-1} className="card-reveal space-y-3 border-t border-border pt-4 outline-none" data-testid="card-back">
            <h2 className="text-sm font-semibold text-muted-foreground">{t("cards.study.answer")}</h2>
            <p>{card.back}</p>
            {card.hint && (
              <p className="text-sm">
                <span className="font-semibold">{t("cards.study.hint")}: </span>
                {card.hint}
              </p>
            )}
            <ul className="space-y-1 text-sm">
              {card.sources.map((url, i) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">
                    {card.sources.length > 1 ? t("cards.study.sourceN", { n: i + 1 }) : t("cards.study.source")}: {new URL(url).hostname}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-2">
            <Button onClick={() => setRevealed(true)}>{t("cards.study.show")}</Button>
            <p className="text-sm text-muted-foreground">{t("cards.study.showHint")}</p>
          </div>
        )}
      </section>

      {revealed && (
        <div role="group" aria-labelledby="rate-heading" className="space-y-3">
          <h2 id="rate-heading" className="font-semibold">
            {t("cards.study.rateHeading")}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {RATINGS.map((r) => (
              <Button key={r.value} variant={r.value === 3 ? "default" : "outline"} onClick={() => rate(r.value)} disabled={busy} className="flex-col py-2" aria-keyshortcuts={String(r.value)}>
                <span>
                  <kbd className="mr-1 font-mono text-xs" aria-hidden="true">
                    {r.value}
                  </kbd>
                  {t(`cards.study.${r.key}`)}
                </span>
                <span className="text-xs font-normal">{t("cards.study.inTime", { time: interval(previews[String(r.value) as "1"]) })}</span>
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t("cards.study.rateHint")}</p>
        </div>
      )}

      <div className="space-y-1 border-t border-border pt-4">
        <Button variant="outline" onClick={skip} disabled={busy} aria-describedby="skip-help">
          {t("cards.study.skip")}
        </Button>
        <p id="skip-help" className="text-sm text-muted-foreground">
          {t("cards.study.skipHelp")}
        </p>
      </div>
    </div>
  );
}
