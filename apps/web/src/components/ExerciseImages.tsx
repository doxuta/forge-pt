import { exerciseById, imagesFor, photoNoteFor } from "@forge/content";
import { useState } from "react";
import { exName, t } from "../lib/i18n.ts";
import { DumbbellIcon } from "./icons.tsx";

// Two lg photos plus the gap fit a 375pt phone inside the page's 1rem gutters. The photos are 3:2
// (a few 2:3): a 3:2 box filled edge to edge, never a smaller photo on white bars.
const SIZE = {
  lg: { box: "w-36 rounded-lg", px: 144 },
  sm: { box: "w-10 rounded", px: 40 },
  // One frame wide: the two photos take turns in it (styles.css .pose-loop).
  loop: { box: "w-full rounded-lg", px: 160 },
} as const;

/**
 * Start and end position photos; nothing when the exercise has none. `loop` shows them in turn
 * like a GIF (side by side under Reduce Motion), with the caption of a near-variant photo. `sm` is
 * a decorative thumbnail beside the exercise's name, so it stays out of the accessible name.
 */
export function ExerciseImages({
  exerciseId,
  size,
  className = "",
}: {
  exerciseId: string;
  size: "lg" | "sm" | "loop";
  className?: string;
}) {
  // By src, so a photo that failed stays hidden only for that exercise.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const srcs = imagesFor(exerciseId).filter((src) => !failed.has(src));
  if (srcs.length === 0) return null;
  const name = exName(exerciseById(exerciseId), exerciseId);
  const { box, px } = SIZE[size];
  const decorative = size === "sm";
  const note = size === "loop" ? photoNoteFor(exerciseId) : null;
  const photos = srcs.map((src) => (
    <img
      key={src}
      src={src}
      alt={
        decorative
          ? ""
          : t(src.endsWith("/0.jpg") ? "{name} — tư thế đầu" : "{name} — tư thế cuối", { name })
      }
      loading="lazy"
      // CORS (jsDelivr allows any origin): the service worker then caches a readable 200,
      // not an opaque response that Chrome pads in the storage quota.
      crossOrigin="anonymous"
      width={px}
      height={(px * 2) / 3}
      // The loop shows the whole photo at its own shape; a thumbnail fills its 3:2 box.
      className={size === "loop" ? `${box} h-auto` : `${box} aspect-[3/2] object-cover`}
      onError={() => setFailed((prev) => new Set(prev).add(src))}
    />
  ));
  if (size !== "loop")
    return (
      <span className={`flex shrink-0 gap-2 ${className}`} aria-hidden={decorative || undefined}>
        {photos}
      </span>
    );
  return (
    <figure className={className}>
      <span className="pose-loop">{photos}</span>
      {note && <figcaption className="mt-1 t-foot text-text-2">{t(note)}</figcaption>}
    </figure>
  );
}

/**
 * An exercise's first photo filling a box (3:2 by default) edge to edge, for a card or a hero; the
 * dumbbell on a training tint when it has none or the photo fails. Decorative: the name is beside it.
 */
export function ExerciseCover({
  exerciseId,
  className = "",
  aspect = "aspect-[3/2]",
}: {
  exerciseId: string;
  className?: string;
  aspect?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = imagesFor(exerciseId)[0];
  if (!src || failed)
    return (
      <span
        aria-hidden="true"
        className={`flex items-center justify-center bg-training/15 text-training-text ${aspect} ${className}`}
      >
        <DumbbellIcon className="size-1/3" />
      </span>
    );
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      crossOrigin="anonymous"
      width={300}
      height={200}
      className={`object-cover ${aspect} ${className}`}
      onError={() => setFailed(true)}
    />
  );
}
