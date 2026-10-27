import { createFileRoute } from "@tanstack/react-router";
import { Block, BlockTitle, Button, Navbar, Page } from "konsta/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { remainingSec } from "../lib/restTimer.ts";

export const Route = createFileRoute("/thu-nghiem")({ component: GymTest });

// Gym test page (Part 0): run the 90 s rest timer on a real iPhone and read the diagnostics below.
// No login required on purpose, so it can be opened before onboarding.

type AudioSessionLike = { type: string };
const audioSession = () =>
  (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;

const clock = () => new Date().toLocaleTimeString("vi-VN");

function GymTest() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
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
  const beepedRef = useRef(true);
  const startedRef = useRef(false);

  const restSec = shortRest ? 10 : 90;
  const left = startedAt === null ? restSec : remainingSec(startedAt, restSec, now);
  const resting = startedAt !== null && left > 0;

  const requestWakeLock = useCallback(async () => {
    if (!("wakeLock" in navigator)) return setWake("không hỗ trợ");
    if (lockRef.current) return; // already held: a second request would leak the first lock
    try {
      const lock = await navigator.wakeLock.request("screen");
      lockRef.current = lock;
      setWake("đang giữ sáng");
      lock.addEventListener("release", () => {
        lockRef.current = null;
        setWake("đã nhả (hệ thống nhả hoặc ẩn trang)");
      });
    } catch (err) {
      setWake(`bị từ chối: ${(err as { name?: string })?.name ?? "lỗi"}`);
    }
  }, []);

  // Must run inside a tap handler: a context created or resumed anywhere else stays suspended on iOS.
  async function unlockAudio() {
    if (typeof AudioContext === "undefined") return setAudioState("không hỗ trợ");
    ctxRef.current ??= new AudioContext();
    const ctx = ctxRef.current;
    try {
      await ctx.resume();
    } catch {}
    setAudioState(ctx.state);
  }

  function beep() {
    const ctx = ctxRef.current;
    if (!ctx) return setLastBeep(`${clock()}: chưa có AudioContext`);
    if (ctx.state !== "running") {
      setAudioState(ctx.state);
      return setLastBeep(`${clock()}: KHÔNG phát, AudioContext = ${ctx.state}`);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
    setLastBeep(`${clock()}: đã phát (AudioContext = running). Có nghe thấy không?`);
  }

  async function startRest() {
    beepedRef.current = false;
    startedRef.current = true;
    setNow(Date.now());
    setStartedAt(Date.now());
    await unlockAudio();
    await requestWakeLock();
  }

  // Redraw from timestamps; the interval only drives the repaint, never the value.
  useEffect(() => {
    if (!resting) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [resting]);

  useEffect(() => {
    if (startedAt !== null && left === 0 && !beepedRef.current) {
      beepedRef.current = true;
      beep();
    }
  });

  useEffect(() => {
    const onVisibility = () => {
      setVisEvents((n) => n + 1);
      setVisState(document.visibilityState);
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      if (ctxRef.current) setAudioState(ctxRef.current.state);
      // iOS releases the wake lock when the page is hidden; ask again when it is shown.
      if (startedRef.current && !lockRef.current) void requestWakeLock();
    };
    const sync = () => setOnline(navigator.onLine);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      void lockRef.current?.release();
      void ctxRef.current?.close();
    };
  }, [requestWakeLock]);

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
        <p
          role="timer"
          aria-label="Thời gian nghỉ còn lại"
          className="text-7xl font-semibold tabular-nums"
        >
          {left}
        </p>
        <p className="text-sm" aria-live="polite">
          {startedAt === null ? "Chưa bắt đầu" : resting ? "Đang nghỉ" : "Hết giờ nghỉ"}
        </p>
      </Block>
      <Block className="space-y-3">
        {startedAt === null ? (
          <Button large onClick={startRest}>
            Bắt đầu
          </Button>
        ) : (
          <Button large onClick={startRest}>
            Xong hiệp
          </Button>
        )}
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={playback}
            onChange={(e) => onPlayback(e.target.checked)}
          />
          Đặt audioSession = playback (có thể làm nhạc đang phát bị dừng)
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={shortRest}
            disabled={resting}
            onChange={(e) => setShortRest(e.target.checked)}
          />
          Nghỉ ngắn 10 giây (chỉ để thử bíp nhanh)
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
    </Page>
  );
}
