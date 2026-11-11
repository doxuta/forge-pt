import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n.ts";
import { XIcon } from "./icons.tsx";

const BOX =
  "glass pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-full py-1 pr-2 pl-5 t-sub text-text";
const ACTION = "press-dim min-h-11 shrink-0 px-3 t-sub font-semibold text-ink";
const LATER = "press-dim min-h-11 px-2 t-sub text-text-2";

/** The offline-ready note sits over the page's last button, so it goes away on its own. */
export const OFFLINE_READY_MS = 4000;

export function UpdatePrompt({
  needRefresh,
  onUpdate,
  offlineReady = false,
  onDismissOfflineReady = () => {},
}: {
  needRefresh: boolean;
  onUpdate: () => void;
  offlineReady?: boolean;
  onDismissOfflineReady?: () => void;
}) {
  // "Để sau" hides the note until the app is next brought to the front. Not until the next load:
  // an installed app is rarely reloaded, and the owner stayed on an old version for hours.
  const [later, setLater] = useState(false);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible") setLater(false);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  // A ref, so a new callback on each parent render does not restart the countdown.
  const dismiss = useRef(onDismissOfflineReady);
  dismiss.current = onDismissOfflineReady;
  useEffect(() => {
    if (!offlineReady) return;
    const id = setTimeout(() => dismiss.current(), OFFLINE_READY_MS);
    return () => clearTimeout(id);
  }, [offlineReady]);

  return (
    <>
      {offlineReady && (
        <div role="status" className={BOX}>
          <span>{t("Forge đã dùng được khi không có mạng")}</span>
          <button
            type="button"
            aria-label={t("Đóng")}
            onClick={onDismissOfflineReady}
            className="press-dim flex size-11 shrink-0 items-center justify-center text-text-2"
          >
            <XIcon className="size-5" />
          </button>
        </div>
      )}
      {needRefresh && !later && (
        <div role="status" className={BOX}>
          <span>{t("Có bản mới")}</span>
          <span className="flex items-center gap-2">
            <button type="button" onClick={() => setLater(true)} className={LATER}>
              {t("Để sau")}
            </button>
            <button type="button" onClick={onUpdate} className={ACTION}>
              {t("Cập nhật")}
            </button>
          </span>
        </div>
      )}
    </>
  );
}
