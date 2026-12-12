import { type RefObject, useLayoutEffect, useState } from "react";

/** Largest and smallest text scale (rem) for card text. 0.7 keeps the card front at 14 px or more. */
export const FIT_MAX = 1;
export const FIT_MIN = 0.7;
const STEP = 0.05;

/**
 * Shrinks the font scale of `box` until its content fits without scrolling.
 * Returns the scale to use as the box's font size in rem; text inside sizes in em.
 * If it still overflows at FIT_MIN the box scrolls on its own (never clipped).
 */
export function useFitText(box: RefObject<HTMLElement | null>, deps: unknown[]): number {
  const [scale, setScale] = useState(FIT_MAX);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      let s = FIT_MAX;
      el.style.fontSize = `${s}rem`;
      while (el.scrollHeight > el.clientHeight + 1 && s > FIT_MIN) {
        s = Math.max(FIT_MIN, +(s - STEP).toFixed(2));
        el.style.fontSize = `${s}rem`;
      }
      setScale(s);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, deps);

  return scale;
}
