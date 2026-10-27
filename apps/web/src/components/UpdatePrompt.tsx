const BOX =
  "pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-text p-3 text-sm text-bg shadow-lg";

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
  return (
    <>
      {offlineReady && (
        <div role="status" className={BOX}>
          <span>Đã sẵn sàng dùng offline</span>
          <button
            type="button"
            onClick={onDismissOfflineReady}
            className="rounded-full bg-accent px-4 py-1.5 font-semibold text-white"
          >
            Đóng
          </button>
        </div>
      )}
      {needRefresh && (
        <div role="status" className={BOX}>
          <span>Có bản mới</span>
          <button
            type="button"
            onClick={onUpdate}
            className="rounded-full bg-accent px-4 py-1.5 font-semibold text-white"
          >
            Cập nhật
          </button>
        </div>
      )}
    </>
  );
}
