import { useEffect, useState, type MouseEvent } from "react";

/** A tiny History API router: the app has only a few paths, so no router dependency. */
export const PATHS = { home: "/", study: "/study", exams: "/exams", account: "/account", privacy: "/privacy", terms: "/terms", about: "/about" } as const;

let inApp = false;
/** True once the user has moved between pages inside the app (not on first load). */
export const navigatedInApp = () => inApp;

export function navigate(to: string) {
  inApp = true;
  if (to === window.location.pathname) return;
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return path;
}

/** Plain left clicks stay in the app; modified clicks (new tab etc.) work as normal links. */
export function linkClick(to: string) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
}
