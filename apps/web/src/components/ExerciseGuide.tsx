import { exerciseById, GUIDE_FOOTER_VI, guideFor, videoFor } from "@forge/content";
import { useState } from "react";
import { useOnline } from "../lib/online.ts";
import { ExerciseImages } from "./ExerciseImages.tsx";
import { PlayIcon, XIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";

/**
 * The demo video, embedded from youtube-nocookie only once tapped (nothing loads, and YouTube sets
 * no cookie, before that), plus a plain link out to YouTube.
 */
export function ExerciseVideo({ exerciseId }: { exerciseId: string }) {
  const online = useOnline();
  const [playing, setPlaying] = useState(false);
  const ex = exerciseById(exerciseId);
  // videoFor throws on an unknown id; a stale stored plan must not crash the screen.
  if (!ex) return null;
  const { url, embedUrl } = videoFor(exerciseId);
  const note = online ? "" : " (cần mạng)";
  return (
    <div className="space-y-1">
      {playing && embedUrl ? (
        <iframe
          src={embedUrl}
          title={`Video mẫu – ${ex.nameVi}`}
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
            className="flex min-h-11 items-center gap-2 font-semibold text-ink disabled:text-text-2"
          >
            <PlayIcon className="size-5" />
            {`Xem video mẫu${note}`}
          </button>
        )
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Mở trên YouTube – ${ex.nameVi}${note}`}
        className="inline-flex min-h-11 items-center text-ink"
      >
        {`Mở trên YouTube${note}`}
      </a>
    </div>
  );
}

/** "Hướng dẫn": photos, video, cues and the guide (set-up, mistakes, breathing, safety). */
export function ExerciseGuideSheet({
  exerciseId,
  onClose,
}: {
  exerciseId: string;
  onClose: () => void;
}) {
  const ex = exerciseById(exerciseId);
  const guide = guideFor(exerciseId);
  const name = ex?.nameVi ?? exerciseId;
  const section = (title: string, lines: string[], ordered = false) => {
    const List = ordered ? "ol" : "ul";
    return (
      lines.length > 0 && (
        <section className="px-4 pt-4">
          <h3 className="font-semibold">{title}</h3>
          <List className={`mt-1 space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </List>
        </section>
      )
    );
  };
  return (
    <ModalSheet label={`Hướng dẫn – ${name}`} onClose={onClose}>
      <div className="max-h-[85vh] overflow-y-auto pb-6">
        <div className="flex items-start justify-between gap-2 pr-2">
          <SheetTitle>{name}</SheetTitle>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="mt-3 flex size-11 shrink-0 items-center justify-center text-text-2"
          >
            <XIcon className="size-6" />
          </button>
        </div>
        <ExerciseImages exerciseId={exerciseId} size="loop" className="px-4 pt-3" />
        <div className="px-4 pt-2">
          <ExerciseVideo exerciseId={exerciseId} />
        </div>
        {section("Cách làm", ex?.cuesVi ?? [], true)}
        {guide && (
          <>
            {section("Chuẩn bị", guide.setupVi)}
            {section("Lỗi hay gặp", guide.mistakesVi)}
            {section("Thở", [guide.breathingVi])}
            {section("An toàn", [guide.safetyVi])}
          </>
        )}
        <p className="px-4 pt-4 text-[15px] text-text-2">{GUIDE_FOOTER_VI}</p>
      </div>
    </ModalSheet>
  );
}
