import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeftIcon } from "./icons.tsx";
import { GlassButton } from "./ui.tsx";

/**
 * The installed app has no browser back: a round glass chevron for the left of the top bar, no
 * words (HIG: never a "Back" label). It steps back to the previous in-app screen, or, on a screen
 * opened straight from its URL (a notification, a cold start), goes to Hôm nay.
 */
export function BackLink() {
  const canGoBack = useCanGoBack();
  const router = useRouter();
  const navigate = useNavigate();
  return (
    <GlassButton
      aria-label="Quay lại"
      data-back
      onClick={() => (canGoBack ? router.history.back() : void navigate({ to: "/" }))}
    >
      <ChevronLeftIcon />
    </GlassButton>
  );
}
