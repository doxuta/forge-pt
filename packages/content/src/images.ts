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
  // Plyo and core rows (spec §4.6), one frame each viewed on 2026-11-08, but cone hops: the upstream
  // drill itself under a shorter name (frame not viewed). Flat_Bench shows a bench, Russian_Twist a
  // plate and anchored feet, Farmers_Walk a loaded frame, so those are close and their cues say so.
  "drop-freeze": { upstreamId: "Depth_Jump_Leap", fit: "close" },
  "cone-hops": { upstreamId: "Front_Cone_Hops_or_hurdle_hops", fit: "exact" },
  "depth-jump": { upstreamId: "Linear_Depth_Jump", fit: "close" },
  "kneeling-plyo-push-up": { upstreamId: "Plyo_Push-up", fit: "close" },
  "incline-plyo-push-up": { upstreamId: "Plyo_Push-up", fit: "close" },
  "kettlebell-swing": { upstreamId: "One-Arm_Kettlebell_Swings", fit: "close" },
  "side-plank": { upstreamId: "Side_Bridge", fit: "exact" },
  "suitcase-carry": { upstreamId: "Farmers_Walk", fit: "close" },
  "bicycle-crunch": { upstreamId: "Air_Bike", fit: "exact" },
  "rkc-plank": { upstreamId: "Plank", fit: "close" },
  "ab-wheel-rollout": { upstreamId: "Ab_Roller", fit: "exact" },
  "copenhagen-plank": { upstreamId: "Side_Bridge", fit: "close" },
  "body-saw": { upstreamId: "Plank", fit: "close" },
  "farmer-carry": { upstreamId: "Farmers_Walk", fit: "close" },
  "mcgill-curl-up": { upstreamId: "Crunches", fit: "close" },
  "decline-sit-up": { upstreamId: "Decline_Crunch", fit: "close" },
  "lying-leg-raise": { upstreamId: "Flat_Bench_Lying_Leg_Raise", fit: "close" },
  "push-up-walkout": { upstreamId: "Inchworm", fit: "close" },
  "v-up": { upstreamId: "Jackknife_Sit-Up", fit: "exact" },
  "russian-twist": { upstreamId: "Russian_Twist", fit: "close" },
};

// Start and end position photos; [] for exercises without a photo (or an unknown id).
export function imagesFor(exerciseId: string): string[] {
  const upstreamId = exerciseById(exerciseId)?.upstreamId ?? NEAR_PHOTOS[exerciseId]?.upstreamId;
  return upstreamId ? [`${BASE}/${upstreamId}/0.jpg`, `${BASE}/${upstreamId}/1.jpg`] : [];
}

/** A caption for photos of a near variant, else null. */
export const photoNoteFor = (exerciseId: string): string | null =>
  NEAR_PHOTOS[exerciseId]?.fit === "close" ? "ảnh biến thể gần giống" : null;
