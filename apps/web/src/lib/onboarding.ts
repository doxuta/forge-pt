import {
  type DaysPerWeek,
  GIRTH,
  type Goal,
  type Level,
  parseKg,
  type ScreeningAnswers,
} from "@forge/engine";
import { queryOptions } from "@tanstack/react-query";
import { api } from "./api.ts";

/** What PUT /api/profile takes (and GET returns, plus userId/updatedAt). */
export type Profile = {
  sex: "male" | "female";
  birthYear: number;
  heightCm: number;
  weightKg: number;
  waistCm: number | null;
  neckCm: number | null;
  jobActivity: "sedentary" | "light" | "moderate" | "heavy";
  goal: Goal;
  ratePctPerWeek: number;
  level: Level;
  daysPerWeek: DaysPerWeek;
  minutesPerSession: 45 | 60 | 75 | 90;
  preferredTime: string | null;
  gymHasAc: boolean | null;
  /** How often Forge asks for the tape measurements; missing from a copy saved before it existed. */
  measureCadenceDays?: 3 | 7;
  /** False: "Chỉ cần cân", Hôm nay asks for no food. Missing from an older copy: asked for. */
  logFood?: boolean;
};

export type GoalValue = Pick<Profile, "goal" | "ratePctPerWeek">;
export type ScheduleValue = Pick<Profile, "daysPerWeek" | "minutesPerSession" | "preferredTime">;
export type GymValue = { equipmentIds: string[]; gymHasAc: boolean };
export type BodyValue = Pick<
  Profile,
  "sex" | "heightCm" | "weightKg" | "waistCm" | "neckCm" | "jobActivity"
>;

/** Answers gathered step by step; the last step turns them into API calls. */
export type Draft = {
  answers?: ScreeningAnswers;
  startNovice?: boolean;
  body?: BodyValue;
  goal?: GoalValue;
  schedule?: ScheduleValue;
  gym?: GymValue;
};

const DRAFT_KEY = "forge.onboarding";

// Storage can throw (Safari private mode, quota); a lost draft only means re-typing answers.
export function readDraft(): Draft {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}") as Draft;
  } catch {
    return {};
  }
}

export function saveDraft(patch: Draft): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...readDraft(), ...patch }));
  } catch {}
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {}
}

/**
 * "1" = the server had a profile, "0" = it answered `{ profile: null }`, missing = never asked.
 * Lets the guard decide offline without waiting for /api/profile.
 */
const flagKey = (userId: string) => `forge.hasProfile.${userId}`;

export function readProfileFlag(userId: string): string | null {
  try {
    return localStorage.getItem(flagKey(userId));
  } catch {
    return null;
  }
}

export function writeProfileFlag(userId: string, hasProfile: boolean): void {
  try {
    localStorage.setItem(flagKey(userId), hasProfile ? "1" : "0");
  } catch {}
}

// networkMode "always" + retry false: an offline answer must fail fast and leave the user alone.
// refetchOnReconnect: TanStack turns it off for networkMode "always", so Cài đặt would keep its
// "Cần mạng" error after the network returns.
/** Height and weight read together (bodyPlausibility); PUT /api/profile refuses the first with these words. */
export const IMPOSSIBLE_BODY = "Chiều cao và cân nặng này không thể cùng đúng. Xem lại hai số này.";
export const UNUSUAL_BODY =
  "Chiều cao và cân nặng này rất hiếm gặp, có thể bạn gõ nhầm. Nếu đúng, bấm lại lần nữa.";

export const profileQueryOptions = queryOptions({
  queryKey: ["profile"],
  queryFn: () => api<{ profile: Profile | null }>("/api/profile"),
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

export const equipmentQueryOptions = queryOptions({
  queryKey: ["equipment"],
  queryFn: () => api<{ equipmentIds: string[] }>("/api/equipment"),
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

const VN_YEAR = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" });

/** Birth year from the screening age, using the current year in Vietnam time (+07). */
export const birthYearFromAge = (age: number, now = new Date()) =>
  Number(VN_YEAR.format(now)) - age;

/** Parses a typed waist or neck in cm ("82,5" or "82.5"); null outside the API's tape range. */
export function parseCm(text: string, site: "waist" | "neck"): number | null {
  // ponytail: cm follow the same decimal rules as kg, so reuse parseKg and narrow the range.
  const n = parseKg(text);
  return n !== null && n >= GIRTH[site].minCm && n <= GIRTH[site].maxCm ? n : null;
}
export const WAIST_ERROR = "Nhập số từ 40 đến 200";
export const NECK_ERROR = "Nhập số từ 20 đến 70";

// The body questions, shared by the onboarding step and Cài đặt › Hồ sơ. Vietnamese, as the
// t() keys: Choice translates the option labels, and the errors go through t() where shown.
export const SEX_OPTIONS = [
  ["male", "Nam"],
  ["female", "Nữ"],
] as const;
export const JOB_OPTIONS = [
  ["sedentary", "Ngồi nhiều"],
  ["light", "Đi lại nhẹ"],
  ["moderate", "Vận động vừa"],
  ["heavy", "Lao động nặng"],
] as const;

export const HEIGHT_ERROR = "Nhập số từ 100 đến 250";
export const WEIGHT_ERROR = "Nhập số kg từ 30 đến 250, ví dụ 62,5";

/** A typed height; null outside PUT /api/profile's 100–250 cm, where the energy formulas stay sane. */
export function parseHeightCm(text: string): number | null {
  const cm = parseKg(text);
  return cm !== null && cm >= 100 && cm <= 250 ? cm : null;
}

/**
 * Birth years Hồ sơ takes: adults, as the screening requires (18), up to its 130 years, by the
 * Vietnam calendar year as the API counts age. The API alone would take ages from 14.
 */
export const birthYearRange = (now = new Date()) => ({
  min: birthYearFromAge(130, now),
  max: birthYearFromAge(18, now),
});

export function parseBirthYear(text: string, now = new Date()): number | null {
  const t = text.trim();
  const { min, max } = birthYearRange(now);
  return /^\d{4}$/.test(t) && Number(t) >= min && Number(t) <= max ? Number(t) : null;
}
