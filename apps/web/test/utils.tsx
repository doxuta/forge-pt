import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { createAppRouter } from "../src/router.ts";

type Reply = [status: number, body: unknown];
// A function route answers per call, e.g. by reading the request body.
type Routes = Record<string, Reply | ((init?: RequestInit) => Reply)>;

// Unlisted paths reject like a dropped connection.
export function mockFetch(routes: Routes) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const route = routes[new URL(url, "http://localhost").pathname];
    if (!route) throw new TypeError("Failed to fetch");
    const [status, body] = typeof route === "function" ? route(init) : route;
    // A 204 must not carry a body, or the Response constructor throws.
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function renderAt(
  path: string,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }));
  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
    queryClient,
    router,
  };
}
