import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, BlockTitle, Button, Navbar, Page } from "konsta/react";
import { useEffect, useRef, useState } from "react";
import {
  type AudioStatus,
  type BeepResult,
  beep,
  closeAudio,
  installAudioRearm,
  onAudioState,
  unlockAudio,
} from "../lib/beep.ts";
import { remainingSec } from "../lib/restTimer.ts";
import { requestWakeLock, type WakeState } from "../lib/wakeLock.ts";

export const Route = createFileRoute("/_app/thu-nghiem")({ component: GymTest });

// Gym test page (Part 0): run the 90 s rest timer on a real iPhone and read the diagnostics below.
// Lives under the `_app` layout, so it needs a login (Part 1 P1).

type AudioSessionLike = { type: string };
const audioSession = () =>
  (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;

const clock = () => new Date().toLocaleTimeString("vi-VN");

const wakeText = (s: WakeState) =>
  s === "held"
    ? "đang giữ sáng"
    : s === "released"
      ? "đã nhả (hệ thống nhả hoặc ẩn trang)"
      : s === "unsupported"
        ? "không hỗ trợ"
        : `bị từ chối: ${s.slice("refused:".length)}`;

const audioText = (s: AudioStatus) =>
  s === "unsupported" ? "không hỗ trợ" : s.startsWith("error:") ? `lỗi tạo: ${s.slice(6)}` : s;

const beepText = (r: BeepResult) =>
  r === "played"
    ? "đã phát (AudioContext = running). Có nghe thấy không?"
    : r === "played_after_resume"
      ? "đã phát (resume ngoài chạm: OK). Có nghe thấy không?"
      : r === "no_context"
        ? "KHÔNG phát, chưa có AudioContext"
        : r.startsWith("not_played:")
          ? `KHÔNG phát, resume ngoài chạm thất bại, state = ${r.slice("not_played:".length)}`
          : `KHÔNG phát, resume ngoài chạm lỗi ${r.slice("resume_error:".length)}`;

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

  const releaseRef = useRef<Promise<() => void> | null>(null);
  const beepedRef = useRef(true);

  const restSec = run?.restSec ?? (shortRest ? 10 : 90);
  const left = run === null ? restSec : remainingSec(run.startedAt, restSec, now);
  const resting = run !== null && left > 0;

  function startRest() {
    const t = Date.now();
    beepedRef.current = false;
    setNow(t);
    // Read the checkbox, not the render-scope restSec (frozen to the previous run once one exists).
    setRun({ startedAt: t, restSec: shortRest ? 10 : 90 });
    // Both start inside the tap and do not wait for each other (a resume() can hang while interrupted).
    void unlockAudio().then((s) => setAudioState(audioText(s)));
    // Any returned release frees the one shared lock, so keeping the latest is enough.
    releaseRef.current = requestWakeLock((s) => setWake(wakeText(s)));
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
      void beep().then((r) => setLastBeep(`${clock()}: ${beepText(r)}`));
    }
  });

  useEffect(() => {
    const onVisibility = () => {
      setVisEvents((n) => n + 1);
      setVisState(document.visibilityState);
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const sync = () => setOnline(navigator.onLine);
    const offAudio = onAudioState((s) => setAudioState(audioText(s)));
    const offRearm = installAudioRearm();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      offAudio();
      offRearm();
      void releaseRef.current?.then((release) => release());
      void closeAudio();
    };
  }, []);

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
