import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { t } from "../lib/i18n.ts";
import { ChevronLeftIcon } from "./icons.tsx";
import { GlassButton } from "./ui.tsx";

/**
 * The installed app has no browser back: a round glass chevron for the left of the top bar, no
 * words (HIG: never a "Back" label). It steps back to the previous in-app screen, or, on a screen
 * opened straight from its URL (a notification, a cold start), goes to `fallback` (Hôm nay by
 * default).
 */
export function BackLink({ fallback }: { fallback?: () => void }) {
  const canGoBack = useCanGoBack();
  const router = useRouter();
  const navigate = useNavigate();
  return (
    <GlassButton
      aria-label={t("Quay lại")}
      data-back
      onClick={() =>
        canGoBack ? router.history.back() : fallback ? fallback() : void navigate({ to: "/" })
      }
    >
      <ChevronLeftIcon />
    </GlassButton>
  );
}
