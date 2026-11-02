import { useEffect, useRef, useState } from "react";

const COUNT_MS = 600;

/** Reduce Motion is on, or the page cannot ask (tests, very old engines): figures show at once. */
const reduced = () =>
  typeof window.matchMedia !== "function" ||
  typeof requestAnimationFrame !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * `to`, counted up once from 0 as Fitness's workout summary does: whole numbers easing out over
 * `ms`, landing exactly on `to`. Should `to` change later, it counts on from the figure on screen,
 * never from 0 again. Under Reduce Motion the final value at once. Format it with numberVi.
 */
export function useCountUp(to: number, ms = COUNT_MS): number {
  const [value, setValue] = useState(() => (reduced() ? to : 0));
  // The figure on screen, kept outside render so a re-run (StrictMode, a new `to`) starts from it.
  const onScreen = useRef(value);
  useEffect(() => {
    const show = (v: number) => {
      onScreen.current = v;
      setValue(v);
    };
    const from = onScreen.current;
    if (reduced() || from === to) {
      show(to);
      return;
    }
    let start: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min((now - start) / ms, 1);
      if (t >= 1) return show(to);
      show(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return value;
}
