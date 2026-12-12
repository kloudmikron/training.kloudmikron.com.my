import { Fragment } from "react";

/** The operator's brand word. Always lowercase, always set in the monospace font. */
export const BRAND = "kloudmikron";

// Whole word only: leaves addresses such as privacy@kloudmikron.com.my alone.
const WORD = /(?<![\w@.])kloudmikron(?![\w.@-]*\.[a-z])/g;

/** Renders text with every standalone "kloudmikron" in the monospace brand style. */
export function WithBrand({ text }: { text: string }) {
  const parts = text.split(WORD);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="font-mono" data-brand="">{BRAND}</span>}
          {p}
        </Fragment>
      ))}
    </>
  );
}
