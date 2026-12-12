import { useSyncExternalStore } from "react";

/**
 * Installing the app to the home screen (decision 0020). No service worker yet: offline use comes later.
 * Chromium browsers (Chrome, Edge, Brave, Samsung Internet) fire `beforeinstallprompt`, which we keep
 * and replay from the "Install app" button. iPhone and iPad Safari never fire it, so we show the
 * Share → Add to Home Screen steps instead. Nothing here is stored or sent anywhere.
 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallState = "installed" | "available" | "ios" | "unavailable";

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): boolean {
  // iPadOS 13+ reports itself as a Mac; touch support gives it away.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

/** Starts listening. Called once from main.tsx, before React renders, so an early event isn't missed. */
export function initInstall() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we offer it from the Account screen instead of the browser's mini-bar
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export function installState(): InstallState {
  if (installed || isStandalone()) return "installed";
  if (deferred) return "available";
  if (isIOS()) return "ios";
  return "unavailable";
}

/** Shows the browser's own install dialog. Returns true if the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null; // a prompt event can only be used once
  await e.prompt();
  const { outcome } = await e.userChoice;
  emit();
  return outcome === "accepted";
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, installState, () => "unavailable");
}
