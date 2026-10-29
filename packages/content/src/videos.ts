import { exerciseById } from "./exercises.ts";
import data from "./videos.json" with { type: "json" };

export type ExerciseVideo = {
  youtubeId: string;
  title: string;
  channel: string;
  lang: "vi" | "en" | "other";
};

const VIDEOS: Readonly<Record<string, ExerciseVideo>> = data as Record<string, ExerciseVideo>;

// A link, plus a privacy-enhanced embed (youtube-nocookie, loaded only when tapped) for curated
// videos. Without a curated id we fall back to a YouTube search on the English name and no embed.
// `table` is injectable so the fallback is testable against a real catalog id.
export function videoFor(
  exerciseId: string,
  table: Readonly<Record<string, ExerciseVideo>> = VIDEOS,
): { url: string; video: ExerciseVideo | null; embedUrl: string | null } {
  const exercise = exerciseById(exerciseId);
  if (!exercise) throw new Error(`unknown exercise id: ${exerciseId}`);
  const video = table[exerciseId] ?? null;
  const url = video
    ? `https://www.youtube.com/watch?v=${video.youtubeId}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise.nameEn} form`)}`;
  const embedUrl = video
    ? `https://www.youtube-nocookie.com/embed/${video.youtubeId}?playsinline=1`
    : null;
  return { url, video, embedUrl };
}
