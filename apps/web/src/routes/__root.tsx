import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { App, Block, Page } from "konsta/react";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <App theme="ios" safeAreas>
      <Outlet />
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
