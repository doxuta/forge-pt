import { exerciseById, videoFor } from "@forge/content";
import { useOnline } from "./OfflineBadge.tsx";

/** A link out to the exercise's demo video on YouTube; nothing is embedded or downloaded. */
export function VideoLink({ exerciseId }: { exerciseId: string }) {
  const online = useOnline();
  const ex = exerciseById(exerciseId);
  // videoFor throws on an unknown id; a stale stored plan must not crash the workout screen.
  if (!ex) return null;
  const note = online ? "" : " (cần mạng)";
  return (
    <a
      href={videoFor(exerciseId).url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Xem video mẫu – ${ex.nameVi}${note}`}
      className="inline-flex min-h-11 items-center text-accent underline"
    >
      {`Xem video mẫu${note}`}
    </a>
  );
}
