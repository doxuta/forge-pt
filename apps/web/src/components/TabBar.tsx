import { Link, useLocation } from "@tanstack/react-router";
import { TabbarLink } from "konsta/react";
import { t } from "../lib/i18n.ts";
import { AssistantButton } from "./AssistantSheet.tsx";
import { BodyFillIcon, CalendarFillIcon, HomeFillIcon, ProgressFillIcon } from "./icons.tsx";

/**
 * The four main screens, in tab order. Cài đặt is pushed from the gear on each of them, and the
 * library from Cài đặt. Labels are Vietnamese keys, put through t() at render.
 */
const TABS = [
  { to: "/", label: "Hôm nay", Icon: HomeFillIcon },
  { to: "/tuan-nay", label: "Tuần", Icon: CalendarFillIcon },
  { to: "/tien-do", label: "Tiến độ", Icon: ProgressFillIcon },
  { to: "/inbody", label: "InBody", Icon: BodyFillIcon },
] as const;

const TAB_PATHS: ReadonlySet<string> = new Set(TABS.map((tab) => tab.to));

/** The current pathname without a trailing slash, and whether the tab bar shows on it. */
export function useTabPath() {
  const pathname = useLocation({ select: (l) => l.pathname.replace(/(.)\/$/, "$1") });
  return { pathname, tabBar: TAB_PATHS.has(pathname) };
}

/**
 * The floating glass tab bar, on the four main screens only: one bar, two tabs either side of Hỏi
 * Forge in the middle. Rendered directly rather than through Konsta's <Tabbar>, which paints a tall
 * blur band under it. One pathname rule drives both the highlight and the router's aria-current, so
 * they never disagree.
 */
export function TabBar() {
  const { pathname, tabBar } = useTabPath();
  if (!tabBar) return null;
  const tab = ({ to, label, Icon }: (typeof TABS)[number]) => {
    const active = pathname === to;
    return (
      <TabbarLink
        key={to}
        component={Link}
        linkProps={{ to, replace: active, activeOptions: { exact: true } }}
        active={active}
        // Not colour alone: the current tab sits on a neutral pill.
        className={`h-full flex-1 rounded-full px-0 ${active ? "bg-fill-3 text-ink" : "text-text"}`}
        colors={{ textActiveIos: "text-ink", textIos: "text-text" }}
        icon={<Icon className="size-[26px]" />}
        label={<span className="text-[10px] leading-3 font-medium">{t(label)}</span>}
      />
    );
  };
  return (
    <>
      {/* The scroll edge under the bar, as the top bar's own: the page colour, solid behind the
          bar and fading out above it (.tabbar-fade), so a title scrolled under the glass never
          reads through it. A still layer: nothing is filtered while the page scrolls. */}
      <div
        aria-hidden="true"
        data-tabbar-fade
        className="tabbar-fade pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-bg"
      />
      {/* z-30: under notes and sheets. data-tabbar: styles.css lifts the root notes above the
          bar. Konsta's ToolbarPane is left out on purpose: its touch handler clicks the link
          itself and swallows the real click, so the <a> would reload the whole page on iPhone. */}
      <nav
        data-tabbar
        aria-label={t("Các màn chính")}
        className="glass fixed inset-x-[var(--margin)] bottom-[max(8px,calc(env(safe-area-inset-bottom)-13px))] z-30 flex h-[62px] items-center rounded-full p-1"
      >
        {TABS.slice(0, 2).map(tab)}
        <AssistantButton dock />
        {TABS.slice(2).map(tab)}
      </nav>
    </>
  );
}
