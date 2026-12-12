import {
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { clozeParts } from "../../shared/cards.ts";
import {
  type BundleCard,
  cardsOverview,
  currentSession,
  isError,
  type Overview,
  rateCard,
  type StudySession,
} from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { t } from "../i18n/index.ts";
import { linkClick, navigate, PATHS } from "../router.ts";
import { deckName } from "./format.ts";

/** Two grades keep the choice simple (decision 0016): Not yet = FSRS Again, Got it = FSRS Good. */
const RATINGS = [
  { key: "1", rating: 1, label: "again" },
  { key: "2", rating: 3, label: "good" },
] as const;
const SWIPE_PX = 80;

/** Keys typed into these never trigger study shortcuts. */
const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
/** Space on a focused control presses that control; don't also flip. */
const control = (el: EventTarget | null) =>
  el instanceof HTMLElement && ["BUTTON", "A", "SUMMARY"].includes(el.tagName);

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
          <span
            key={i}
            className="inline-block min-w-16 border-b-2 border-foreground text-center"
            aria-label={t("cards.study.blank")}
            role="img"
          >
            {" "}
          </span>
        ),
      )}
    </>
  );
}

export function Study({
  headingRef,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const [session, setSession] = useState<StudySession | null | undefined>(
    undefined,
  );
  const [overview, setOverview] = useState<Overview | null>(null);
  const [revealed, setRevealed] = useState(false); // the answer has been seen (fills cloze blanks)
  const [showBack, setShowBack] = useState(false); // which side is showing; tapping flips it
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const answerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLParagraphElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [dragX, setDragX] = useState(0);
  const cardRef = useRef<HTMLElement>(null);
  const moved = useRef(false); // a new card replaced the previous one after a user action

  useEffect(() => {
    void currentSession().then((r) =>
      setSession(isError(r) ? null : r.session),
    );
    void cardsOverview().then((r) => !isError(r) && setOverview(r));
  }, []);

  const cardId = session?.current?.card.id;
  useEffect(() => {
    setRevealed(false);
    setShowBack(false);
    shownAt.current = Date.now();
    if (moved.current) frontRef.current?.focus();
  }, [cardId, session?.updatedAt]);

  const flip = useCallback(() => {
    setRevealed(true);
    setShowBack((b) => !b);
  }, []);
  const flipped = useRef(false);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    if (showBack) answerRef.current?.focus({ preventScroll: true });
    else if (flipped.current) frontRef.current?.focus({ preventScroll: true });
    flipped.current = showBack;
  }, [showBack]);

  const apply = useCallback((r: Awaited<ReturnType<typeof rateCard>>) => {
    moved.current = true;
    if (isError(r) && r.error !== "session_changed")
      return setMessage(t("cards.study.error"));
    const reply = r as { session: StudySession | null; error?: string };
    setMessage(
      reply.error === "session_changed" ? t("cards.study.moved") : null,
    );
    setSession(reply.session);
  }, []);

  const rate = useCallback(
    async (rating: number) => {
      if (!session?.current || busy) return;
      setBusy(true);
      const r = await rateCard(
        session.id,
        session.current.card.id,
        rating,
        Date.now() - shownAt.current,
      );
      setBusy(false);
      apply(r);
    },
    [session, busy, apply],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        !session?.current ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        typing(e.target)
      )
        return;
      if (e.key === " " && !control(e.target)) {
        e.preventDefault();
        flip();
      } else if (e.key === "1" || e.key === "2") {
        e.preventDefault();
        void rate(e.key === "1" ? 1 : 3);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, rate, flip]);

  // Tap or click the card to flip between question and answer (onClick); swipe right for Good, left for Again.
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!swipeStart.current) return;
    setDragX(e.clientX - swipeStart.current.x);
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    setDragX(0);
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy))
      void rate(dx > 0 ? 3 : 1);
  };

  if (session === undefined) return <p role="status">{t("cards.loading")}</p>;

  // Study screen header: an icon-only back button; the deck name stays for screen readers only.
  const header = (
    <div className="flex items-center">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        {session ? deckName(session.deck, overview) : t("cards.title")}
      </h1>
      <a
        href={PATHS.home}
        onClick={linkClick(PATHS.home)}
        aria-label={t("cards.study.leave")}
        title={t("cards.study.leave")}
        className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-6 fill-none stroke-current stroke-2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </a>
    </div>
  );

  if (!session || !session.current)
    return (
      <div className="space-y-4">
        {header}
        <h2 className="text-lg font-semibold">{t("cards.study.doneTitle")}</h2>
        <p role="status">
          {t("cards.study.doneBody", { done: session?.done ?? 0 })}
        </p>
        <Button onClick={() => navigate(PATHS.home)}>
          {t("cards.study.leave")}
        </Button>
      </div>
    );

  const { card, isNew } = session.current;
  const done = Math.min(session.done, session.total);
  const big = "min-h-14 w-full px-3 text-center text-base leading-tight";

  // One screen, no page scrolling (decision 0017): the card takes the space left. Text has one fixed size
  // (decision 0021); a long card scrolls inside itself.
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 sm:gap-4">
      {header}
      <div className="space-y-1">
        <label
          htmlFor="study-progress"
          className="text-sm text-muted-foreground"
        >
          {t("cards.study.progress", { done, total: session.total })}
        </label>
        <progress
          id="study-progress"
          max={session.total}
          value={done}
          className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
        />
      </div>
      <div aria-live="polite" className="empty:hidden">
        {message && (
          <p
            role="status"
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            {message}
          </p>
        )}
      </div>

      <section
        aria-label={
          isNew ? t("cards.study.newCard") : t("cards.study.reviewCard")
        }
        aria-describedby="show-hint"
        data-testid="flash-card"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
          setDragX(0);
        }}
        onClick={(e) =>
          !(e.target as HTMLElement).closest("a, button") && flip()
        }
        ref={cardRef}
        style={
          dragX
            ? { transform: `translateX(${dragX}px) rotate(${dragX / 40}deg)` }
            : undefined
        }
        className={`cursor-pointer flex min-h-0 flex-1 flex-col gap-2 touch-pan-y overflow-hidden rounded-3xl border border-border bg-card p-5 transition-transform select-none sm:p-8`}
      >
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain"
        >
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {showBack
              ? t("cards.study.answer")
              : isNew
                ? t("cards.study.newCard")
                : t("cards.study.reviewCard")}
          </p>
          {!showBack && (
            <div className="card-reveal">
              <h2 className="sr-only">{t("cards.study.front")}</h2>
              <p
                ref={frontRef}
                tabIndex={-1}
                className="text-lg leading-snug outline-none"
                data-testid="card-front"
              >
                <Front card={card} revealed={revealed} />
              </p>
            </div>
          )}
          <p id="show-hint" className="sr-only">
            {t("cards.study.showHint")}
          </p>

          {showBack && (
            <div
              ref={answerRef}
              tabIndex={-1}
              className="card-reveal space-y-3 outline-none"
              data-testid="card-back"
            >
              <h2 className="sr-only">{t("cards.study.answer")}</h2>
              <p className="text-lg leading-snug">{card.back}</p>
              {card.hint && (
                <p className="text-sm text-muted-foreground">{card.hint}</p>
              )}
              {!!card.alternatives?.length && (
                <div data-testid="card-alternatives">
                  <h3 className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
                    {t("cards.study.alternatives")}
                  </h3>
                  <ol className="mt-1 space-y-1 text-[0.9375rem] leading-snug">
                    {card.alternatives.map((a) => (
                      <li key={a.answer}>
                        <span className="font-medium">{a.answer}</span>{" "}
                        <span className="text-muted-foreground">
                          · {a.note}
                        </span>{" "}
                        <a
                          href={a.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground underline underline-offset-4"
                        >
                          {t("cards.study.source")}
                          <span className="sr-only">: {a.answer}</span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <p className="flex flex-wrap gap-x-4 text-sm">
                {card.sources.map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block py-1 text-muted-foreground underline underline-offset-4"
                  >
                    {card.sources.length > 1
                      ? t("cards.study.sourceN", { n: i + 1 })
                      : t("cards.study.source")}
                  </a>
                ))}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={flip}
          aria-keyshortcuts="Space"
          className="inline-flex min-h-11 shrink-0 items-center justify-center self-center rounded-full px-4 text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {t("cards.study.show")}
        </button>
      </section>

      <div className="shrink-0 pb-[env(safe-area-inset-bottom)]">
        <div
          role="group"
          aria-labelledby="rate-heading"
          className="grid grid-cols-2 gap-2 sm:gap-3"
        >
          <h2 id="rate-heading" className="sr-only">
            {t("cards.study.rateHeading")}
          </h2>
          {RATINGS.map((r) => (
            <Button
              key={r.key}
              variant={r.rating === 3 ? "default" : "outline"}
              onClick={() => rate(r.rating)}
              disabled={busy}
              className={big}
              aria-keyshortcuts={r.key}
            >
              {t(`cards.study.${r.label}`)}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
