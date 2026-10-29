import { exerciseById, imagesFor, photoNoteFor } from "@forge/content";
import { useState } from "react";

// Two lg photos plus the gap fit a 375pt phone inside the page's 1rem gutters.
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
  const name = exerciseById(exerciseId)?.nameVi ?? exerciseId;
  const { box, px } = SIZE[size];
  const decorative = size === "sm";
  const note = size === "loop" ? photoNoteFor(exerciseId) : null;
  const photos = srcs.map((src) => (
    <img
      key={src}
      src={src}
      alt={decorative ? "" : `${name} — tư thế ${src.endsWith("/0.jpg") ? "đầu" : "cuối"}`}
      loading="lazy"
      // CORS (jsDelivr allows any origin): the service worker then caches a readable 200,
      // not an opaque response that Chrome pads in the storage quota.
      crossOrigin="anonymous"
      width={px}
      height={(px * 3) / 4}
      // contain, not cover: a cropped photo can cut off the feet or the bar.
      className={`${box} aspect-[4/3] bg-white object-contain`}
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
      {note && <figcaption className="mt-1 t-foot text-text-2">{note}</figcaption>}
    </figure>
  );
}

/** The first photo of an exercise at 48×36 for a list row; an empty box when it has none. */
export function ExerciseThumb({ exerciseId }: { exerciseId: string }) {
  const [failed, setFailed] = useState(false);
  const src = imagesFor(exerciseId)[0];
  return (
    <span
      aria-hidden="true"
      className="block h-9 w-12 shrink-0 overflow-hidden rounded-lg bg-white"
    >
      {src && !failed && (
        <img
          src={src}
          alt=""
          loading="lazy"
          crossOrigin="anonymous"
          width={48}
          height={36}
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
