import { createFileRoute } from "@tanstack/react-router";
import { Block, Button } from "konsta/react";
import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon } from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { Panel } from "../components/ui.tsx";
import {
  type AudioStatus,
  type BeepResult,
  beep,
  closeAudio,
  installAudioRearm,
  onAudioState,
  unlockAudio,
} from "../lib/beep.ts";
import { useOnline } from "../lib/online.ts";
import { remainingSec } from "../lib/restTimer.ts";
import { requestWakeLock, type WakeState } from "../lib/wakeLock.ts";

// Rest timer, reached from Hôm nay and Cài đặt. The diagnostics are for the gym test
// (docs/ops/gym-test.md) on a real iPhone only, so they show behind ?chan-doan=1 and never on the
// owner's own timer. Lives under the `_app` layout, so it needs a login.
export const Route = createFileRoute("/_app/thu-nghiem")({
  component: GymTest,
  validateSearch: (search: Record<string, unknown>): { "chan-doan"?: 1 } =>
    String(search["chan-doan"]) === "1" ? { "chan-doan": 1 } : {},
});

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

// Vietnamese first; the raw state stays in brackets, as docs/ops/gym-test.md names it.
const AUDIO_STATE: Record<string, string> = {
  running: "đang chạy",
  suspended: "tạm dừng",
  interrupted: "bị ngắt",
  closed: "đã đóng",
};
const audioText = (s: AudioStatus) =>
  s === "unsupported"
    ? "không hỗ trợ"
    : s.startsWith("error:")
      ? `lỗi tạo: ${s.slice(6)}`
      : `${AUDIO_STATE[s] ?? s} (${s})`;

const SESSION_TYPE: Record<string, string> = { auto: "tự động", playback: "phát nhạc" };
const sessionText = (t: string) => (SESSION_TYPE[t] ? `${SESSION_TYPE[t]} (${t})` : t);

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

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** The rest as a workout-colour ring that drains, with "Nghỉ 1:30" in the middle. */
function RestRing({ left, total }: { left: number; total: number }) {
  // pathLength 100: the arc left is the share of the rest still to go.
  const share = total > 0 ? Math.round((left / total) * 1000) / 10 : 0;
  return (
    <div className="relative mx-auto size-56">
      <svg viewBox="0 0 120 120" aria-hidden="true" className="size-full -rotate-90">
        <circle
          cx={60}
          cy={60}
          r={52}
          fill="none"
          strokeWidth={12}
          className="stroke-workout/18 dark:stroke-workout/28"
        />
        {share > 0 && (
          <circle
            cx={60}
            cy={60}
            r={52}
            fill="none"
            strokeWidth={12}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={Math.round((100 - share) * 10) / 10}
            className="stroke-workout motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300 motion-safe:ease-linear"
          />
        )}
      </svg>
      <p
        role="timer"
        className="absolute inset-0 flex items-center justify-center font-rounded text-[44px] leading-[48px] font-bold text-workout tabular-nums"
      >
        {`Nghỉ ${mmss(left)}`}
      </p>
    </div>
  );
}

function GymTest() {
  const diagnostics = Route.useSearch()["chan-doan"] === 1;
  // restSec is captured at tap time, so the checkbox below only affects the next rest.
  const [run, setRun] = useState<{ startedAt: number; restSec: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shortRest, setShortRest] = useState(false);
  const [playback, setPlayback] = useState(false);
  const [wake, setWake] = useState("chưa xin");
  const [audioState, setAudioState] = useState("chưa tạo");
  const [sessionType, setSessionType] = useState(() => {
    const type = audioSession()?.type;
    return type ? sessionText(type) : "không hỗ trợ";
  });
  const online = useOnline();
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
    const offAudio = onAudioState((s) => setAudioState(audioText(s)));
    const offRearm = installAudioRearm();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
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
      setSessionType(sessionText(session.type));
    }
  }

  // [test id, label, value]
  const rows: [string, string, string][] = [
    ["Giữ sáng màn hình", "Giữ sáng màn hình", wake],
    ["AudioContext", "Âm thanh (AudioContext)", audioState],
    ["audioSession.type", "Kiểu âm thanh (audioSession)", sessionType],
    ["Mạng", "Mạng", online ? "đang có mạng" : "mất mạng"],
    [
      "Trang",
      "Trang",
      `${visState === "visible" ? "đang hiện" : "đang ẩn"}, ${visEvents} lần đổi hiển thị`,
    ],
    ["Bíp gần nhất", "Bíp gần nhất", lastBeep],
  ];

  return (
    <TabPage title="Đồng hồ nghỉ" lead="Bấm khi xong một hiệp. Hết giờ nghỉ sẽ có tiếng bíp.">
      <Panel className="text-center">
        <RestRing left={left} total={restSec} />
        <p className="mt-2 text-[15px]" aria-live="polite">
          {run === null ? "Chưa bắt đầu" : resting ? "Đang nghỉ" : "Hết giờ nghỉ"}
        </p>
      </Panel>
      <Block>
        <Button large rounded onClick={startRest}>
          {run === null ? "Bắt đầu" : "Xong hiệp"}
        </Button>
      </Block>
      {/* Only with ?chan-doan=1, and closed even then: only the gym test reads these. */}
      {diagnostics && (
        <details className="group mx-safe-4 rounded-[20px] bg-card px-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
            Chẩn đoán (cho bài thử ở phòng gym)
            <ChevronLeftIcon className="size-4 shrink-0 -rotate-90 text-text-2/60 transition-transform group-open:rotate-90" />
          </summary>
          <div className="space-y-3 border-t border-separator py-3 text-[15px]">
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-brand-primary"
                checked={playback}
                disabled={!audioSession()}
                onChange={(e) => onPlayback(e.target.checked)}
              />
              Đặt audioSession = playback (có thể làm nhạc đang phát bị dừng)
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-brand-primary"
                checked={shortRest}
                onChange={(e) => setShortRest(e.target.checked)}
              />
              Nghỉ ngắn 10 giây (chỉ để thử bíp nhanh, áp dụng từ lần nghỉ sau)
            </label>
            <dl className="space-y-2 text-[15px]">
              {rows.map(([id, label, value]) => (
                <div key={id} className="flex justify-between gap-4">
                  <dt className="text-text-2">{label}</dt>
                  <dd className="text-right font-medium" data-testid={id}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </details>
      )}
    </TabPage>
  );
}
