import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, BlockTitle, Button, Navbar, Page } from "konsta/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { remainingSec } from "../lib/restTimer.ts";

export const Route = createFileRoute("/_app/thu-nghiem")({ component: GymTest });

// Gym test page (Part 0): run the 90 s rest timer on a real iPhone and read the diagnostics below.
// Lives under the `_app` layout, so it needs a login (Part 1 P1).

type AudioSessionLike = { type: string };
const audioSession = () =>
  (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;

const clock = () => new Date().toLocaleTimeString("vi-VN");
const errName = (err: unknown) => (err as { name?: string } | null)?.name ?? "lỗi";

function GymTest() {
  // restSec is captured at tap time, so the checkbox below only affects the next rest.
  const [run, setRun] = useState<{ startedAt: number; restSec: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shortRest, setShortRest] = useState(false);
  const [playback, setPlayback] = useState(false);
  const [wake, setWake] = useState("chưa xin");
  const [audioState, setAudioState] = useState("chưa tạo");
  const [sessionType, setSessionType] = useState(() => audioSession()?.type ?? "không hỗ trợ");
  const [online, setOnline] = useState(() => navigator.onLine);
  const [visEvents, setVisEvents] = useState(0);
  const [visState, setVisState] = useState(() => document.visibilityState);
  const [lastBeep, setLastBeep] = useState("chưa có");

  const ctxRef = useRef<AudioContext | null>(null);
  const lockRef = useRef<WakeLockSentinel | null>(null);
  const lockPendingRef = useRef(false);
  const unmountedRef = useRef(false);
  const beepedRef = useRef(true);
  const startedRef = useRef(false);

  const restSec = run?.restSec ?? (shortRest ? 10 : 90);
  const left = run === null ? restSec : remainingSec(run.startedAt, restSec, now);
  const resting = run !== null && left > 0;

  const requestWakeLock = useCallback(async () => {
    if (!("wakeLock" in navigator)) return setWake("không hỗ trợ");
    // One request at a time: two in flight would both pass the check and leak a lock.
    if (lockRef.current || lockPendingRef.current) return;
    lockPendingRef.current = true;
    try {
      const lock = await navigator.wakeLock.request("screen");
      if (unmountedRef.current) return void lock.release();
      lockRef.current = lock;
      setWake("đang giữ sáng");
      lock.addEventListener("release", () => {
        // An old sentinel must not clear a newer lock.
        if (lockRef.current !== lock) return;
        lockRef.current = null;
        setWake("đã nhả (hệ thống nhả hoặc ẩn trang)");
      });
    } catch (err) {
      setWake(`bị từ chối: ${errName(err)}`);
    } finally {
      lockPendingRef.current = false;
    }
  }, []);

  // Create or resume the shared context. Only works inside a gesture (tap, pointerup or touchend) on iOS.
  const unlockAudio = useCallback(async () => {
    if (typeof AudioContext === "undefined") return setAudioState("không hỗ trợ");
    if (!ctxRef.current) {
      try {
        const created = new AudioContext();
        created.addEventListener("statechange", () => setAudioState(created.state));
        ctxRef.current = created;
      } catch (err) {
        return setAudioState(`lỗi tạo: ${errName(err)}`);
      }
    }
    const ctx = ctxRef.current;
    try {
      await ctx.resume();
    } catch {}
    setAudioState(ctx.state);
  }, []);

  function play(ctx: AudioContext, how: string) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
    setLastBeep(`${clock()}: đã phát (${how}). Có nghe thấy không?`);
  }

  function beep() {
    const ctx = ctxRef.current;
    if (!ctx) return setLastBeep(`${clock()}: KHÔNG phát, chưa có AudioContext`);
    if (ctx.state === "running") return play(ctx, "AudioContext = running");
    // Not a gesture, so this may be refused. Try anyway and report what really happened.
    setLastBeep(`${clock()}: AudioContext = ${ctx.state}, đang thử resume ngoài chạm...`);
    ctx.resume().then(
      () =>
        ctx.state === "running"
          ? play(ctx, "resume ngoài chạm: OK")
          : setLastBeep(`${clock()}: KHÔNG phát, resume ngoài chạm thất bại, state = ${ctx.state}`),
      (err) =>
        setLastBeep(
          `${clock()}: KHÔNG phát, resume ngoài chạm lỗi ${errName(err)}, state = ${ctx.state}`,
        ),
    );
  }

  function startRest() {
    const t = Date.now();
    beepedRef.current = false;
    startedRef.current = true;
    setNow(t);
    // Read the checkbox, not the render-scope restSec (frozen to the previous run once one exists).
    setRun({ startedAt: t, restSec: shortRest ? 10 : 90 });
    // Both start inside the tap and do not wait for each other (a resume() can hang while interrupted).
    void unlockAudio();
    void requestWakeLock();
  }

  // Redraw from timestamps; the interval only drives the repaint, never the value.
  useEffect(() => {
    if (!resting) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [resting]);

  useEffect(() => {
    if (run !== null && left === 0 && !beepedRef.current) {
      beepedRef.current = true;
      beep();
    }
  });

  useEffect(() => {
    unmountedRef.current = false;
    const onVisibility = () => {
      setVisEvents((n) => n + 1);
      setVisState(document.visibilityState);
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      if (ctxRef.current) setAudioState(ctxRef.current.state);
      // iOS releases the wake lock when the page is hidden; ask again when it is shown.
      if (startedRef.current && !lockRef.current) void requestWakeLock();
    };
    // After a lock/unlock the context is suspended or interrupted: any touch re-arms it without
    // touching the timer. On touch screens only pointerup/touchend count as user activation
    // (pointerdown does for mouse only); resume() is idempotent, so listening to both is safe.
    const rearm = () => {
      if (ctxRef.current && ctxRef.current.state !== "running") void unlockAudio();
    };
    const sync = () => setOnline(navigator.onLine);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("pointerup", rearm);
    document.addEventListener("touchend", rearm);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      unmountedRef.current = true;
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("pointerup", rearm);
      document.removeEventListener("touchend", rearm);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      void lockRef.current?.release();
      void ctxRef.current?.close();
    };
  }, [requestWakeLock, unlockAudio]);

  function onPlayback(on: boolean) {
    setPlayback(on);
    const session = audioSession();
    if (session) {
      session.type = on ? "playback" : "auto";
      setSessionType(session.type);
    }
  }

  const rows: [string, string][] = [
    ["Giữ sáng màn hình", wake],
    ["AudioContext", audioState],
    ["audioSession.type", sessionType],
    ["Mạng", online ? "online" : "offline"],
    ["Trang", `${visState}, ${visEvents} lần đổi hiển thị`],
    ["Bíp gần nhất", lastBeep],
  ];

  return (
    <Page>
      <Navbar title={<h1>Thử nghiệm đồng hồ nghỉ</h1>} />
      <Block strong inset className="text-center">
        <p className="text-sm opacity-70">Nghỉ {restSec} giây</p>
        <p role="timer" className="text-7xl font-semibold tabular-nums">
          {left}
          <span className="text-xl font-normal"> giây</span>
        </p>
        <p className="text-sm" aria-live="polite">
          {run === null ? "Chưa bắt đầu" : resting ? "Đang nghỉ" : "Hết giờ nghỉ"}
        </p>
      </Block>
      <Block className="space-y-3">
        <Button large onClick={startRest}>
          {run === null ? "Bắt đầu" : "Xong hiệp"}
        </Button>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={playback}
            disabled={!audioSession()}
            onChange={(e) => onPlayback(e.target.checked)}
          />
          Đặt audioSession = playback (có thể làm nhạc đang phát bị dừng)
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={shortRest}
            onChange={(e) => setShortRest(e.target.checked)}
          />
          Nghỉ ngắn 10 giây (chỉ để thử bíp nhanh, áp dụng từ lần nghỉ sau)
        </label>
      </Block>
      <BlockTitle>Chẩn đoán</BlockTitle>
      <Block strong inset>
        <dl className="space-y-2 text-sm">
          {rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4">
              <dt className="opacity-70">{name}</dt>
              <dd className="text-right font-medium" data-testid={name}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </Block>
      <Block>
        <Link to="/" className="block py-2 text-center text-accent underline">
          Về màn Hôm nay
        </Link>
      </Block>
    </Page>
  );
}
