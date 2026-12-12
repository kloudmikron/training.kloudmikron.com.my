import { t } from "../i18n/index.ts";
import { type Theme, useTheme } from "../theme.ts";

const OPTIONS: Theme[] = ["system", "light", "dark"];

/** Segmented radio group: native radios keep arrow-key and screen-reader behaviour. */
export function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <fieldset className="flex flex-wrap items-center gap-3">
      <legend className="float-left mr-1 text-sm">{t("theme.label")}</legend>
      <div className="inline-flex rounded-full border border-input bg-card p-1">
        {OPTIONS.map((o) => (
          <label
            key={o}
            className="relative inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-sm text-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
          >
            <input type="radio" name="theme" value={o} checked={theme === o} onChange={() => setTheme(o)} className="sr-only" />
            {t(`theme.${o}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
