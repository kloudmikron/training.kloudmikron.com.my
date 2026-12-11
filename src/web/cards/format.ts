import type { Overview } from "../api.ts";
import { t } from "../i18n/index.ts";

/** "8 d", "10 min": the wait until a card comes back. */
export function interval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return t("cards.time.min", { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t("cards.time.hour", { n: h });
  const d = Math.round(h / 24);
  if (d < 30) return t("cards.time.day", { n: d });
  if (d < 365) return t("cards.time.month", { n: Math.round(d / 30) });
  return t("cards.time.year", { n: Math.round((d / 365) * 10) / 10 });
}

/** Human name for a deck id: "SAA-C03", "SAA-C03/d1" or "SAA-C03/s/Amazon S3". */
export function deckName(deck: string, data: Overview | null): string {
  const [code, kind, ...rest] = deck.split("/");
  const exam = data?.exams.find((e) => e.code === code);
  if (kind === undefined) return t("cards.decks.all", { exam: code ?? deck });
  if (kind === "s") return `${code} · ${rest.join("/")}`;
  const domain = exam?.domains.find((d) => d.id === kind);
  return domain ? `${code} · ${domain.name}` : deck;
}
