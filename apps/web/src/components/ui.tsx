import { Link } from "@tanstack/react-router";
import { ListItem } from "konsta/react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { t } from "../lib/i18n.ts";
import { ChevronRightIcon, InfoIcon } from "./icons.tsx";

/**
 * A data group's name. The five old names fold into the three system hues (spec D2): kcal and
 * protein are nutrition (green), workout and streak are training (blue), weight is body (indigo).
 * ponytail: callers still pass the old names; rename at call sites when each screen is redone.
 */
export type Tone = "kcal" | "protein" | "workout" | "weight" | "streak";
type Icon = ComponentType<{ className?: string }>;

// Literal class names, so Tailwind finds them.
/** A tone's mark colour: glyphs, progress bars and chart marks (never big numbers or surfaces). */
export const TONE_TEXT: Record<Tone, string> = {
  kcal: "text-nutrition",
  protein: "text-protein",
  workout: "text-training",
  weight: "text-body",
  streak: "text-training",
};
/**
 * A tone's AA shade for a figure on a card: as Fitness sets "191" in its hue under a title in the
 * label colour (2026-11-03, the owner's call; the figures were in the label colour before).
 */
export const TONE_FIGURE: Record<Tone, string> = {
  kcal: "text-nutrition-text",
  protein: "text-protein-text",
  workout: "text-training-text",
  weight: "text-body-text",
  streak: "text-training-text",
};

/** A tone's hue at 15 %, the disc behind an empty state's glyph (as ExerciseCover's own). */
const TONE_SOFT: Record<Tone, string> = {
  kcal: "bg-nutrition/15",
  protein: "bg-protein/15",
  workout: "bg-training/15",
  weight: "bg-body/15",
  streak: "bg-training/15",
};

/**
 * An empty area with a job: its metric's glyph on a soft disc, one sentence in the label colour,
 * and the one action that fills it, in the tint. Where nothing was logged or measured yet the app
 * must pull, not show a grey sentence (critique 2026-11-11). Goes inside a card; without `action`
 * it only says what is missing.
 */
export function EmptyState({
  Icon,
  tone,
  action,
  children,
}: {
  Icon: Icon;
  tone: Tone;
  action?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${TONE_SOFT[tone]} ${TONE_TEXT[tone]}`}
      >
        <Icon className="size-[22px]" />
      </span>
      <div className="min-w-0 flex-1">
        {/* min-h-10: one line sits level with the disc. */}
        <div className="flex min-h-10 items-center">
          <p className="t-sub text-text">{children}</p>
        </div>
        {action && (
          <button
            type="button"
            className="press-dim -mb-2 min-h-11 text-left t-body font-semibold text-ink"
            onClick={action.onClick}
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** A card: the card colour, 24px corners (concentric with Konsta's inset lists), 16px padding. */
export function Panel({ className = "", children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={`mx-[var(--margin)] my-6 rounded-3xl bg-card p-4 ${className}`} {...rest}>
      {children}
    </section>
  );
}

/** A half-width tile of Hôm nay's grid: the card colour, a column whose last child sits at the foot. */
export const TILE = "flex min-h-[120px] min-w-0 flex-col rounded-3xl bg-card p-4";

/**
 * A section of a screen: an outside header aligned with the text inside the cards (margin + 16),
 * an optional plain action on its right, the content, and a footnote. `list` picks the Settings
 * style header (17 semibold, secondary) over the dashboard one (22 bold).
 */
export function Section({
  id,
  title,
  action,
  footer,
  list = false,
  className = "",
  children,
}: {
  id?: string;
  title?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  list?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={title && id ? id : undefined}
      className={`mt-8 first-of-type:mt-6 ${className}`}
    >
      {title && (
        <div className="mb-2 flex items-baseline justify-between gap-3 px-[calc(var(--margin)+16px)]">
          <h2 id={id} className={list ? "t-head text-text-2" : "t-title2"}>
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
      {footer && (
        <div className="mt-2 px-[calc(var(--margin)+16px)] t-foot text-text-2">{footer}</div>
      )}
    </section>
  );
}

/** Kept for older screens: a dashboard section title on its own. */
export function GroupTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-8 mb-2 px-[calc(var(--margin)+16px)] t-title2">
      {children}
    </h2>
  );
}

/** A bare glyph in its group's mark colour, no disc behind it. Decorative. */
export function IconDisc({ Icon, tone }: { Icon: Icon; tone: Tone; size?: "sm" | "md" | "lg" }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center ${TONE_TEXT[tone]}`}>
      <Icon className="size-[17px]" />
    </span>
  );
}

const TILES = {
  gray: "bg-tile-gray",
  green: "bg-tile-green",
  blue: "bg-tile-blue",
  indigo: "bg-tile-indigo",
  teal: "bg-tile-teal",
  red: "bg-tile-red",
} as const;
export type TileColour = keyof typeof TILES;

/** A white glyph on a solid 29px rounded square, as in iOS Settings. Decorative. */
export function IconTile({ Icon, tile = "gray" }: { Icon: Icon; tile?: TileColour }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-[29px] shrink-0 items-center justify-center rounded-[7px] text-white ${TILES[tile]}`}
    >
      <Icon className="size-[18px]" />
    </span>
  );
}

/**
 * A card's own heading row, as on Fitness's tiles: a 17px glyph in the group's hue, the name in the
 * label colour (h2), and an optional action on the right.
 */
export function CardHeader({
  id,
  Icon,
  tone,
  title,
  action,
}: {
  id: string;
  Icon: Icon;
  tone: Tone;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-6 items-center gap-1.5">
      <IconDisc Icon={Icon} tone={tone} />
      <h2 id={id} className="min-w-0 flex-1 t-head text-text">
        {title}
      </h2>
      {action}
    </div>
  );
}

/** A tile's way in, as Fitness marks it: a chevron on a grey disc. */
export function ChevronCircle() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill-3 text-text-2"
    >
      <ChevronRightIcon className="size-4" />
    </span>
  );
}

const GLASS_BTN =
  "press-sink flex size-11 shrink-0 items-center justify-center rounded-full text-text [&_svg]:size-5";

/** A round 44pt glass control for a top bar. `aria-label` names it; the glyph is decorative. */
export function GlassButton({
  prominent = false,
  className = "",
  children,
  ...rest
}: ComponentProps<"button"> & { "aria-label": string; prominent?: boolean }) {
  return (
    <button
      type="button"
      className={`${GLASS_BTN} ${prominent ? "bg-tint text-white disabled:bg-fill-2 disabled:text-text-3" : "glass"} ${className}`}
      // Keep the focus where it is: on iOS a tap that blurs a field closes the keyboard, the sheet
      // slides down under the finger, and the click lands beside the button (a second tap needed).
      onMouseDown={(e) => e.preventDefault()}
      {...rest}
    >
      {children}
    </button>
  );
}

/** The same control as a link (the settings gear). */
export function GlassLink({
  label,
  children,
  ...rest
}: ComponentProps<typeof Link> & { label: string; children: ReactNode }) {
  return (
    <Link aria-label={label} className={`${GLASS_BTN} glass`} {...rest}>
      {children}
    </Link>
  );
}

/** Several top-bar controls sharing one glass capsule, no dividers. */
export function GlassGroup({ children }: { children: ReactNode }) {
  return (
    <div className="glass flex h-11 items-center rounded-full [&>*]:bg-transparent! [&>*]:shadow-none! [&>*]:backdrop-filter-none!">
      {children}
    </div>
  );
}

/**
 * A form row as Health's Add Data: the label on the left, the value typed on the right. The whole
 * row is the label of the input (Konsta renders it as a <label>), so a tap anywhere on it focuses
 * the field, and the field itself is 44pt tall. Put it in a List.
 *
 * `unit` is written after the value ("cm") and read as part of the field's name ("Lần 1 (cm)").
 * `quiet` sets the label in the secondary colour, for a row repeated under a heading that already
 * names it ("Lần 1", "Lần 2" under "Ngực"): the typed value is then the one bright thing in the
 * row. The placeholder is in the secondary colour too: text-3 was 2.5:1 on a dark card and 1.7:1
 * on a white one, for numbers people must read.
 */
export function FieldRow({
  id,
  label,
  unit,
  quiet = false,
  className = "",
  ...input
}: Omit<ComponentProps<"input">, "id"> & {
  id: string;
  label: string;
  unit?: string;
  quiet?: boolean;
}) {
  return (
    <ListItem
      label
      title={
        <span id={`${id}-label`} className={quiet ? "text-text-2" : ""}>
          {label}
        </span>
      }
      after={
        <>
          <input
            id={id}
            // With a unit the name says it once ("Lần 1 (cm)"); the suffix itself is decorative.
            {...(unit
              ? { "aria-label": `${label} (${unit})` }
              : { "aria-labelledby": `${id}-label` })}
            // -my-3: 44pt to the finger and to the audit without making the row taller.
            className={`-my-3 h-11 w-32 bg-transparent text-right t-body text-text outline-none placeholder:text-text-2 ${className}`}
            {...input}
          />
          {unit && (
            <span aria-hidden="true" className="ml-1.5 t-body text-text-2">
              {unit}
            </span>
          )}
        </>
      }
    />
  );
}

/**
 * One navigation row in a card of its own, as a row of iOS Settings: the words in the label colour
 * and a chevron at the right ("Phân tích cơ thể", "Kho bài tập", a sheet's "Tìm hiểu thêm …").
 * `sheet` puts the card on the sheet's own card colour. Not in the tint: that is kept for what
 * changes data (ActionRow), so the one real action of a screen stands out (2026-11-11).
 */
export function LinkRow({
  sheet = false,
  className = "",
  children,
  ...rest
}: ComponentProps<"button"> & { sheet?: boolean }) {
  return (
    <div className={`rows ${sheet ? "bg-sheet-card!" : ""} ${className}`}>
      <div>
        <button type="button" className="row min-h-11 text-text" {...rest}>
          <span className="min-w-0 flex-1">{children}</span>
          <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
        </button>
      </div>
    </div>
  );
}

/**
 * A card's quiet last row: what opens the explanation behind the card ("Tìm hiểu thêm về …",
 * "Cách Forge …"), as Fitness ends a card with "Show More". An info glyph, the words in the
 * secondary colour and a chevron, under the card's hairline: one card where there were two, and
 * never the tint. It closes any card that clips its corners (`.rows` and the like); `padded` fits
 * it to the foot of a card with 16px padding (Panel and the like), edge to edge.
 */
export function MoreRow({
  padded = false,
  children,
  ...rest
}: ComponentProps<"button"> & { padded?: boolean }) {
  return (
    <div className={padded ? "-mx-4 mt-4 -mb-4" : ""}>
      {/* In a padded card the hairline keeps the card's padding on both sides, as its other
          dividers do; in a list card it starts at the text and runs to the edge (.more-row). */}
      {padded && <div aria-hidden="true" className="mx-4 h-px bg-separator" />}
      <button
        type="button"
        className={`flex min-h-11 w-full items-center gap-2 px-4 py-3 text-left t-sub text-text-2 active:bg-fill-4 ${padded ? "rounded-b-3xl" : "more-row"}`}
        {...rest}
      >
        <InfoIcon className="size-[17px] shrink-0" />
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
      </button>
    </div>
  );
}

/** One action in a card of its own, in the tint ("Đo vòng eo"): no chevron, as it does something. */
export function ActionRow({
  sheet = false,
  className = "",
  children,
  ...rest
}: ComponentProps<"button"> & { sheet?: boolean }) {
  return (
    <div className={`rows ${sheet ? "bg-sheet-card!" : ""} ${className}`}>
      <div>
        <button type="button" className="row min-h-11 text-ink" {...rest}>
          {children}
        </button>
      </div>
    </div>
  );
}

/** Numbered or plain lines as the rows of an inset list. */
export function TextRows({ lines, numbered = false }: { lines: string[]; numbered?: boolean }) {
  return (
    <ul className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
      {lines.map((line, i) => (
        <li key={line} className="flex gap-3 px-4 py-3 [&+&]:border-t [&+&]:border-separator">
          {numbered && <span className="w-4 shrink-0 t-sub text-text-2 num">{i + 1}</span>}
          <span className="min-w-0 flex-1 t-body">{t(line)}</span>
        </li>
      ))}
    </ul>
  );
}
