import type { ComponentProps, ComponentType, ReactNode } from "react";

/** The five activity colours (styles.css). */
export type Tone = "kcal" | "protein" | "workout" | "weight" | "streak";
type Icon = ComponentType<{ className?: string }>;

// Literal class names, so Tailwind finds them.
const TINT: Record<Tone, string> = {
  kcal: "bg-kcal/15 text-kcal",
  protein: "bg-protein/15 text-protein",
  workout: "bg-workout/15 text-workout",
  weight: "bg-weight/15 text-weight",
  streak: "bg-streak/15 text-streak",
};
const SOLID: Record<Tone, string> = {
  kcal: "bg-kcal-tile",
  protein: "bg-protein-tile",
  workout: "bg-workout-tile",
  weight: "bg-weight-tile",
  streak: "bg-streak-tile",
};
/** A tone's own colour as text: for icons and figures of 24px bold and up only. */
export const TONE_TEXT: Record<Tone, string> = {
  kcal: "text-kcal",
  protein: "text-protein",
  workout: "text-workout",
  weight: "text-weight",
  streak: "text-streak",
};
/** Hero gradients, from the deep shade to a darker one: white text is 6:1 or more at both ends. */
export const TONE_HERO: Record<Tone, string> = {
  kcal: "from-kcal-deep to-[color-mix(in_oklab,var(--color-kcal-deep)_70%,black)]",
  protein: "from-protein-deep to-[color-mix(in_oklab,var(--color-protein-deep)_70%,black)]",
  workout: "from-workout-deep to-[color-mix(in_oklab,var(--color-workout-deep)_70%,black)]",
  weight: "from-weight-deep to-[color-mix(in_oklab,var(--color-weight-deep)_70%,black)]",
  streak: "from-streak-deep to-[color-mix(in_oklab,var(--color-streak-deep)_70%,black)]",
};
/** The deep shade as text: a white button's label on a hero. */
export const TONE_DEEP_TEXT: Record<Tone, string> = {
  kcal: "text-kcal-deep",
  protein: "text-protein-deep",
  workout: "text-workout-deep",
  weight: "text-weight-deep",
  streak: "text-streak-deep",
};

/**
 * A card (spec B.3): the card colour, 20 px corners, 16 px padding, no border or shadow. It eases
 * in once when it first shows (styles.css, motion-safe only).
 */
export function Panel({ className = "", children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={`card-in mx-safe-4 my-3 rounded-[20px] bg-card p-4 ${className}`} {...rest}>
      {children}
    </section>
  );
}

/** A half-width tile of Hôm nay's grid: the card colour, a column whose last child sits at the foot. */
export const TILE = "flex min-w-0 flex-col rounded-[20px] bg-card p-4";

/** A group's title above its cards, like "Nổi bật" in Sức khỏe: 20/25 bold. */
export function GroupTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="px-safe-4 pt-5 pb-0.5 text-[20px] leading-[25px] font-bold">
      {children}
    </h2>
  );
}

/** An icon in its colour on a round tint of it. Decorative: the text beside it names the thing. */
export function IconDisc({
  Icon,
  tone,
  size = "md",
}: {
  Icon: Icon;
  tone: Tone;
  size?: "sm" | "md" | "lg";
}) {
  const box = size === "sm" ? "size-7" : size === "md" ? "size-9" : "size-11";
  const glyph = size === "sm" ? "size-4" : size === "md" ? "size-5" : "size-6";
  return (
    <span
      aria-hidden="true"
      className={`flex ${box} shrink-0 items-center justify-center rounded-full ${TINT[tone]}`}
    >
      <Icon className={glyph} />
    </span>
  );
}

/**
 * A white glyph on a solid rounded square, as in iOS Settings (29 px, 7 px corners); `lg` is the
 * 40 px shortcut tile. Decorative: the text beside it names the thing.
 */
export function IconTile({
  Icon,
  tone,
  size = "sm",
}: {
  Icon: Icon;
  tone: Tone;
  size?: "sm" | "lg";
}) {
  const box = size === "sm" ? "size-[29px] rounded-[7px]" : "size-10 rounded-[10px]";
  return (
    <span
      aria-hidden="true"
      className={`flex ${box} shrink-0 items-center justify-center text-white ${SOLID[tone]}`}
    >
      <Icon className={size === "sm" ? "size-[18px]" : "size-6"} />
    </span>
  );
}

/** A card's own heading row: a tinted icon, the title (h2), and an optional action on the right. */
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
    <div className="-mt-1 flex min-h-11 items-center gap-2.5">
      <IconDisc Icon={Icon} tone={tone} size="sm" />
      <h2 id={id} className="min-w-0 flex-1 text-[17px] leading-[22px] font-semibold">
        {title}
      </h2>
      {action}
    </div>
  );
}
