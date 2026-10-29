import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { NavbarBackLink } from "konsta/react";
import type { ComponentProps } from "react";

/**
 * Konsta's Link stamps role="link" and tabIndex 0 over whatever it is given; dropped here, so this
 * stays a plain native button (no href to reload the page, read out as a button like iOS's back).
 */
function NativeButton({ role: _role, tabIndex: _tabIndex, ...props }: ComponentProps<"button">) {
  return <button type="button" {...props} />;
}

/**
 * The installed app has no browser back: "Quay lại" for the left of a Konsta Navbar. It steps back
 * to the previous in-app screen, or, on a screen opened straight from its URL (a notification, a
 * cold start), goes to Hôm nay so there is always a way out.
 */
export function BackLink() {
  const canGoBack = useCanGoBack();
  const router = useRouter();
  const navigate = useNavigate();
  return (
    <NavbarBackLink
      component={NativeButton}
      showText
      text="Quay lại"
      className="min-h-11 min-w-11"
      onClick={() => (canGoBack ? router.history.back() : void navigate({ to: "/" }))}
    />
  );
}
