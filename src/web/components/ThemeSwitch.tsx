import { t } from "../i18n/index.ts";
import { type Theme, useTheme } from "../theme.ts";

const OPTIONS: Theme[] = ["system", "light", "dark"];

const ICONS: Record<Theme, string> = {
  system: "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 15h8m-4-3v3",
  light: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  dark: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
};

/**
 * Icon-only segmented radio group. Native radios keep arrow-key and screen-reader
 * behaviour; each option keeps its text name for assistive tech and a tooltip.
 */
export function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <fieldset>
      <legend className="sr-only">{t("theme.label")}</legend>
      <div className="inline-flex rounded-full border border-input bg-card p-1">
        {OPTIONS.map((o) => (
          <label
            key={o}
            title={t(`theme.${o}`)}
            className="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
          >
            <input type="radio" name="theme" value={o} checked={theme === o} onChange={() => setTheme(o)} aria-label={t(`theme.${o}`)} className="sr-only" />
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-[1.75]" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICONS[o]} />
            </svg>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
