import { type FormEvent, useEffect, useRef, useState } from "react";
import { cardsOverview, isError, type Overview, resetCardProgress, saveCardSettings } from "../api.ts";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { t } from "../i18n/index.ts";

/** Flash card settings on the Account screen (issue #58): new cards per day, services to study (decision 0025) and reset progress. */
export function CardSettings() {
  const [newPerDay, setNewPerDay] = useState<number | null>(null);
  const [services, setServices] = useState<{ names: string[]; excluded: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    const r = await cardsOverview();
    if (isError(r)) return setFailed(true);
    setFailed(false);
    setNewPerDay(r.settings.newPerDay);
    setServices({ names: serviceNames(r), excluded: r.settings.excludedServices });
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
      {services && services.names.length > 0 && <Services names={services.names} excluded={services.excluded} />}
      <ResetProgress onReset={async () => setNotice(t("cards.reset.done"))} onFailed={() => setNotice(t("cards.study.error"))} />
    </section>
  );
}

function NewPerDay({ value, onSaved }: { value: number; onSaved: () => void }) {
  const [n, setN] = useState(String(value));
  const [msg, setMsg] = useState<string | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    const r = await saveCardSettings({ newPerDay: Number(n) });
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

const serviceNames = (o: Overview) => [...new Set(o.exams.flatMap((e) => e.services.map((s) => s.name)))].sort((a, b) => a.localeCompare(b));

function Services({ names, excluded }: { names: string[]; excluded: string[] }) {
  const [off, setOff] = useState(() => new Set(excluded));
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const on = names.length - names.filter((n) => off.has(n)).length;
  const toggle = (name: string, include: boolean) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (include) next.delete(name);
      else next.add(name);
      return next;
    });
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await saveCardSettings({ excludedServices: names.filter((n) => off.has(n)) });
    setBusy(false);
    setMsg(isError(r) ? t("cards.study.error") : t("cards.settings.saved"));
  }
  return (
    <details className="rounded-2xl border border-border" data-testid="card-services">
      <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-2 px-4 font-medium">
        {t("cards.settings.services")}
        <span className="text-sm font-normal text-muted-foreground">{t("cards.settings.servicesCount", { on, total: names.length })}</span>
      </summary>
      <form onSubmit={save} className="space-y-3 px-4 pb-4">
        <fieldset className="space-y-3" aria-describedby="services-help">
          <legend className="sr-only">{t("cards.settings.services")}</legend>
          <p id="services-help" className="text-sm text-muted-foreground">
            {t("cards.settings.servicesHelp")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setOff(new Set())}>
              {t("cards.settings.all")}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setOff(new Set(names))}>
              {t("cards.settings.none")}
            </Button>
          </div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {names.map((name, i) => (
              <li key={name}>
                <label htmlFor={`svc-${i}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1">
                  <input id={`svc-${i}`} type="checkbox" checked={!off.has(name)} onChange={(e) => toggle(name, e.target.checked)} className="size-6 shrink-0 accent-primary" />
                  <span className="min-w-0">{name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Button type="submit" className="min-h-11" disabled={busy}>
          {t("cards.settings.saveServices")}
        </Button>
        <p role="status" className="text-sm">
          {msg}
        </p>
      </form>
    </details>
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
