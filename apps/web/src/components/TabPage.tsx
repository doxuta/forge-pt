import { Navbar, Page } from "konsta/react";
import type { ReactNode } from "react";
import { t } from "../lib/i18n.ts";
import { BackLink } from "./BackLink.tsx";
import { SettingsIcon } from "./icons.tsx";
import { useTabPath } from "./TabBar.tsx";
import { GlassGroup, GlassLink } from "./ui.tsx";

/**
 * A screen: a transparent Konsta Navbar (its inline title fades in as the page scrolls, over a
 * soft scroll edge), then a large title as the screen's only h1 (Konsta's large Navbar
 * renders the title twice), the content, and a spacer clear of the tab bar or home indicator.
 * Root tabs carry their `actions` and the settings gear last (Hỏi Forge sits beside the tab bar);
 * pushed screens get `back`.
 */
export function TabPage({
  title,
  subtitle,
  back = false,
  unsaved = false,
  actions,
  save,
  children,
}: {
  title: string;
  /** Line under the title (Hôm nay's date). */
  subtitle?: ReactNode;
  /** A glass back button on the left: pushed screens only, never a root tab. */
  back?: boolean;
  /** The page's form holds edits not saved yet: the back button asks before dropping them. */
  unsaved?: boolean;
  /** Glass controls on the right; root tabs get the gear after them. */
  actions?: ReactNode;
  /** A pushed form's ✓ (a prominent GlassButton) alone at the right of the bar. */
  save?: ReactNode;
  children: ReactNode;
}) {
  const { tabBar } = useTabPath();
  // The gear belongs to the four root tabs; a pushed screen (a Thư viện topic) has back instead.
  const gear = tabBar && !back;
  const right =
    save ??
    (gear || actions ? (
      <GlassGroup>
        {actions}
        {gear && (
          <GlassLink to="/cai-dat" label={t("Cài đặt")}>
            <SettingsIcon />
          </GlassLink>
        )}
      </GlassGroup>
    ) : undefined);
  return (
    // scroll-pt: an anchor (Cài đặt#ke-hoach) scrolled into view lands below the top bar.
    <Page className="scroll-pt-[calc(max(16px,var(--k-safe-area-top))_+_44px)]">
      <Navbar
        transparent
        title={<span aria-hidden="true">{title}</span>}
        left={back ? <BackLink unsaved={unsaved} /> : undefined}
        right={right}
        // iOS 26's scroll edge: the page colour fading out below the bar, never a solid block
        // with a hard bottom edge. Solid for the first three quarters, so a heading scrolled
        // under the bar's title never shows through it (there is no blur behind it to soften it).
        colors={{ bgIos: "bg-bg mask-b-from-75% mask-b-to-100%" }}
        // Konsta lifts the inner row above its fading background only for large/medium bars;
        // without z-10 the opaque top of that background paints over the glass buttons.
        innerClassName="z-10"
      />
      {/* pt-5: the bar's fading edge reaches 16px under it; the title's stacked Vietnamese
          marks (Hồ, Tiến) start below it instead of fading into it. */}
      <header className="px-[calc(var(--margin)+4px)] pt-5">
        <h1 className="t-large">{title}</h1>
        {subtitle && <p className="mt-1 t-sub text-text-2">{subtitle}</p>}
      </header>
      {children}
      <div
        aria-hidden
        className={
          tabBar
            ? "h-[calc(var(--tabbar-space)+21px+16px)]"
            : "h-[calc(env(safe-area-inset-bottom)+1.5rem)]"
        }
      />
    </Page>
  );
}
