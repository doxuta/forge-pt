import { Block, List, ListButton } from "konsta/react";
import { useState } from "react";
import { t } from "../lib/i18n.ts";
import { FirstAidIcon } from "./icons.tsx";
import { ModalSheet, SHEET_LIST, SheetTitle } from "./ModalSheet.tsx";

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
      {/* The one control that stays in reach on every level of the workout screen. */}
      <button
        type="button"
        className="press-dim flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 t-sub font-semibold text-destructive"
        onClick={() => setOpen(true)}
      >
        <FirstAidIcon className="size-5" />
        {t("Dừng khẩn cấp")}
      </button>
      {open && (
        <ModalSheet label={t("Dừng khẩn cấp")} onClose={() => setOpen(false)}>
          <SheetTitle onClose={() => setOpen(false)}>{t("Dừng khẩn cấp")}</SheetTitle>
          <Block className="space-y-3">
            <p className="t-title3">
              {t("Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115.")}
            </p>
            <a
              href="tel:115"
              className="flex h-[50px] items-center justify-center rounded-full bg-destructive t-head text-white"
            >
              {t("Gọi 115")}
            </a>
            <List strong inset colors={SHEET_LIST} className="mx-0!">
              <ListButton
                colors={{ textIos: "text-destructive" }}
                onClick={() => status !== "busy" && void stop()}
              >
                {t("Dừng buổi tập")}
              </ListButton>
            </List>
            {status === "error" && (
              <p role="alert" className="text-center">
                {t("Không dừng được buổi tập. Thử lại.")}
              </p>
            )}
          </Block>
        </ModalSheet>
      )}
    </>
  );
}
