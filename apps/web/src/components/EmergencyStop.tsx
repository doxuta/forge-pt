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
      <Button
        rounded
        large
        outline
        className="text-red-700 dark:text-red-400"
        onClick={() => setOpen(true)}
      >
        Dừng khẩn cấp
      </Button>
      {open && (
        <ModalSheet label="Dừng khẩn cấp" onClose={() => setOpen(false)}>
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
            <Button rounded large outline disabled={status === "busy"} onClick={stop}>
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
