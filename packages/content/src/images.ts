import { exerciseById } from "./exercises.ts";

// Pinned free-exercise-db commit (same as the import script). Photos are linked, never copied
// into the repo; see LICENSES.md for the personal-use decision.
const COMMIT = "f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5";
const BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${COMMIT}/exercises`;

/**
 * Photos borrowed for exercises without their own upstream entry, checked by eye on 2026-10-29
 * (library/data/images-proposal.json; the last two on 2026-11-04). "exact" shows the same exercise under another upstream name;
 * "close" a near variant, captioned as such. Kept apart from exercises.json: the import script
 * rewrites nameEn from upstreamId.
 */
const NEAR_PHOTOS: Readonly<Record<string, { upstreamId: string; fit: "exact" | "close" }>> = {
  "kettlebell-goblet-squat": { upstreamId: "Goblet_Squat", fit: "exact" },
  "cable-curl": { upstreamId: "Standing_Biceps_Cable_Curl", fit: "exact" },
  "cable-woodchop": { upstreamId: "Standing_Cable_Wood_Chop", fit: "exact" },
  "bulgarian-split-squat": { upstreamId: "Split_Squat_with_Dumbbells", fit: "exact" },
  "bodyweight-bulgarian-split-squat": { upstreamId: "Split_Squat_with_Dumbbells", fit: "close" },
  "dumbbell-romanian-deadlift": { upstreamId: "Stiff-Legged_Dumbbell_Deadlift", fit: "close" },
  "single-leg-romanian-deadlift": { upstreamId: "Kettlebell_One-Legged_Deadlift", fit: "close" },
  "dumbbell-walking-lunge": { upstreamId: "Dumbbell_Lunges", fit: "close" },
  "smith-machine-split-squat": { upstreamId: "Smith_Single-Leg_Split_Squat", fit: "close" },
  "kettlebell-overhead-press": {
    upstreamId: "One-Arm_Kettlebell_Military_Press_To_The_Side",
    fit: "close",
  },
  "dumbbell-sumo-squat": { upstreamId: "Plie_Dumbbell_Squat", fit: "exact" },
  "close-grip-push-up": { upstreamId: "Close-Grip_Push-Up_off_of_a_Dumbbell", fit: "close" },
};

// Start and end position photos; [] for exercises without a photo (or an unknown id).
export function imagesFor(exerciseId: string): string[] {
  const upstreamId = exerciseById(exerciseId)?.upstreamId ?? NEAR_PHOTOS[exerciseId]?.upstreamId;
  return upstreamId ? [`${BASE}/${upstreamId}/0.jpg`, `${BASE}/${upstreamId}/1.jpg`] : [];
}

/** A caption for photos of a near variant, else null. */
export const photoNoteFor = (exerciseId: string): string | null =>
  NEAR_PHOTOS[exerciseId]?.fit === "close" ? "ảnh biến thể gần giống" : null;
