import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { useEffect } from "react";
import { ActiveReadError } from "../components/NextSessionCard.tsx";
import { BAR_SPACE, SessionPlayer } from "../components/SessionPlayer.tsx";
import { useActiveSession } from "../data/activeSession.ts";
import { closeAudio, installAudioRearm } from "../lib/beep.ts";
import { t } from "../lib/i18n.ts";
import { requestWakeLock } from "../lib/wakeLock.ts";

export const Route = createFileRoute("/_app/tap/$sessionId")({
  // ?bai=<itemKey>: one exercise's page; without it, the overview of the session.
  validateSearch: (search: Record<string, unknown>): { bai?: string } =>
    typeof search.bai === "string" && search.bai !== "" ? { bai: search.bai } : {},
  component: SessionScreen,
});

// Session screens currently mounted (0 or 1, briefly 2 under StrictMode).
let mountedScreens = 0;
const TOAST_OFFSET = "--toast-offset";

function SessionScreen() {
  const { sessionId } = Route.useParams();
  const { bai } = Route.useSearch();
  const navigate = useNavigate();
  const [active, setActive, retryRead] = useActiveSession();

  // Keep the screen on and audio armed for as long as this route is open; failures are ignored.
  // Toasts move above the fixed bar, so no note ever covers Dừng khẩn cấp.
  useEffect(() => {
    mountedScreens++;
    const release = requestWakeLock();
    const offRearm = installAudioRearm();
    document.documentElement.style.setProperty(TOAST_OFFSET, BAR_SPACE);
    return () => {
      mountedScreens--;
      offRearm();
      // Deferred: StrictMode remounts at once, and the live mount keeps the shared lock and audio.
      queueMicrotask(() => {
        if (mountedScreens > 0) return;
        document.documentElement.style.removeProperty(TOAST_OFFSET);
        void release.then(
          (r) => r(),
          () => {},
        );
        void closeAudio();
      });
    };
  }, []);

  if (retryRead)
    return (
      <Page>
        <Navbar title={<h1>{t("Buổi đang tập")}</h1>} />
        <ActiveReadError onRetry={retryRead} />
      </Page>
    );
  if (active === undefined) return null;
  if (active?.sessionId !== sessionId) {
    return (
      <Page>
        <Navbar title={<h1>{t("Không có buổi đang tập")}</h1>} />
        <Block className="space-y-2">
          <Link
            to="/buoi/$sessionId"
            params={{ sessionId }}
            className="press-dim block py-2 text-center text-ink"
          >
            {t("Xem lại buổi này")}
          </Link>
          <Link to="/" className="press-dim block py-2 text-center text-ink">
            {t("Về màn Hôm nay")}
          </Link>
        </Block>
      </Page>
    );
  }
  return (
    <SessionPlayer
      active={active}
      onChange={setActive}
      store="current"
      mode="live"
      bai={bai}
      onBai={(itemKey, replace) =>
        void navigate({
          to: "/tap/$sessionId",
          params: { sessionId },
          search: itemKey ? { bai: itemKey } : {},
          replace,
        })
      }
    />
  );
}
