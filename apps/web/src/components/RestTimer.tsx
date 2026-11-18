import { useEffect, useRef, useState } from "react";
import { beep, buzz } from "../lib/beep.ts";
import { t } from "../lib/i18n.ts";
import { armRestPush } from "../lib/restPush.ts";
import { mmss, remainingSec } from "../lib/restTimer.ts";

/**
 * "Nghỉ 1:30" (as the standalone timer shows it) from timestamps only; the interval just repaints.
 * At 0 it says "Hết giờ nghỉ" and stays so until the next set starts a new rest: the phone may be
 * on the floor or silent, and iOS may refuse the sound, so the bar itself is the signal. The beep
 * and the buzz come once, only when the rest reaches 0 during this mount (a rest that ran out
 * while the app was closed stays quiet). Mount it with key={startedAt} so each rest starts fresh.
 * A locked phone gets the end as a push instead (lib/restPush.ts), taken back when this unmounts:
 * the rest was skipped, or the next set began.
 */
export function RestTimer({
  sessionId,
  startedAt,
  restSec,
  onSkip,
}: {
  sessionId: string;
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

  useEffect(
    () => armRestPush(sessionId, startedAt + restSec * 1000),
    [sessionId, startedAt, restSec],
  );

  useEffect(() => {
    if (over) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [over]);

  useEffect(() => {
    if (over && !beepedRef.current) {
      beepedRef.current = true;
      void beep();
      buzz();
    }
  }, [over]);

  if (over)
    return (
      // A filled pill in the text colour: read at a glance, and not by colour alone.
      <p
        role="status"
        className="inline-flex h-9 items-center rounded-full bg-text px-4 t-head text-bg"
      >
        {t("Hết giờ nghỉ")}
      </p>
    );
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
