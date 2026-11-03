import { Link, useLocation } from "@tanstack/react-router";
import { TabbarLink } from "konsta/react";
import { t } from "../lib/i18n.ts";
import { AssistantButton } from "./AssistantSheet.tsx";
import { BookFillIcon, CalendarFillIcon, HomeFillIcon, ProgressFillIcon } from "./icons.tsx";

/**
 * The four main screens, in tab order. Cài đặt is pushed from the gear on each of them. Labels are
 * Vietnamese keys, put through t() at render.
 */
const TABS = [
  { to: "/", label: "Hôm nay", Icon: HomeFillIcon },
  { to: "/tuan-nay", label: "Tuần", Icon: CalendarFillIcon },
  { to: "/tien-do", label: "Tiến độ", Icon: ProgressFillIcon },
  { to: "/thu-vien", label: "Thư viện", Icon: BookFillIcon },
] as const;

const TAB_PATHS: ReadonlySet<string> = new Set(TABS.map((tab) => tab.to));

/** The current pathname without a trailing slash, and whether the tab bar shows on it. */
export function useTabPath() {
  const pathname = useLocation({ select: (l) => l.pathname.replace(/(.)\/$/, "$1") });
  return { pathname, tabBar: TAB_PATHS.has(pathname) };
}

/**
 * The floating glass tab bar, on the four main screens only, with Hỏi Forge in its own glass circle
 * beside it (as iOS 26 sets search beside its tabs). Rendered directly rather than through Konsta's
 * <Tabbar>, which paints a tall blur band under it. One pathname rule drives both the highlight and
 * the router's aria-current, so they never disagree.
 */
export function TabBar() {
  const { pathname, tabBar } = useTabPath();
  if (!tabBar) return null;
  return (
    // z-30: under notes and sheets.
    <div className="fixed inset-x-[var(--margin)] bottom-[max(8px,calc(env(safe-area-inset-bottom)-13px))] z-30 flex h-[62px] gap-2">
      {/* data-tabbar: styles.css lifts the root notes above the bar. Konsta's ToolbarPane is left
          out on purpose: its touch handler clicks the link itself and swallows the real click, so
          the <a> would reload the whole page on iPhone. */}
      <nav
        data-tabbar
        aria-label={t("Các màn chính")}
        className="glass flex h-full min-w-0 flex-1 items-center rounded-full p-1"
      >
        {TABS.map(({ to, label, Icon }) => {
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
        })}
      </nav>
      <AssistantButton dock />
    </div>
  );
}
