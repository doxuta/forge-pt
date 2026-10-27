import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { App, Block, Page } from "konsta/react";
import { InstallHint } from "../components/InstallHint.tsx";
import { OfflineBadge } from "../components/OfflineBadge.tsx";
import { PwaUpdater } from "../components/PwaUpdater.tsx";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <App theme="ios" safeAreas>
      <Outlet />
      <OfflineBadge />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <PwaUpdater />
        <InstallHint />
      </div>
    </App>
  ),
  // Replaces the root component, so it needs its own App wrapper for the iOS theme.
  errorComponent: () => (
    <App theme="ios" safeAreas>
      <Page>
        <Block>Có lỗi xảy ra. Vui lòng thử lại sau.</Block>
      </Page>
    </App>
  ),
});
