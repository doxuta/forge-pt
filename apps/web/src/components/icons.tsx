import type { ReactNode } from "react";

type IconProps = { className?: string };

/**
 * A 24-unit stroke icon in currentColor. Always decorative: the text next to it names the action,
 * so screen readers skip it. No icon dependency; add a path here when a screen needs a new one.
 */
function Svg({ className = "size-6", children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5.5 9v11.5H10V15h4v5.5h4.5V9" />
  </Svg>
);

export const CalendarIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M8 3v4M16 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" />
  </Svg>
);

export const ProgressIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m3 17 5.5-5.5 4 4L21 7" />
    <path d="M15 7h6v6" />
  </Svg>
);

export const BookIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2Z" />
    <path d="M12 6.5v14" />
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.21 5.34 10.56 2.91H13.44L13.79 5.34A6.9 6.9 0 0 1 15.45 6.02L17.41 4.56 19.44 6.59 17.98 8.55A6.9 6.9 0 0 1 18.66 10.21L21.09 10.56V13.44L18.66 13.79A6.9 6.9 0 0 1 17.98 15.45L19.44 17.41 17.41 19.44 15.45 17.98A6.9 6.9 0 0 1 13.79 18.66L13.44 21.09H10.56L10.21 18.66A6.9 6.9 0 0 1 8.55 17.98L6.59 19.44 4.56 17.41 6.02 15.45A6.9 6.9 0 0 1 5.34 13.79L2.91 13.44V10.56L5.34 10.21A6.9 6.9 0 0 1 6.02 8.55L4.56 6.59 6.59 4.56 8.55 6.02A6.9 6.9 0 0 1 10.21 5.34Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const ScaleIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M8 10a4.5 4.5 0 0 1 8 0" />
    <path d="m12 10 1.5-2.5" />
  </Svg>
);

export const BallIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m12 7.6 4.2 3-1.6 4.9H9.4l-1.6-4.9Z" fill="currentColor" />
    <path d="M12 7.6V3.2M16.2 10.6l4.1-1.4M14.6 15.5l2.5 3.4M9.4 15.5l-2.5 3.4M7.8 10.6 3.7 9.2" />
  </Svg>
);

export const RulerIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
    <path d="M6.5 8v3M10.5 8v4M14.5 8v3M18.5 8v4" />
  </Svg>
);

export const SignpostIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v2M12 11v10" />
    <path d="M5 5h12l3 3-3 3H5Z" />
  </Svg>
);

export const TimerIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M10 2.5h4M12 6V2.5M12 13.5V10M18.5 7l1.5-1.5" />
  </Svg>
);

export const FlameIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3c.8 3.4 5 5.6 5 10.2a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.4-5 .3 1.8 1.2 2.9 2.3 3.4C12.4 9 11.2 6.3 12 3Z" />
  </Svg>
);

export const DumbbellIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
  </Svg>
);

export const TrendUpIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 17 17 7M9 7h8v8" />
  </Svg>
);

export const TrendDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 7l10 10M17 9v8H9" />
  </Svg>
);

export const TrendFlatIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12h16M15 7l5 5-5 5" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);

export const XIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5.5v13l10.5-6.5z" />
  </Svg>
);

export const EyeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const EyeOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.4M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.9 0 3.5-.6 4.9-1.5" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m15 6-6 6 6 6" />
  </Svg>
);

export const UserIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </Svg>
);

export const TargetIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="0.8" fill="currentColor" />
  </Svg>
);

export const BellIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" />
    <path d="M10 21h4" />
  </Svg>
);

export const GridIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </Svg>
);

export const LogoutIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14" />
    <path d="M10.5 12h10M17 8.5l3.5 3.5-3.5 3.5" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

/** A fork and a knife: logging a meal. */
export const MealIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 3v5.5a3 3 0 0 0 6 0V3M8 3v18" />
    <path d="M18 21V3c-2.2 1.6-3.5 4.3-3.5 7.5V14H18" />
  </Svg>
);

/** A noodle bowl: phở, bún, mì, cháo. */
export const BowlIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z" />
    <path d="M9 20.5h6M14 3.5 9.5 11M18.5 4.5 12 11" />
  </Svg>
);

/** A cup: coffee, tea, milk, juice, beer. */
export const CupIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 8h11v6.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5V8Z" />
    <path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2M12.5 3.5v2" />
  </Svg>
);

/** A bowl of rice: cơm and other plates. */
export const RiceIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" />
    <path d="M6 12a6 4.5 0 0 1 12 0M9 20.5h6" />
  </Svg>
);

/** A solid 24-unit glyph for the tab bar: iOS fills every tab glyph, selected or not. */
function Solid({ className = "size-6", children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

/** Three dots (SF Symbols' ellipsis): a row's trailing "more", which opens what it can do. */
export const MoreIcon = (p: IconProps) => (
  <Solid {...p}>
    <circle cx="5" cy="12" r="1.75" />
    <circle cx="12" cy="12" r="1.75" />
    <circle cx="19" cy="12" r="1.75" />
  </Solid>
);

export const HomeFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M11.3 2.6a1.1 1.1 0 0 1 1.4 0l8.6 7.2c.4.4.2 1.1-.4 1.1H19.5v9.4c0 .6-.5 1.1-1.1 1.1H14.5v-6h-5v6H5.6c-.6 0-1.1-.5-1.1-1.1v-9.4H3.1c-.6 0-.8-.7-.4-1.1Z" />
  </Solid>
);
export const CalendarFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M7.5 2.5c.6 0 1 .4 1 1V4.5h7V3.5a1 1 0 1 1 2 0V4.5h1.5A2.5 2.5 0 0 1 21.5 7v1.5h-19V7A2.5 2.5 0 0 1 5 4.5h1.5V3.5c0-.6.4-1 1-1ZM2.5 10h19v9A2.5 2.5 0 0 1 19 21.5H5A2.5 2.5 0 0 1 2.5 19Z" />
  </Solid>
);
export const ProgressFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M5 2.5A2.5 2.5 0 0 0 2.5 5v14A2.5 2.5 0 0 0 5 21.5h14a2.5 2.5 0 0 0 2.5-2.5V5A2.5 2.5 0 0 0 19 2.5Zm12.7 5.3a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4 0L9 11.9l-2.3 2.3a1 1 0 1 1-1.4-1.4l3-3a1 1 0 0 1 1.4 0l2.3 2.3 4.3-4.3a1 1 0 0 1 1.4 0Z" />
  </Solid>
);
export const BodyFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <circle cx="12" cy="4.6" r="2.6" />
    <path d="M7.2 8.2h9.6a1.7 1.7 0 0 1 1.65 2.1l-1.1 4.5a1.2 1.2 0 0 1-1.15.9h-.6l-.55 5.2a1 1 0 0 1-1 .9h-2.1a1 1 0 0 1-1-.9l-.25-3.6h-.2l-.25 3.6a1 1 0 0 1-1 .9H8.4a1 1 0 0 1-1-.9l-.55-5.2h-.6a1.2 1.2 0 0 1-1.15-.9l-1.1-4.5A1.7 1.7 0 0 1 6.2 8.2z" />
  </Solid>
);

export const BookFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M2.5 5.2c0-.6.4-1.1 1-1.2C6 3.6 8.7 4 11 5.4v15.1C8.6 19.2 6 18.9 3.4 19.4c-.5.1-.9-.3-.9-.8ZM13 5.4C15.3 4 18 3.6 20.5 4c.6.1 1 .6 1 1.2v13.4c0 .5-.4.9-.9.8-2.6-.5-5.2-.2-7.6 1.1Z" />
  </Solid>
);
export const CircleIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
  </Svg>
);
export const CheckCircleFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm4.2 6.3a1 1 0 0 0-1.4.1l-4 4.6-1.6-1.6a1 1 0 1 0-1.4 1.4l2.4 2.4a1 1 0 0 0 1.5-.1l4.6-5.4a1 1 0 0 0-.1-1.4Z" />
  </Solid>
);
export const ArrowUpRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 17 17 7M8 7h9v9" />
  </Svg>
);
export const FirstAidIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="7" width="17" height="13" rx="3" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M12 10.5v6M9 13.5h6" />
  </Svg>
);
export const SwapIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5" />
  </Svg>
);
export const BandaidsIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-35 12 12)" />
    <path d="M10.5 10.5h.01M13.5 13.5h.01M10.5 13.5h.01M13.5 10.5h.01" />
  </Svg>
);
export const MicIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
  </Svg>
);
/** Solid glyphs, as SF Symbols' .fill: the session card's mark and its play button. */
export const DumbbellFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <rect x="0.75" y="8.25" width="3.25" height="7.5" rx="1.4" />
    <rect x="4.5" y="5" width="4" height="14" rx="1.6" />
    <rect x="8" y="10.5" width="8" height="3" rx="1" />
    <rect x="15.5" y="5" width="4" height="14" rx="1.6" />
    <rect x="20" y="8.25" width="3.25" height="7.5" rx="1.4" />
  </Solid>
);

export const PlayFillIcon = (p: IconProps) => (
  <Solid {...p}>
    <path d="M7.5 4.9v14.2a1.1 1.1 0 0 0 1.68.93l11.2-7.1a1.1 1.1 0 0 0 0-1.86l-11.2-7.1A1.1 1.1 0 0 0 7.5 4.9Z" />
  </Solid>
);

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" />
  </Svg>
);

export const ShoeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 16.5c0-3.4.8-6.6 1.8-8.8l3.2.9c.6 2 2.6 3.4 5.4 3.4h2.4a4 4 0 0 1 4 4v.5Z" />
    <path d="M3.5 19.5h17" />
  </Svg>
);

export const QuestionIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2.1-2.4 3.7" />
    <path d="M12 17.2h.01" />
  </Svg>
);

/** An "i" in a circle (SF Symbols' info.circle): the mark of a row that opens an explanation. */
export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11.2v5.3" />
    <path d="M12 7.7h.01" />
  </Svg>
);

export const ChatIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20.5 11.5c0 4.14-3.8 7.5-8.5 7.5a9.6 9.6 0 0 1-3.2-.54L4 20l1.3-3.7a6.9 6.9 0 0 1-1.8-4.8C3.5 7.36 7.3 4 12 4s8.5 3.36 8.5 7.5Z" />
    <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" />
  </Svg>
);
export const ArrowUpIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);
/** Skip to the next one: a play head against a bar ("Bỏ qua buổi này"). */
export const SkipIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 5.5v13l9-6.5-9-6.5ZM18 5.5v13" />
  </Svg>
);
