import { Block, Button } from "konsta/react";
import { useState } from "react";
import { ModalSheet } from "./ModalSheet.tsx";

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
      <Button rounded large clear className="text-destructive!" onClick={() => setOpen(true)}>
        Dừng khẩn cấp
      </Button>
      {open && (
        <ModalSheet label="Dừng khẩn cấp" onClose={() => setOpen(false)}>
          <Block className="space-y-3">
            <p className="t-title3">
              Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115.
            </p>
            <a
              href="tel:115"
              className="flex h-[50px] items-center justify-center rounded-full bg-destructive t-head text-white"
            >
              Gọi 115
            </a>
            <Button
              rounded
              large
              clear
              className="text-destructive!"
              disabled={status === "busy"}
              onClick={stop}
            >
              Dừng buổi tập
            </Button>
            {status === "error" && (
              <p role="alert" className="text-center">
                Không dừng được buổi tập. Thử lại.
              </p>
            )}
            <Button rounded clear onClick={() => setOpen(false)}>
              Quay lại
            </Button>
          </Block>
        </ModalSheet>
      )}
    </>
  );
}
