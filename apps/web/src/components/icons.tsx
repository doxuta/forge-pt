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
