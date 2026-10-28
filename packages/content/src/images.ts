import { exerciseById } from "./exercises.ts";

// Pinned free-exercise-db commit (same as the import script). Photos are linked, never copied
// into the repo; see LICENSES.md for the personal-use decision.
const COMMIT = "f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5";
const BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/exercises`;

// Start and end position photos; [] for exercises without an upstream id (or an unknown id).
export function imagesFor(exerciseId: string): string[] {
  const upstreamId = exerciseById(exerciseId)?.upstreamId;
  return upstreamId ? [`${BASE}/${upstreamId}/0.jpg`, `${BASE}/${upstreamId}/1.jpg`] : [];
}
