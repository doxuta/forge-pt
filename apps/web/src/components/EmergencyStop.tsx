import { Block, Button, Sheet } from "konsta/react";
import { useState } from "react";

/** "Dừng khẩn cấp": safety message, a 115 call link, and an immediate end with no effort question. */
export function EmergencyStop({ onStop }: { onStop: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  async function stop() {
    setStatus("busy");
    try {
      await onStop();
    } catch {
      setStatus("error");
    }
  }

  return (
    <>
      <Button large outline className="text-red-700" onClick={() => setOpen(true)}>
        Dừng khẩn cấp
      </Button>
      {open && (
        <Sheet
          opened
          backdrop
          onBackdropClick={() => setOpen(false)}
          role="dialog"
          aria-label="Dừng khẩn cấp"
        >
          <Block className="space-y-3">
            <p className="text-lg font-semibold">
              Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115.
            </p>
            <a
              href="tel:115"
              className="block rounded-lg bg-red-700 py-3 text-center text-lg font-semibold text-white"
            >
              Gọi 115
            </a>
            <Button large outline disabled={status === "busy"} onClick={stop}>
              Dừng buổi tập
            </Button>
            {status === "error" && (
              <p role="alert" className="text-center">
                Không dừng được buổi tập. Thử lại.
              </p>
            )}
            <Button clear onClick={() => setOpen(false)}>
              Quay lại
            </Button>
          </Block>
        </Sheet>
      )}
    </>
  );
}
