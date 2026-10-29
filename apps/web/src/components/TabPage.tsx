import { Page } from "konsta/react";
import type { ReactNode } from "react";

/**
 * One of the five tab screens: a large iOS-style title (the screen's only h1, so not Konsta's large
 * Navbar, which renders the title twice) and, last inside Konsta's scrolling Page, a spacer as tall
 * as the tab bar so nothing ends up under it. A screen without the tab bar passes `back` instead.
 */
export function TabPage({
  title,
  eyebrow,
  lead,
  back,
  children,
}: {
  title: string;
  /** A back control above the title, for a screen without the tab bar (it then gets no spacer). */
  back?: ReactNode;
  /** Small line above the title (Hôm nay's date). */
  eyebrow?: ReactNode;
  /** Line under the title (Hôm nay's greeting). */
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    // scroll-pt: an anchor (Cài đặt#ke-hoach) scrolled into view lands below the status-bar band.
    <Page className="scroll-pt-[var(--k-safe-area-top)]">
      {/* Scrolled content never runs under the status bar; zero high where there is no inset. */}
      <div aria-hidden className="sticky top-0 z-20 h-[var(--k-safe-area-top)] bg-bg" />
      {back}
      <header className={`px-4 pb-1 ${back ? "pt-1" : "pt-4"}`}>
        {eyebrow && (
          <p className="text-[13px] font-semibold uppercase tracking-wide text-text/65">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[2.125rem] leading-tight font-semibold tracking-tight">{title}</h1>
        {lead && <p className="mt-1 text-[15px] text-text/70">{lead}</p>}
      </header>
      {children}
      <div
        aria-hidden
        className={
          back
            ? "h-[calc(env(safe-area-inset-bottom)+1.5rem)]"
            : "h-[calc(var(--tabbar-space)+1rem)]"
        }
      />
    </Page>
  );
}
