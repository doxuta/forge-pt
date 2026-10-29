import { useEffect, useRef, useState } from "react";

const BOX =
  "pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-text p-3 text-sm text-bg shadow-lg";
const ACTION = "min-h-11 rounded-full bg-brand-primary px-4 py-1.5 font-semibold text-white";
const LATER = "min-h-11 px-2 font-semibold underline";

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
  // "Để sau" hides the note for this visit; it shows again on a later load while the update waits.
  const [later, setLater] = useState(false);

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
          <span>Đã sẵn sàng dùng offline</span>
          <button type="button" onClick={onDismissOfflineReady} className={ACTION}>
            Đóng
          </button>
        </div>
      )}
      {needRefresh && !later && (
        <div role="status" className={BOX}>
          <span>Có bản mới</span>
          <span className="flex items-center gap-2">
            <button type="button" onClick={() => setLater(true)} className={LATER}>
              Để sau
            </button>
            <button type="button" onClick={onUpdate} className={ACTION}>
              Cập nhật
            </button>
          </span>
        </div>
      )}
    </>
  );
}
