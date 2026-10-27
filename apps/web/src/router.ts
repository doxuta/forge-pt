import type { QueryClient } from "@tanstack/react-query";
import { createRouter, type RouterHistory } from "@tanstack/react-router";
import { Pending } from "./components/Pending.tsx";
import { routeTree } from "./routeTree.gen.ts";

// Shared by main.tsx and the tests; callers wrap RouterProvider in QueryClientProvider.
export const createAppRouter = (queryClient: QueryClient, history?: RouterHistory) =>
  createRouter({ routeTree, history, context: { queryClient }, defaultPendingComponent: Pending });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
