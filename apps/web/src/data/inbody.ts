import type { InBodyAdvice, InBodyDraft, InBodyExtract, InBodyScan, WeighIn } from "@forge/engine";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { ApiError, api, postJson } from "../lib/api.ts";

/** GET /api/inbody: the owner's scans, newest first, and the reading of the latest (null with none). */
export type InBodyView = { scans: InBodyScan[]; advice: InBodyAdvice | null };

/** An older scan from a sheet's history strip: weight, skeletal muscle and percent fat only. */
export type InBodyPast = InBodyExtract["history"][number];

export const inbodyQueryOptions = queryOptions({
  queryKey: ["inbody"],
  queryFn: () => api<InBodyView>("/api/inbody"),
});

/** The long side of the photo sent to be read: the sheet's small print stays sharp at a few hundred kB. */
const MAX_SIDE = 1600;

/**
 * A photo as a JPEG data URL, its long side at most `maxSide` (the InBody sheet's 1600 px unless
 * given; a meal needs less). Drawn anew on a canvas, so nothing of the file's EXIF (place, time,
 * device) leaves the phone. An <img> rather than
 * createImageBitmap: Safari applies the camera's EXIF rotation to an image element, so the sheet
 * reaches the reader upright on iOS 16 too.
 */
export async function downscalePhoto(file: Blob, maxSide = MAX_SIDE): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The AI takes 10–30 s over a photo; api()'s 5 s default would cut every read short.
const READ_TIMEOUT_MS = 90_000;

/**
 * POST /api/inbody/extract: the sheet read into a draft for the owner to check. The server keeps
 * neither the photo nor the draft; nothing here caches the data URL either.
 */
export const extractInBody = (image: string) =>
  api<InBodyExtract>("/api/inbody/extract", {
    method: "POST",
    body: JSON.stringify({ image }),
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  });

/** POST /api/inbody: one checked scan. A 409 `duplicate` means one with the same time is stored. */
export async function saveScan(queryClient: QueryClient, draft: InBodyDraft): Promise<InBodyScan> {
  const { scan, weighIn } = await postJson<{ scan: InBodyScan; weighIn?: WeighIn }>(
    "/api/inbody",
    draft,
  );
  void queryClient.invalidateQueries({ queryKey: ["inbody"] });
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  // Today's scan was also today's first weight: refresh what a weigh-in refreshes.
  if (weighIn)
    for (const key of ["targets", "progress", "checkin"])
      void queryClient.invalidateQueries({ queryKey: [key] });
  return scan;
}

/** POST /api/inbody/history: older scans from the sheet's history strip; the server skips any it has. */
export async function savePastScans(
  queryClient: QueryClient,
  entries: InBodyPast[],
): Promise<number> {
  const { added } = await postJson<{ added: number }>("/api/inbody/history", { entries });
  void queryClient.invalidateQueries({ queryKey: ["inbody"] });
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  return added;
}

/** The stored scan taken at that instant, read fresh from the server (after a 409 on saving). */
export async function scanAt(
  queryClient: QueryClient,
  measuredAt: string,
): Promise<InBodyScan | undefined> {
  const { scans } = await queryClient.fetchQuery({ ...inbodyQueryOptions, staleTime: 0 });
  const at = Date.parse(measuredAt);
  return scans.find((s) => Date.parse(s.measuredAt) === at);
}

/**
 * DELETE /api/inbody/:id. A 404 is the scan already gone (deleted on another device, or confirmed
 * twice before the list caught up), which is what was asked. Resolves once the list is fresh.
 */
export async function deleteScan(queryClient: QueryClient, id: string): Promise<void> {
  try {
    await api<void>(`/api/inbody/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  void queryClient.invalidateQueries({ queryKey: ["analysis"] });
  await queryClient.invalidateQueries({ queryKey: ["inbody"] });
}
