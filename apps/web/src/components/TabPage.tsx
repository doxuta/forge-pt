import { Navbar, Page } from "konsta/react";
import type { ReactNode } from "react";
import { BackLink } from "./BackLink.tsx";
import { useTabPath } from "./TabBar.tsx";

/**
 * A main screen: a large iOS-style title (the screen's only h1, so not Konsta's large Navbar, which
 * renders the title twice) and, last inside Konsta's scrolling Page, a spacer that keeps the end
 * clear of the tab bar, or of the home indicator where there is no tab bar. Every screen but Hôm
 * nay gets a Konsta Navbar with "Quay lại": the installed app has no browser back.
 */
export function TabPage({
  title,
  eyebrow,
  lead,
  children,
}: {
  title: string;
  /** Small line above the title (Hôm nay's date). */
  eyebrow?: ReactNode;
  /** Line under the title (Hôm nay's greeting). */
  lead?: ReactNode;
  children: ReactNode;
}) {
  const { pathname, tabBar } = useTabPath();
  const back = pathname !== "/";
  return (
    // scroll-pt: an anchor (Cài đặt#ke-hoach) scrolled into view lands below the sticky band at
    // the top: the Navbar (its safe-area padding plus its 44px row) or the status-bar strip.
    <Page
      className={
        back
          ? "scroll-pt-[calc(max(16px,var(--k-safe-area-top))_+_44px)]"
          : "scroll-pt-[var(--k-safe-area-top)]"
      }
    >
      {back ? (
        // Sticky, and padded for the status bar by Konsta itself. Solid page colour instead of
        // Konsta's fade-to-transparent, so scrolled text never shows under the clock or "Quay lại".
        <Navbar left={<BackLink />} colors={{ bgIos: "bg-bg" }} />
      ) : (
        // Scrolled content never runs under the status bar; zero high where there is no inset.
        <div aria-hidden className="sticky top-0 z-20 h-[var(--k-safe-area-top)] bg-bg" />
      )}
      {/* pt-5 with the Navbar: Konsta paints its background 16px below the bar, so the title
          starts under that band, not behind it. */}
      <header className={`px-4 pb-1 ${back ? "pt-5" : "pt-4"}`}>
        {eyebrow && (
          <p className="text-[13px] leading-[18px] font-semibold tracking-wide text-text-2 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[34px] leading-[41px] font-bold tracking-tight">{title}</h1>
        {lead && <p className="mt-0.5 text-[17px] leading-[22px] text-text-2">{lead}</p>}
      </header>
      {children}
      <div
        aria-hidden
        className={
          tabBar
            ? "h-[calc(var(--tabbar-space)+1rem)]"
            : "h-[calc(env(safe-area-inset-bottom)+1.5rem)]"
        }
      />
    </Page>
  );
}
