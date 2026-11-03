import { useEffect, useRef, useState } from "react";
import { beep } from "../lib/beep.ts";
import { t } from "../lib/i18n.ts";
import { mmss, remainingSec } from "../lib/restTimer.ts";

/**
 * "Nghỉ 1:30" (as the standalone timer shows it) from timestamps only; the interval just repaints. Beeps once when the rest reaches 0
 * during this mount (a rest that ran out while the app was closed stays quiet), then hides.
 * Mount it with key={startedAt} so each rest starts fresh.
 */
export function RestTimer({
  startedAt,
  restSec,
  onSkip,
}: {
  startedAt: number;
  restSec: number;
  onSkip: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const left = remainingSec(startedAt, restSec, now);
  const over = left === 0;
  const beepedRef = useRef(over);
  const boxRef = useRef<HTMLDivElement>(null);

  // The "Xong hiệp" button that started this rest is gone once the set is logged: keep keyboard
  // and screen reader focus on the page by moving it here, not back to the top.
  useEffect(() => {
    if (!beepedRef.current) boxRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (over) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [over]);

  useEffect(() => {
    if (over && !beepedRef.current) {
      beepedRef.current = true;
      void beep();
    }
  }, [over]);

  if (over) return null;
  return (
    <div ref={boxRef} tabIndex={-1} className="flex min-w-0 items-center gap-3 outline-none">
      <p role="timer" className="t-head num">
        {t("Nghỉ {time}", { time: mmss(left) })}
      </p>
      <button
        type="button"
        aria-label={t("Bỏ qua nghỉ")}
        className="press-dim min-h-11 px-1 t-body text-ink"
        onClick={onSkip}
      >
        {t("Bỏ qua")}
      </button>
    </div>
  );
}
