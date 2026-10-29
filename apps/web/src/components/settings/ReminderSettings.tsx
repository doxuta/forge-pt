import { Block, Button } from "konsta/react";
import { useEffect, useState } from "react";
import { ApiError, api, failureText } from "../../lib/api.ts";
import { useOnline } from "../../lib/online.ts";
import {
  canPush,
  disablePush,
  enablePush,
  keyBytes,
  liveSubscription,
  SubscribeError,
} from "../../lib/push.ts";
import { BellIcon } from "../icons.tsx";
import { WhySheet } from "../WhySheet.tsx";
import { SectionTitle } from "./SectionTitle.tsx";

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
        else if (err instanceof SubscribeError)
          setMessage(`${failed} Máy chưa cho đăng ký thông báo, thử lại sau.`);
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
            sent > 0 ? "Đã gửi thông báo thử." : "Chưa gửi được. Tắt rồi bật lại nhắc nhở.",
          ),
        (err) => setMessage(failureText(err, "Không gửi được.")),
      )
      .finally(() => setBusy(false));
  }

  return (
    <section aria-labelledby="nhac-nho-title">
      <SectionTitle id="nhac-nho-title" Icon={BellIcon} tone="kcal">
        Nhắc nhở
      </SectionTitle>
      <Block>
        {state === "loading" && <p>Đang tải…</p>}
        {state === "error" && <p>Không tải được nhắc nhở. Cần mạng để đổi nhắc nhở.</p>}
        {state === "unsupported" && (
          <p>
            Thêm Forge vào Màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng để bật nhắc nhở.
          </p>
        )}
        {state === "denied" && (
          <p>Bạn đã chặn thông báo. Bật lại trong Cài đặt iPhone › Forge › Thông báo.</p>
        )}
        {typeof state === "object" && !state.on && (
          <Button
            large
            rounded
            disabled={busy}
            // No await before enablePush: its first await is subscribe, inside the tap.
            onClick={() =>
              run(state, () => enablePush(state.reg, state.key).then(() => true), "Không bật được.")
            }
          >
            Bật nhắc nhở
          </Button>
        )}
        {typeof state === "object" && state.on && (
          <>
            <p>Đang bật: nhắc cân buổi sáng, nhắc ngày tập, nhắc xem calo tuần mới vào thứ Hai.</p>
            <div className="mt-4 space-y-2">
              <Button large rounded outline disabled={busy} onClick={sendTest}>
                Gửi thử
              </Button>
              <Button
                large
                rounded
                clear
                disabled={busy}
                onClick={() =>
                  run(state, () => disablePush(state.reg).then(() => false), "Không tắt được.")
                }
              >
                Tắt nhắc nhở
              </Button>
            </div>
          </>
        )}
        {/* Always mounted, so a screen reader announces each new message. */}
        <p role="status" className="mt-4 text-center">
          {message}
        </p>
        <p className="mt-4 text-[15px] text-text-2">
          Nhắc tập đến trong 60 phút trước giờ hay tập.
        </p>
        <button
          type="button"
          className="mx-auto block min-h-11 py-2 text-ink underline"
          onClick={() => setWhyOpen(true)}
        >
          Tìm hiểu thêm về cách Forge nhắc
        </button>
      </Block>
      {whyOpen && <WhySheet reasons={[]} topics={TOPICS} onClose={() => setWhyOpen(false)} />}
    </section>
  );
}
