import { isIosSafari, isStandalone } from "../lib/pwa.ts";

export function InstallHint() {
  if (!isIosSafari(navigator.userAgent) || isStandalone(window)) return null;
  return (
    <p className="pointer-events-auto rounded-2xl bg-text p-3 text-sm text-bg shadow-lg">
      Cài Forge: bấm ••• hoặc nút Chia sẻ, chọn “Thêm vào MH chính” và giữ bật chế độ mở dạng ứng
      dụng web.
    </p>
  );
}
