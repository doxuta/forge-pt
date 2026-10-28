import { existsSync, readFileSync } from "node:fs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InstallHint } from "../src/components/InstallHint.tsx";
import { OfflineBadge } from "../src/components/OfflineBadge.tsx";
import { OFFLINE_READY_MS, UpdatePrompt } from "../src/components/UpdatePrompt.tsx";
import { isIosSafari, isStandalone, watchForUpdates } from "../src/lib/pwa.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

const media = (matches: boolean) => () => ({ matches }) as MediaQueryList;

it("detects standalone mode from display-mode or navigator.standalone", () => {
  expect(isStandalone({ matchMedia: media(true), navigator: {} })).toBe(true);
  expect(isStandalone({ matchMedia: media(false), navigator: { standalone: true } })).toBe(true);
  expect(isStandalone({ matchMedia: media(false), navigator: {} })).toBe(false);
});

it("recognises iOS Safari but not other iOS browsers or Android", () => {
  expect(isIosSafari(IPHONE_SAFARI)).toBe(true);
  expect(isIosSafari(IPHONE_CHROME)).toBe(false);
  expect(isIosSafari(ANDROID_CHROME)).toBe(false);
});

it("shows the install hint in iOS Safari outside the installed app", () => {
  vi.stubGlobal("navigator", { userAgent: IPHONE_SAFARI });
  vi.stubGlobal("matchMedia", media(false));
  render(<InstallHint />);
  expect(screen.getByText(/Cài Forge/)).toBeInTheDocument();
});

it("lets the install hint be closed so it never blocks a button", () => {
  vi.stubGlobal("navigator", { userAgent: IPHONE_SAFARI });
  vi.stubGlobal("matchMedia", media(false));
  render(<InstallHint />);
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(screen.queryByText(/Cài Forge/)).toBeNull();
});

it("hides the install hint inside the installed app", () => {
  vi.stubGlobal("navigator", { userAgent: IPHONE_SAFARI, standalone: true });
  vi.stubGlobal("matchMedia", media(false));
  render(<InstallHint />);
  expect(screen.queryByText(/Cài Forge/)).toBeNull();
});

it("hides the install hint on non-iOS browsers", () => {
  vi.stubGlobal("navigator", { userAgent: ANDROID_CHROME });
  vi.stubGlobal("matchMedia", media(false));
  render(<InstallHint />);
  expect(screen.queryByText(/Cài Forge/)).toBeNull();
});

it("calls updateServiceWorker(true) when the user taps Cập nhật", () => {
  const onUpdate = vi.fn();
  render(<UpdatePrompt needRefresh onUpdate={onUpdate} />);
  expect(screen.getByText("Có bản mới")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cập nhật" }));
  expect(onUpdate).toHaveBeenCalledOnce();
});

it("puts the update note away with Để sau", () => {
  render(<UpdatePrompt needRefresh onUpdate={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Để sau" }));
  expect(screen.queryByText("Có bản mới")).toBeNull();
});

it("dismisses the offline-ready note on its own", () => {
  vi.useFakeTimers();
  try {
    const onDismiss = vi.fn();
    const { rerender } = render(
      <UpdatePrompt
        needRefresh={false}
        onUpdate={() => {}}
        offlineReady
        onDismissOfflineReady={onDismiss}
      />,
    );
    // A new callback on a re-render does not restart the countdown.
    vi.advanceTimersByTime(OFFLINE_READY_MS - 1);
    rerender(
      <UpdatePrompt
        needRefresh={false}
        onUpdate={() => {}}
        offlineReady
        onDismissOfflineReady={() => onDismiss()}
      />,
    );
    expect(onDismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDismiss).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("shows the offline-ready message until dismissed", () => {
  const onDismiss = vi.fn();
  render(
    <UpdatePrompt
      needRefresh={false}
      onUpdate={() => {}}
      offlineReady
      onDismissOfflineReady={onDismiss}
    />,
  );
  expect(screen.getByText("Đã sẵn sàng dùng offline")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(onDismiss).toHaveBeenCalledOnce();
});

it("renders nothing when no update is waiting", () => {
  render(<UpdatePrompt needRefresh={false} onUpdate={() => {}} />);
  expect(screen.queryByText("Có bản mới")).toBeNull();
});

it("shows Đang offline only while the browser reports offline", () => {
  vi.stubGlobal("navigator", { onLine: true });
  render(<OfflineBadge />);
  expect(screen.queryByText("Đang offline")).toBeNull();

  vi.stubGlobal("navigator", { onLine: false });
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  expect(screen.getByText("Đang offline")).toBeInTheDocument();

  vi.stubGlobal("navigator", { onLine: true });
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  expect(screen.queryByText("Đang offline")).toBeNull();
});

it("checks for a new service worker when shown again, skipping while installing or offline", () => {
  const r = { installing: null as ServiceWorker | null, update: vi.fn(async () => {}) };
  vi.stubGlobal("navigator", { onLine: true });
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  watchForUpdates(r as unknown as ServiceWorkerRegistration);
  const show = () => document.dispatchEvent(new Event("visibilitychange"));

  show();
  expect(r.update).toHaveBeenCalledTimes(1);

  r.installing = {} as ServiceWorker;
  show();
  r.installing = null;
  vi.stubGlobal("navigator", { onLine: false });
  show();
  expect(r.update).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
});

it("imports the push fallback into the generated service worker", () => {
  // Read as text: importing the config would load the router, tailwind and PWA plugins under jsdom.
  // Paths resolve from this file, since `pnpm --filter` runs in apps/web and `pnpm test` at the root.
  const config = readFileSync(`${import.meta.dirname}/../vite.config.ts`, "utf8");
  expect(config).toContain('importScripts: ["push-sw.js"]');
  expect(existsSync(`${import.meta.dirname}/../public/push-sw.js`)).toBe(true);
});
