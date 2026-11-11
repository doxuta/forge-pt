import { existsSync, readFileSync } from "node:fs";
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InstallHint } from "../src/components/InstallHint.tsx";
import { OFFLINE_READY_MS, UpdatePrompt } from "../src/components/UpdatePrompt.tsx";
import { setLangForTest } from "../src/lib/i18n.ts";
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

it("puts the update note away with Để sau, until the app is next brought to the front", () => {
  render(<UpdatePrompt needRefresh onUpdate={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Để sau" }));
  expect(screen.queryByText("Có bản mới")).toBeNull();
  // An installed app is rarely reloaded: without this the owner stayed on an old version for
  // hours, looking for a feature that had shipped.
  const visibility = vi.spyOn(document, "visibilityState", "get");
  try {
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.queryByText("Có bản mới")).toBeNull();
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByText("Có bản mới")).toBeInTheDocument();
  } finally {
    visibility.mockRestore();
  }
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
  expect(screen.getByText("Forge đã dùng được khi không có mạng")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(onDismiss).toHaveBeenCalledOnce();
});

// Letters only Vietnamese spelling uses: none may be left on a screen in English.
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("words the update, offline and install notes in English when English is on", () => {
  setLangForTest("en");
  try {
    vi.stubGlobal("navigator", { userAgent: IPHONE_SAFARI });
    vi.stubGlobal("matchMedia", media(false));
    const { container } = render(
      <>
        <UpdatePrompt needRefresh onUpdate={() => {}} offlineReady />
        <InstallHint />
      </>,
    );
    expect(screen.getByText("Update available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Later" })).toBeInTheDocument();
    expect(screen.getByText("Forge now works offline")).toBeInTheDocument();
    expect(screen.getByText(/^Install Forge: tap/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(2);
    const labels = [...container.querySelectorAll("[aria-label]")].map((el) =>
      el.getAttribute("aria-label"),
    );
    expect(`${container.textContent} ${labels.join(" ")}`).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});

it("renders nothing when no update is waiting", () => {
  render(<UpdatePrompt needRefresh={false} onUpdate={() => {}} />);
  expect(screen.queryByText("Có bản mới")).toBeNull();
});

it("checks for a new service worker when shown again, skipping while installing or offline", () => {
  const r = { installing: null as ServiceWorker | null, update: vi.fn(async () => {}) };
  // The installed iOS app reads navigator.onLine false while online: that alone never skips.
  vi.stubGlobal("navigator", { onLine: false });
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  watchForUpdates(r as unknown as ServiceWorkerRegistration);
  const show = () => document.dispatchEvent(new Event("visibilitychange"));

  show();
  expect(r.update).toHaveBeenCalledTimes(1);

  r.installing = {} as ServiceWorker;
  show();
  r.installing = null;
  onlineManager.setOnline(false);
  show();
  expect(r.update).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
});

const startupImages = () => {
  const html = readFileSync(`${import.meta.dirname}/../index.html`, "utf8");
  const doc = new DOMParser().parseFromString(html, "text/html");
  return { doc, links: [...doc.querySelectorAll('link[rel="apple-touch-startup-image"]')] };
};

it("declares a light and a dark launch screen for the iPhone 17 Pro Max and the iPhone X", () => {
  const { doc, links } = startupImages();
  const meta = (name: string) => doc.querySelector(`meta[name="${name}"]`)?.getAttribute("content");
  expect(meta("apple-mobile-web-app-capable")).toBe("yes");
  expect(meta("apple-mobile-web-app-title")).toBe("Forge");
  for (const [w, h] of [
    [440, 956],
    [375, 812],
  ]) {
    for (const scheme of ["light", "dark"]) {
      const match = links.filter((l) => {
        const media = l.getAttribute("media") ?? "";
        return (
          media.includes(`(prefers-color-scheme: ${scheme})`) &&
          media.includes(`(device-width: ${w}px)`) &&
          media.includes(`(device-height: ${h}px)`) &&
          media.includes("(-webkit-device-pixel-ratio: 3)") &&
          media.includes("(orientation: portrait)")
        );
      });
      expect(match, `${w}x${h}@3 ${scheme}`).toHaveLength(1);
    }
  }
});

it("points every launch screen at a PNG of the device's pixel size", () => {
  const { links } = startupImages();
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    const media = link.getAttribute("media") ?? "";
    const [, w, h, dpr] =
      media.match(/device-width: (\d+)px.*device-height: (\d+)px.*pixel-ratio: (\d+)/) ?? [];
    const scheme = media.match(/prefers-color-scheme: (light|dark)/)?.[1];
    expect(link.getAttribute("href"), media).toContain(`-${scheme}-`);
    const file = `${import.meta.dirname}/../public${link.getAttribute("href")}`;
    expect(existsSync(file), file).toBe(true);
    // PNG header: width and height are big-endian at bytes 16 and 20.
    const png = readFileSync(file);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([
      Number(w) * Number(dpr),
      Number(h) * Number(dpr),
    ]);
  }
});

it("keeps the icon's gradient in small launch screens", () => {
  for (const link of startupImages().links) {
    const file = `${import.meta.dirname}/../public${link.getAttribute("href")}`;
    const png = readFileSync(file);
    expect(png.length, file).toBeLessThan(20_000);
    // Colour type 3 is a palette PNG; quality 60 left it 7 or 8 colours and banded the flame.
    if (png[25] !== 3) continue;
    let colours = 0;
    for (let i = 8; i < png.length; i += 12 + png.readUInt32BE(i)) {
      if (png.toString("ascii", i + 4, i + 8) === "PLTE") colours = png.readUInt32BE(i) / 3;
    }
    expect(colours, file).toBeGreaterThan(64);
  }
});

it("keeps the launch screens out of the service worker precache", () => {
  const config = readFileSync(`${import.meta.dirname}/../vite.config.ts`, "utf8");
  expect(config).toContain('globPatterns: ["**/*.{js,css,html}"]');
  expect(config).not.toContain("splash");
});

it("imports the push fallback into the generated service worker", () => {
  // Read as text: importing the config would load the router, tailwind and PWA plugins under jsdom.
  // Paths resolve from this file, since `pnpm --filter` runs in apps/web and `pnpm test` at the root.
  const config = readFileSync(`${import.meta.dirname}/../vite.config.ts`, "utf8");
  expect(config).toContain('importScripts: ["push-sw.js"]');
  expect(existsSync(`${import.meta.dirname}/../public/push-sw.js`)).toBe(true);
});
