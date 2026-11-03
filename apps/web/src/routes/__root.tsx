import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet, useRouter } from "@tanstack/react-router";
import { App, Block, Button, Navbar, Page } from "konsta/react";
import { InstallHint } from "../components/InstallHint.tsx";
import { PwaUpdater } from "../components/PwaUpdater.tsx";
import { t } from "../lib/i18n.ts";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <App theme="ios" safeAreas>
      <Outlet />
      {/* --toast-offset lifts the notes above a fixed bottom bar (the workout screen sets it, and
          styles.css while the tab bar shows).
          z-35: over that bar (z-30), under the sheets (z-40), so an open sheet's Đóng is never covered.
          id: Hôm nay's undo note renders here through a portal. */}
      <div
        id="toasts"
        className="pointer-events-none fixed inset-x-0 bottom-[var(--toast-offset,0px)] z-35 flex flex-col gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <PwaUpdater />
        <InstallHint />
      </div>
    </App>
  ),
  // Replaces the root component, so it needs its own App wrapper for the iOS theme.
  errorComponent: RootError,
  // Renders inside the root Outlet, so the App wrapper is already there.
  notFoundComponent: () => (
    <Page>
      <Navbar title={<h1>{t("Không tìm thấy trang")}</h1>} />
      <Block>{t("Trang này không tồn tại.")}</Block>
      <Block>
        <HomeLink />
      </Block>
    </Page>
  ),
});

const HomeLink = () => (
  <Link to="/" className="press-dim block py-2 text-center text-ink">
    {t("Về màn Hôm nay")}
  </Link>
);

function RootError() {
  const router = useRouter();
  return (
    <App theme="ios" safeAreas>
      <Page>
        <Navbar title={<h1>{t("Có lỗi xảy ra")}</h1>} />
        <Block>{t("Không tải được trang. Kiểm tra kết nối mạng rồi thử lại.")}</Block>
        <Block>
          {/* invalidate re-runs the failed loaders and resets this error boundary. */}
          <Button rounded large className="mb-4" onClick={() => void router.invalidate()}>
            {t("Thử lại")}
          </Button>
          <HomeLink />
        </Block>
      </Page>
    </App>
  );
}
