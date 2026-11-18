import { REMINDERS } from "@forge/engine";
import { Block, Button } from "konsta/react";
import { useEffect, useState } from "react";
import { ApiError, api, failureText, putJson } from "../../lib/api.ts";
import { t } from "../../lib/i18n.ts";
import { useOnline } from "../../lib/online.ts";
import {
  canPush,
  disablePush,
  enablePush,
  keyBytes,
  liveSubscription,
  SubscribeError,
} from "../../lib/push.ts";
import { LinkRow, Section } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";

const TOPICS = [
  "edu.reminder.weigh_in",
  "edu.reminder.training_day",
  "edu.reminder.weekly_checkin",
  "edu.reminder.budget",
  "edu.reminder.ios_install",
];

type Ready = { reg: ServiceWorkerRegistration; key: Uint8Array<ArrayBuffer>; on: boolean };
type Load = "loading" | "hidden" | "error" | "unsupported" | "denied" | Ready;

const pushOff = (err: unknown) => err instanceof ApiError && err.status === 404;

/**
 * Everything the tap needs (registration, key bytes, current subscription) is loaded before the
 * button shows, so `subscribe` is the first await inside the handler.
 */
async function load(): Promise<Exclude<Load, "loading">> {
  try {
    const keyReq = api<{ publicKey: string }>("/api/push/key");
    if (!canPush(window)) {
      // The install steps do not need the server: only "push is off" (404) hides them.
      return await keyReq.then(
        () => "unsupported",
        (err) => (pushOff(err) ? "hidden" : "unsupported"),
      );
    }
    // `ready` resolves only once a worker is active; getRegistration() may not have one yet on
    // the first open after adding to the Home Screen.
    const [{ publicKey }, reg] = await Promise.all([keyReq, navigator.serviceWorker.ready]);
    const key = keyBytes(publicKey);
    if (Notification.permission === "denied") return "denied";
    // No permission means no subscription; and the installed app on iOS 27 hangs
    // getSubscription while permission is "default", which left this section loading forever.
    if (Notification.permission !== "granted") return { reg, key, on: false };
    // A subscription made with an old server key is dropped, so the button shows again.
    return { reg, key, on: (await liveSubscription(reg, key)) !== null };
  } catch (err) {
    return pushOff(err) ? "hidden" : "error";
  }
}

// The hours offered, 05:00 up to the latest the server takes (20:00: a day-sleeper's day starts in
// the afternoon); an hour stored outside them (set another way) is listed too.
const LAST_HOUR = Number(REMINDERS.morning.latest.slice(0, 2));
const HOURS = Array.from(
  { length: LAST_HOUR - 4 },
  (_, i) => `${String(i + 5).padStart(2, "0")}:00`,
);

/**
 * The hour the morning reminders start at (the weigh-in, Monday's check-in): where his day
 * starts, which for a day-sleeper is the afternoon, so the label says "after waking". "Tự động" is
 * Forge's own: 07:00, or later when the sleep logs show a later usual wake time. Hidden when the
 * hour cannot be read: the reminders work without it.
 */
function MorningHour({ onMessage }: { onMessage: (text: string) => void }) {
  // undefined: not read (yet, or the server has no such route).
  const [hour, setHour] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    api<{ reminderTime: string | null }>("/api/push/reminder-time").then(
      (r) => live && setHour(r.reminderTime),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (hour === undefined) return null;

  function save(value: string) {
    onMessage("");
    putJson<{ reminderTime: string | null }>("/api/push/reminder-time", {
      reminderTime: value || null,
    }).then(
      (r) => setHour(r.reminderTime),
      (err) => onMessage(failureText(err, t("Không lưu được giờ nhắc."))),
    );
  }
  const options = hour && !HOURS.includes(hour) ? [...HOURS, hour].sort() : HOURS;
  return (
    <>
      <label className="mt-4 flex min-h-11 items-center justify-between gap-3 t-body">
        <span>{t("Giờ nhắc sau khi dậy")}</span>
        <select
          className="rounded-xl bg-card px-3 py-2 t-body text-text"
          value={hour ?? ""}
          onChange={(e) => save(e.target.value)}
        >
          <option value="">{t("Tự động")}</option>
          {options.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1 t-sub text-text-2">
        {t(
          "Nhắc cân và nhắc xem calo thứ Hai bắt đầu từ giờ này. Tự động là 07:00, hoặc muộn hơn nếu giấc ngủ bạn ghi cho thấy bạn thường dậy muộn hơn. Forge không nhắc sau 22:00.",
        )}
      </p>
    </>
  );
}

/** The "Nhắc nhở" section of Cài đặt; hidden while push is off on the server. */
export function ReminderSettings() {
  const online = useOnline();
  const [state, setState] = useState<Load>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [whyOpen, setWhyOpen] = useState(false);

  // Loads on mount, and again when the network comes back after a failed load.
  const needsLoad = state === "loading" || state === "error";
  // biome-ignore lint/correctness/useExhaustiveDependencies: `online` re-runs a failed load once the network is back.
  useEffect(() => {
    if (!needsLoad) return;
    let live = true;
    load().then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [needsLoad, online]);

  if (state === "hidden") return null;

  /** `failed` opens the message, already in the reader's language ("Không bật được."). */
  function run(ready: Ready, action: () => Promise<boolean>, failed: string) {
    setBusy(true);
    setMessage("");
    action().then(
      (on) => {
        setState({ ...ready, on });
        setBusy(false);
      },
      (err) => {
        setBusy(false);
        if (Notification.permission === "denied") setState("denied");
        // Only enablePush throws SubscribeError.
        else if (err instanceof SubscribeError)
          setMessage(t("Không bật được. Máy chưa cho nhận thông báo, thử lại sau."));
        else setMessage(failureText(err, failed));
      },
    );
  }

  function sendTest() {
    setBusy(true);
    setMessage("");
    // The server gives each device up to 8 s, all at once; the default 5 s would cut it short.
    api<{ sent: number }>("/api/push/test", {
      method: "POST",
      body: "{}",
      signal: AbortSignal.timeout(15_000),
    })
      .then(
        ({ sent }) =>
          setMessage(
            sent > 0 ? t("Đã gửi thông báo thử.") : t("Chưa gửi được. Tắt rồi bật lại nhắc nhở."),
          ),
        (err) => setMessage(failureText(err, t("Không gửi được."))),
      )
      .finally(() => setBusy(false));
  }

  return (
    <Section id="nhac-nho-title" title={t("Nhắc nhở")} list>
      <Block className="mt-0">
        {state === "loading" && <p>{t("Đang tải…")}</p>}
        {state === "error" && <p>{t("Không tải được nhắc nhở. Cần có mạng mới đổi được.")}</p>}
        {state === "unsupported" && (
          <p>
            {t(
              "Để bật nhắc nhở, thêm Forge vào Màn hình chính (iOS 16.4 trở lên) rồi mở Forge từ biểu tượng đó.",
            )}
          </p>
        )}
        {state === "denied" && (
          <p>{t("Bạn đã chặn thông báo. Bật lại trong Cài đặt iPhone › Forge › Thông báo.")}</p>
        )}
        {typeof state === "object" && !state.on && (
          <Button
            large
            rounded
            disabled={busy}
            // No await before enablePush: its first await is subscribe, inside the tap.
            onClick={() =>
              run(
                state,
                () => enablePush(state.reg, state.key).then(() => true),
                t("Không bật được."),
              )
            }
          >
            {t("Bật nhắc nhở")}
          </Button>
        )}
        {typeof state === "object" && state.on && (
          <>
            <p>
              {t(
                "Đang bật: nhắc cân sau khi dậy, nhắc ngày tập và nhắc xem calo tuần mới vào thứ Hai.",
              )}
            </p>
            <MorningHour onMessage={setMessage} />
            <div className="mt-4 space-y-2">
              <Button large rounded clear disabled={busy} onClick={sendTest}>
                {t("Gửi thử")}
              </Button>
              <Button
                large
                rounded
                clear
                disabled={busy}
                onClick={() =>
                  run(state, () => disablePush(state.reg).then(() => false), t("Không tắt được."))
                }
              >
                {t("Tắt nhắc nhở")}
              </Button>
            </div>
          </>
        )}
        {/* Always mounted, so a screen reader announces each new message. */}
        <p role="status" className="mt-4 text-center">
          {message}
        </p>
        {/* When each reminder comes is in the cards behind the row below, not on this screen. */}
      </Block>
      <LinkRow onClick={() => setWhyOpen(true)}>{t("Tìm hiểu thêm về cách Forge nhắc")}</LinkRow>
      {whyOpen && <WhySheet reasons={[]} topics={TOPICS} onClose={() => setWhyOpen(false)} />}
    </Section>
  );
}
