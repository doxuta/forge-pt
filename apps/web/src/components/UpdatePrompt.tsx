export function UpdatePrompt({
  needRefresh,
  onUpdate,
}: {
  needRefresh: boolean;
  onUpdate: () => void;
}) {
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-text p-3 text-sm text-bg shadow-lg"
    >
      <span>Có bản mới</span>
      <button
        type="button"
        onClick={onUpdate}
        className="rounded-full bg-accent px-4 py-1.5 font-semibold text-white"
      >
        Cập nhật
      </button>
    </div>
  );
}
