/** Shape of the published card bundle shared by the Worker and the web app. */
export type CardType = "basic" | "cloze" | "scenario";

export interface BundleCard {
  id: string;
  exam: string;
  domain: string;
  services: string[];
  type: CardType;
  front: string;
  back: string;
  hint: string | null;
  sources: string[];
  /** Other ways besides `back`, simplest first (scenario cards). */
  alternatives?: { answer: string; note: string; source: string }[];
}

export interface BundleExam {
  code: string;
  name: string;
  domains: { id: string; name: string }[];
}

export interface CardBundle {
  exams: BundleExam[];
  cards: BundleCard[];
}

/** A deck is the whole exam, one domain, or one service: "SAA-C03", "SAA-C03/d1", "SAA-C03/s/Amazon S3". */
export function inDeck(card: BundleCard, deck: string): boolean {
  const [exam, kind, ...rest] = deck.split("/");
  if (card.exam !== exam) return false;
  if (kind === undefined) return true;
  if (kind === "s") return card.services.includes(rest.join("/"));
  return card.domain === kind && rest.length === 0;
}

/** Cloze front with every {{cN::answer}} hidden, or shown when revealed. */
export function clozeParts(text: string): { text: string; answer: boolean }[] {
  const out: { text: string; answer: boolean }[] = [];
  const re = /\{\{c\d+::([^}]+?)\}\}/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), answer: false });
    out.push({ text: m[1]!, answer: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), answer: false });
  return out;
}
