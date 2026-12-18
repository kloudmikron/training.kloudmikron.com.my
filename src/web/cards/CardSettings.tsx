import { type FormEvent, useEffect, useRef, useState } from "react";
import { cardsOverview, isError, resetCardProgress, saveCardSettings } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { t } from "../i18n/index.ts";

/** Flash card settings on the Account screen (issue #58): new cards per day and reset progress. */
export function CardSettings() {
  const [newPerDay, setNewPerDay] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    const r = await cardsOverview();
    if (isError(r)) return setFailed(true);
    setFailed(false);
    setNewPerDay(r.settings.newPerDay);
  };
  useEffect(() => void load(), []);

  return (
    <section aria-labelledby="card-settings" className="space-y-4 border-t border-border pt-6" data-testid="card-settings">
      <h2 id="card-settings" className="text-lg font-semibold">
        {t("cards.settings.heading")}
      </h2>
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
      {newPerDay !== null && <NewPerDay value={newPerDay} onSaved={load} />}
      <ResetProgress onReset={async () => setNotice(t("cards.reset.done"))} onFailed={() => setNotice(t("cards.study.error"))} />
    </section>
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
    <div className="space-y-3">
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
    </div>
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
    <section aria-labelledby="reset-help" className="space-y-3">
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
