import en from "./en.json";

type Dict = { [k: string]: string | Dict };
const dicts: Record<string, Dict> = { en };
let current: Dict = en;

export function setLocale(locale: string) {
  current = dicts[locale] ?? en;
}

/** t("signIn.codeSent", { email }) — dotted key, {name} placeholders. Missing keys show the key. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  let node: string | Dict | undefined = current;
  for (const part of key.split(".")) node = typeof node === "object" ? node[part] : undefined;
  const text = typeof node === "string" ? node : key;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}
