import type { GirthLog, GirthReading, Site } from "@forge/engine";
import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** GET /api/body, as `BodyView` in apps/api/src/routes/body.ts (web does not depend on @forge/api). */
export type BodyView = {
  today: string;
  cadenceDays: 3 | 7;
  due: boolean;
  lastDay: string | null;
  series: Record<Site, GirthLog[]>;
  readings: GirthReading[];
};

/** One site of POST /api/measurements' answer, as `MeasureResult` in the API. */
export type MeasureResult =
  | { site: Site; saved: true; cm: number }
  | { site: Site; saved: false; reason: "repeat"; tolerance: number }
  | { site: Site; saved: false; reason: "jump"; previous: { day: string | null; cm: number } };

export const bodyQueryOptions = queryOptions({
  queryKey: ["body"],
  queryFn: () => api<BodyView>("/api/body"),
});
