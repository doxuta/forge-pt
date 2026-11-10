import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { Actions, ActionsButton, ActionsGroup, ActionsLabel } from "konsta/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../lib/i18n.ts";
import { ChevronLeftIcon } from "./icons.tsx";
import { GlassButton } from "./ui.tsx";

/**
 * The installed app has no browser back: a round glass chevron for the left of the top bar, no
 * words (HIG: never a "Back" label). It steps back to the previous in-app screen, or, on a screen
 * opened straight from its URL (a notification, a cold start), goes to `fallback` (Hôm nay by
 * default). With `unsaved` (a form holding edits not saved yet) it asks once first, in the page.
 */
export function BackLink({
  fallback,
  unsaved = false,
}: {
  fallback?: () => void;
  unsaved?: boolean;
}) {
  const canGoBack = useCanGoBack();
  const router = useRouter();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const leave = () =>
    canGoBack ? router.history.back() : fallback ? fallback() : void navigate({ to: "/" });
  return (
    <>
      <GlassButton
        aria-label={t("Quay lại")}
        data-back
        onClick={() => (unsaved ? setAsking(true) : leave())}
      >
        <ChevronLeftIcon />
      </GlassButton>
      {asking &&
        // In the body: inside the top bar the sheet would be laid out against the bar.
        createPortal(
          <Actions
            opened
            onBackdropClick={() => setAsking(false)}
            role="dialog"
            aria-modal="true"
            aria-label={t("Thay đổi chưa lưu")}
          >
            <ActionsGroup>
              <ActionsLabel>
                {t("Các thay đổi ở trang này chưa được lưu. Rời trang thì sẽ mất.")}
              </ActionsLabel>
              <ActionsButton colors={{ textIos: "text-destructive" }} onClick={leave}>
                {t("Bỏ thay đổi")}
              </ActionsButton>
            </ActionsGroup>
            <ActionsGroup>
              <ActionsButton bold onClick={() => setAsking(false)}>
                {t("Ở lại")}
              </ActionsButton>
            </ActionsGroup>
          </Actions>,
          document.body,
        )}
    </>
  );
}
