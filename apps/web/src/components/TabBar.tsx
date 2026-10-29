import { Link, useLocation } from "@tanstack/react-router";
import { Glass, Tabbar, TabbarLink } from "konsta/react";
import { BookIcon, CalendarIcon, HomeIcon, ProgressIcon, SettingsIcon } from "./icons.tsx";

/** The five main screens, in tab order. */
const TABS = [
  { to: "/", label: "Hôm nay", Icon: HomeIcon },
  { to: "/tuan-nay", label: "Tuần", Icon: CalendarIcon },
  { to: "/tien-do", label: "Tiến độ", Icon: ProgressIcon },
  { to: "/thu-vien", label: "Thư viện", Icon: BookIcon },
  { to: "/cai-dat", label: "Cài đặt", Icon: SettingsIcon },
] as const;

const TAB_PATHS: ReadonlySet<string> = new Set(TABS.map((t) => t.to));

/** The current pathname without a trailing slash, and whether the tab bar shows on it. */
export function useTabPath() {
  const pathname = useLocation({ select: (l) => l.pathname.replace(/(.)\/$/, "$1") });
  return { pathname, tabBar: TAB_PATHS.has(pathname) };
}

/**
 * The bottom tab bar, on the five main screens only (never on the workout screen or the rest-timer
 * test page, which have their own bottom areas). One pathname rule drives both the highlight and
 * the router's aria-current, so they never disagree.
 */
export function TabBar() {
  const { pathname, tabBar } = useTabPath();
  if (!tabBar) return null;
  return (
    // data-tabbar: styles.css lifts the root notes above the bar while it is on screen. z-30 like
    // the workout bar: under the notes (z-35) and the sheets (z-40). Only the pill takes taps.
    <div data-tabbar className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
      <Tabbar labels icons component="nav" aria-label="Các màn chính">
        {/* Konsta's ToolbarPane is left out on purpose: its touch handler clicks the link itself
            and swallows the real click, so the <a> would reload the whole page on iPhone. */}
        {/* Frosted glass (spec B.3): a stronger blur and saturation than Konsta's own. */}
        <Glass className="pointer-events-auto flex h-full w-full items-center justify-between rounded-full backdrop-blur-[20px]! backdrop-saturate-[1.8]">
          {TABS.map(({ to, label, Icon }) => {
            const active = pathname === to;
            return (
              <TabbarLink
                key={to}
                component={Link}
                // replace on the current tab: from Cài đặt#ke-hoach its tab would otherwise stack
                // a second Cài đặt, and the first "Quay lại" would only step between the two.
                linkProps={{ to, replace: active, activeOptions: { exact: true } }}
                active={active}
                // px-1, not Konsta's px-4, so "Thư viện" fits a fifth of a phone. Not colour alone:
                // the current tab also gets a pill behind it and a bolder label.
                className={
                  active
                    ? "rounded-full border-4 border-transparent bg-text/[0.08] bg-clip-padding px-0"
                    : "px-1"
                }
                icon={<Icon className="size-6" />}
                label={<span className={active ? "font-semibold" : undefined}>{label}</span>}
              />
            );
          })}
        </Glass>
      </Tabbar>
    </div>
  );
}
