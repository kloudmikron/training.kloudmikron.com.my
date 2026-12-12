import { useEffect, useRef } from "react";
import { raw, t } from "../i18n/index.ts";
import { linkClick, navigatedInApp, PATHS } from "../router.ts";
import { WithBrand } from "./Brand.tsx";

type Section = { heading: string; body: string[] };
type Doc = { title: string; intro: string; sections: Section[] };

/** Date the current privacy policy and terms took effect. */
export const LEGAL_UPDATED = "11 December 2026";

export function LegalPage({ doc }: { doc: "privacy" | "terms" }) {
  const content = raw<Doc>(`legal.${doc}`);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${content.title} · ${t("app.name")}`;
    // Arriving from an in-app link: move focus to the new page's heading.
    if (navigatedInApp()) heading.current?.focus();
    return () => {
      document.title = t("app.name");
    };
  }, [content.title]);

  return (
    <article className="space-y-6">
      <header className="space-y-1">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {content.title}
        </h1>
        <p className="text-sm text-muted-foreground">{t("legal.updated", { date: LEGAL_UPDATED })}</p>
      </header>
      <p>
        <WithBrand text={content.intro} />
      </p>
      {content.sections.map((s) => (
        <section key={s.heading} className="space-y-2">
          <h2 className="text-lg font-semibold">{s.heading}</h2>
          {s.body.map((p) => (
            <p key={p}>
              <WithBrand text={p} />
            </p>
          ))}
        </section>
      ))}
      <p>
        <a href={PATHS.home} onClick={linkClick(PATHS.home)} className="underline underline-offset-4">
          {t("legal.back")}
        </a>
      </p>
    </article>
  );
}

/** The full independence disclaimer and practice notice; the footer links here (hard rules 2 and 3). */
export function AboutPage() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${t("legal.about.title")} · ${t("app.name")}`;
    if (navigatedInApp()) heading.current?.focus();
    return () => {
      document.title = t("app.name");
    };
  }, []);
  return (
    <article className="space-y-6">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {t("legal.about.heading")}
      </h1>
      <p data-testid="disclaimer">{t("legal.disclaimer")}</p>
      <p>{t("legal.noGuarantee")}</p>
      <p>{t("legal.originalContent")}</p>
      <p>
        <a href={PATHS.home} onClick={linkClick(PATHS.home)} className="underline underline-offset-4">
          {t("legal.back")}
        </a>
      </p>
    </article>
  );
}
