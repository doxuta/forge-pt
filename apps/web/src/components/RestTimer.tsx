import { Button } from "konsta/react";
import { useEffect, useRef, useState } from "react";
import { beep } from "../lib/beep.ts";
import { remainingSec } from "../lib/restTimer.ts";

const two = (n: number) => String(n).padStart(2, "0");

/**
 * "Nghỉ mm:ss" from timestamps only; the interval just repaints. Beeps once when the rest reaches 0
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
    <div ref={boxRef} tabIndex={-1} className="flex items-center gap-3 outline-none">
      <p
        role="timer"
        className="flex-1 font-rounded text-[34px] leading-10 font-bold text-workout tabular-nums"
      >
        {`Nghỉ ${two(Math.floor(left / 60))}:${two(left % 60)}`}
      </p>
      <Button rounded clear inline className="min-h-11" onClick={onSkip}>
        Bỏ qua nghỉ
      </Button>
    </div>
  );
}
