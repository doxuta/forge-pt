import { useState } from "react";
import { t } from "../lib/i18n.ts";
import { isIosSafari, isStandalone } from "../lib/pwa.ts";
import { XIcon } from "./icons.tsx";

/** iOS Safari only. It sits over the bottom of the page, so it can be closed for this visit. */
export function InstallHint() {
  const [closed, setClosed] = useState(false);
  if (closed || !isIosSafari(navigator.userAgent) || isStandalone(window)) return null;
  return (
    <div className="glass pointer-events-auto flex items-center gap-2 rounded-3xl py-2 pr-1 pl-4 t-sub text-text">
      <p className="flex-1">
        {t(
          "Cài Forge: bấm ••• hoặc Chia sẻ, chọn “Thêm vào MH chính” và giữ bật chế độ mở dạng ứng dụng web.",
        )}
      </p>
      <button
        type="button"
        aria-label={t("Đóng")}
        onClick={() => setClosed(true)}
        className="press-dim flex size-11 shrink-0 items-center justify-center text-text-2"
      >
        <XIcon className="size-5" />
      </button>
    </div>
  );
}
