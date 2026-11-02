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

type FetchMock = ReturnType<typeof mockFetch>;
export const pathOf = (input: RequestInfo | URL) =>
  new URL(String(input), "http://localhost").pathname;
/** Parsed JSON bodies of every `method` request to `path`, in call order. */
export const bodiesOf = (fetchMock: FetchMock, method: string, path: string) =>
  fetchMock.mock.calls
    .filter(([input, init]) => init?.method === method && pathOf(input) === path)
    .map(([, init]) => JSON.parse(String(init?.body)));
export const calledPaths = (fetchMock: FetchMock) =>
  fetchMock.mock.calls.map(([input]) => pathOf(input));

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

/**
 * Shared AudioContext fake: every instance reads `fakeAudio.state` and records its oscillators,
 * so tests can count beeps and flip the state. Call resetFakeAudio() in beforeEach.
 */
export const fakeAudio = {
  state: "running",
  oscillators: [] as { start: ReturnType<typeof vi.fn> }[],
  resume: vi.fn(async () => {}),
  statechange: [] as (() => void)[],
};

export function resetFakeAudio() {
  fakeAudio.state = "running";
  fakeAudio.oscillators.length = 0;
  fakeAudio.statechange.length = 0;
  fakeAudio.resume.mockClear();
}

export class FakeAudioContext {
  currentTime = 0;
  destination = {};
  get state() {
    return fakeAudio.state;
  }
  resume = fakeAudio.resume;
  close = async () => {};
  addEventListener = (_type: string, cb: () => void) => void fakeAudio.statechange.push(cb);
  createGain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  });
  createOscillator = () => {
    const osc = {
      frequency: { value: 0 },
      start: vi.fn(),
      stop: vi.fn(),
      connect: vi.fn((gain: unknown) => gain),
    };
    fakeAudio.oscillators.push(osc);
    return osc;
  };
}

/** navigator.wakeLock fake: `listeners` fire the system release, `sentinels` are the locks handed out. */
export function fakeWakeLock() {
  const listeners: (() => void)[] = [];
  const sentinels: { release: ReturnType<typeof vi.fn> }[] = [];
  const request = vi.fn(async () => {
    const sentinel = {
      addEventListener: (_t: string, cb: () => void) => void listeners.push(cb),
      release: vi.fn(async () => {}),
    };
    sentinels.push(sentinel);
    return sentinel;
  });
  return { request, listeners, sentinels };
}

/**
 * The share of its ring a progress bar's fill covers ("33.3%"), read back from how much of the
 * circle (pathLength 100) the dash leaves undrawn; null when no fill is drawn.
 */
export function fillShare(bar: Element): string | null {
  const fill = bar.querySelector<SVGElement>("[data-fill]");
  if (!fill) return null;
  const undrawn = Number(fill.style.strokeDashoffset);
  return Number.isNaN(undrawn)
    ? fill.style.strokeDashoffset
    : `${Math.round((100 - undrawn) * 10) / 10}%`;
}
