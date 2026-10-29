import { useState } from "react";
import { isIosSafari, isStandalone } from "../lib/pwa.ts";

/** iOS Safari only. It sits over the bottom of the page, so it can be closed for this visit. */
export function InstallHint() {
  const [closed, setClosed] = useState(false);
  if (closed || !isIosSafari(navigator.userAgent) || isStandalone(window)) return null;
  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-text p-3 text-sm text-bg shadow-lg">
      <p className="flex-1">
        Cài Forge: bấm ••• hoặc nút Chia sẻ, chọn “Thêm vào MH chính” và giữ bật chế độ mở dạng ứng
        dụng web.
      </p>
      <button
        type="button"
        onClick={() => setClosed(true)}
        className="min-h-11 rounded-full bg-brand-primary px-4 py-1.5 font-semibold text-white"
      >
        Đóng
      </button>
    </div>
  );
}
