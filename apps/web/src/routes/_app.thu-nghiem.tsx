import { createFileRoute } from "@tanstack/react-router";
import { Button } from "konsta/react";
import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon } from "../components/icons.tsx";
import { RestRing } from "../components/RestRing.tsx";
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
import { locale, t } from "../lib/i18n.ts";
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

const clock = () => new Date().toLocaleTimeString(locale());

const wakeText = (s: WakeState) =>
  s === "held"
    ? t("đang giữ sáng")
    : s === "released"
      ? t("đã nhả (hệ thống nhả hoặc ẩn trang)")
      : s === "unsupported"
        ? t("không hỗ trợ")
        : t("bị từ chối: {reason}", { reason: s.slice("refused:".length) });

// Vietnamese first (keys for t()); the raw state stays in brackets, as docs/ops/gym-test.md names it.
const AUDIO_STATE: Record<string, string> = {
  running: "đang chạy",
  suspended: "tạm dừng",
  interrupted: "bị ngắt",
  closed: "đã đóng",
};
const audioText = (s: AudioStatus) => {
  if (s === "unsupported") return t("không hỗ trợ");
  if (s.startsWith("error:")) return t("lỗi tạo: {error}", { error: s.slice(6) });
  const word = AUDIO_STATE[s];
  return word ? `${t(word)} (${s})` : s;
};

const SESSION_TYPE: Record<string, string> = { auto: "tự động", playback: "phát nhạc" };
const sessionText = (type: string) => {
  const word = SESSION_TYPE[type];
  return word ? `${t(word)} (${type})` : type;
};

const beepText = (r: BeepResult) =>
  r === "played"
    ? t("đã phát (AudioContext = running). Có nghe thấy không?")
    : r === "played_after_resume"
      ? t("đã phát (resume ngoài chạm: OK). Có nghe thấy không?")
      : r === "no_context"
        ? t("KHÔNG phát, chưa có AudioContext")
        : r.startsWith("not_played:")
          ? t("KHÔNG phát, resume ngoài chạm thất bại, state = {state}", {
              state: r.slice("not_played:".length),
            })
          : t("KHÔNG phát, resume ngoài chạm lỗi {error}", {
              error: r.slice("resume_error:".length),
            });

function GymTest() {
  const diagnostics = Route.useSearch()["chan-doan"] === 1;
  // restSec is captured at tap time, so the checkbox below only affects the next rest.
  const [run, setRun] = useState<{ startedAt: number; restSec: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shortRest, setShortRest] = useState(false);
  const [playback, setPlayback] = useState(false);
  const [wake, setWake] = useState(() => t("chưa xin"));
  const [audioState, setAudioState] = useState(() => t("chưa tạo"));
  const [sessionType, setSessionType] = useState(() => {
    const type = audioSession()?.type;
    return type ? sessionText(type) : t("không hỗ trợ");
  });
  const online = useOnline();
  const [visEvents, setVisEvents] = useState(0);
  const [visState, setVisState] = useState(() => document.visibilityState);
  const [lastBeep, setLastBeep] = useState(() => t("chưa có"));

  const releaseRef = useRef<Promise<() => void> | null>(null);
  const beepedRef = useRef(true);

  const restSec = run?.restSec ?? (shortRest ? 10 : 90);
  const left = run === null ? restSec : remainingSec(run.startedAt, restSec, now);
  const resting = run !== null && left > 0;

  function startRest() {
    const at = Date.now();
    beepedRef.current = false;
    setNow(at);
    // Read the checkbox, not the render-scope restSec (frozen to the previous run once one exists).
    setRun({ startedAt: at, restSec: shortRest ? 10 : 90 });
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

  // [test id (fixed, in any language), label, value]
  const rows: [string, string, string][] = [
    ["Giữ sáng màn hình", t("Giữ sáng màn hình"), wake],
    ["AudioContext", t("Âm thanh (AudioContext)"), audioState],
    ["audioSession.type", t("Kiểu âm thanh (audioSession)"), sessionType],
    ["Mạng", t("Mạng"), online ? t("đang có mạng") : t("mất mạng")],
    [
      "Trang",
      t("Trang"),
      t("{state}, {n} lần đổi hiển thị", {
        state: visState === "visible" ? t("đang hiện") : t("đang ẩn"),
        n: visEvents,
      }),
    ],
    ["Bíp gần nhất", t("Bíp gần nhất"), lastBeep],
  ];

  return (
    <TabPage title={t("Đồng hồ nghỉ")} back subtitle={t("Xong hiệp thì bấm. Hết giờ nghỉ sẽ bíp.")}>
      <Panel className="text-center">
        <RestRing left={left} total={restSec} />
        <p className="mt-2 t-sub" aria-live="polite">
          {run === null ? t("Chưa bắt đầu") : resting ? t("Đang nghỉ") : t("Hết giờ nghỉ")}
        </p>
      </Panel>
      {/* On the card's own margin: Konsta's Block set the button 8px wider than the card. */}
      <div className="mx-[var(--margin)]">
        <Button large rounded onClick={startRest}>
          {run === null ? t("Bắt đầu") : t("Xong hiệp")}
        </Button>
      </div>
      {/* Only with ?chan-doan=1, and closed even then: only the gym test reads these. */}
      {diagnostics && (
        <details className="group mx-safe-4 rounded-[20px] bg-card px-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-3 t-sub font-medium [&::-webkit-details-marker]:hidden">
            {t("Chẩn đoán (cho bài thử ở phòng gym)")}
            <ChevronLeftIcon className="size-4 shrink-0 -rotate-90 text-text-2/60 transition-transform group-open:rotate-90" />
          </summary>
          <div className="space-y-3 border-t border-separator py-3 t-sub">
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-brand-primary"
                checked={playback}
                disabled={!audioSession()}
                onChange={(e) => onPlayback(e.target.checked)}
              />
              {t("Đặt audioSession = playback (có thể làm nhạc đang phát bị dừng)")}
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-brand-primary"
                checked={shortRest}
                onChange={(e) => setShortRest(e.target.checked)}
              />
              {t("Nghỉ ngắn 10 giây (chỉ để thử bíp nhanh, áp dụng từ lần nghỉ sau)")}
            </label>
            <dl className="space-y-2 t-sub">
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
