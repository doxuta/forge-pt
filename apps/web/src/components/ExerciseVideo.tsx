import { exerciseById, videoFor } from "@forge/content";
import { useState } from "react";
import { exName, t } from "../lib/i18n.ts";
import { useOnline } from "../lib/online.ts";
import { PlayIcon } from "./icons.tsx";

/**
 * The demo video (on an exercise's page), embedded from youtube-nocookie only once tapped (nothing loads, and YouTube sets
 * no cookie, before that), plus a plain link out to YouTube.
 */
export function ExerciseVideo({ exerciseId }: { exerciseId: string }) {
  const online = useOnline();
  const [playing, setPlaying] = useState(false);
  const ex = exerciseById(exerciseId);
  // videoFor throws on an unknown id; a stale stored plan must not crash the screen.
  if (!ex) return null;
  const { url, embedUrl } = videoFor(exerciseId);
  const name = exName(ex, exerciseId);
  return (
    <div className="space-y-1">
      {playing && embedUrl ? (
        <iframe
          src={embedUrl}
          title={t("Video mẫu – {name}", { name })}
          className="aspect-video w-full rounded-lg bg-black"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          // YouTube refuses embeds that send no referrer.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        embedUrl && (
          <button
            type="button"
            disabled={!online}
            onClick={() => setPlaying(true)}
            className="press-dim flex min-h-11 items-center gap-2 font-semibold text-ink disabled:text-text-2"
          >
            <PlayIcon className="size-5" />
            {online ? t("Xem video mẫu") : t("Xem video mẫu (cần mạng)")}
          </button>
        )
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={
          online
            ? t("Mở trên YouTube – {name}", { name })
            : t("Mở trên YouTube – {name} (cần mạng)", { name })
        }
        className="inline-flex min-h-11 items-center text-ink"
      >
        {online ? t("Mở trên YouTube") : t("Mở trên YouTube (cần mạng)")}
      </a>
    </div>
  );
}
