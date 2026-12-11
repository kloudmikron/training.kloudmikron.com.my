import en from "./en.json";

type Node = string | Node[] | Dict;
type Dict = { [k: string]: Node };
const dicts: Record<string, Dict> = { en };
let current: Dict = en;

export function setLocale(locale: string) {
  current = dicts[locale] ?? en;
}

/** t("signIn.codeSent", { email }) — dotted key, {name} placeholders. Missing keys show the key. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  let node: Node | undefined = current;
  for (const part of key.split(".")) node = typeof node === "object" && !Array.isArray(node) ? node[part] : undefined;
  const text = typeof node === "string" ? node : key;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

/** Structured copy (arrays, objects) such as the legal pages; falls back to English. */
export function raw<T>(key: string): T {
  const get = (root: Dict) => key.split(".").reduce<unknown>((n, part) => (n && typeof n === "object" ? (n as Dict)[part] : undefined), root);
  return (get(current) ?? get(en)) as T;
}
