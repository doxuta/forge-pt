import { formatNumberVi, isPlausibleWeight, parseKg } from "@forge/engine";
import { List, ListInput } from "konsta/react";
import { useState } from "react";
import {
  birthYearRange,
  HEIGHT_ERROR,
  JOB_OPTIONS,
  type Profile,
  parseBirthYear,
  parseHeightCm,
  SEX_OPTIONS,
  WEIGHT_ERROR,
} from "../../lib/onboarding.ts";
import { Choice } from "../onboarding/Choice.tsx";

/**
 * Cài đặt › Hồ sơ as typed. The weight here is the one typed at the start; the weigh-ins are
 * separate and never change it.
 */
export type BodyText = {
  sex: Profile["sex"] | undefined;
  birthYear: string;
  height: string;
  weight: string;
  jobActivity: Profile["jobActivity"] | undefined;
};
export type Body = Pick<Profile, "sex" | "birthYear" | "heightCm" | "weightKg" | "jobActivity">;

export const bodyText = (p: Profile): BodyText => ({
  sex: p.sex,
  birthYear: p.birthYear == null ? "" : String(p.birthYear),
  height: p.heightCm == null ? "" : formatNumberVi(p.heightCm),
  weight: p.weightKg == null ? "" : formatNumberVi(p.weightKg),
  jobActivity: p.jobActivity,
});

/** The start weight as typed ("62,5" or "62.5"); null outside the weigh-in range, as onboarding. */
export function parseStartKg(text: string): number | null {
  const kg = parseKg(text);
  return kg !== null && isPlausibleWeight(kg) ? kg : null;
}

/** The body PUT /api/profile takes, or null with the labels of the fields in the way. */
export function readBody(t: BodyText): { body: Body | null; bad: string[] } {
  const { sex, jobActivity } = t;
  const birthYear = parseBirthYear(t.birthYear);
  const heightCm = parseHeightCm(t.height);
  const weightKg = parseStartKg(t.weight);
  const bad = [
    !sex && "Giới tính",
    birthYear === null && "Năm sinh",
    heightCm === null && "Chiều cao",
    weightKg === null && "Cân nặng lúc bắt đầu",
    !jobActivity && "Công việc hằng ngày",
  ].filter((x): x is string => x !== false);
  const body =
    sex && jobActivity && birthYear !== null && heightCm !== null && weightKg !== null
      ? { sex, birthYear, heightCm, weightKg, jobActivity }
      : null;
  return { body, bad };
}

export const BIRTH_YEAR_ID = "profile-birth-year";
export const HEIGHT_ID = "profile-height";
export const WEIGHT_ID = "profile-weight";

/**
 * Sex, birth year, height, start weight and job, with the options and limits of the onboarding
 * body step. A field is flagged once the user leaves it with a bad value (never mid-typing: the
 * "5" of "57" is not an error), or for every field after a refused Lưu.
 */
export function ProfileFields({
  value,
  onChange,
  flagEmpty,
}: {
  value: BodyText;
  onChange: (value: BodyText) => void;
  flagEmpty: boolean;
}) {
  const { min, max } = birthYearRange();
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const bad = (field: string, text: string, ok: boolean) =>
    !ok && (flagEmpty || (left.has(field) && text.trim() !== ""));
  const input = (
    id: string,
    field: "birthYear" | "height" | "weight",
    label: string,
    ok: boolean,
    error: string,
    extra: { inputMode: "numeric" | "decimal"; autoComplete: string; info?: string },
  ) => (
    <ListInput
      inputId={id}
      label={<label htmlFor={id}>{label}</label>}
      type="text"
      {...extra}
      value={value[field]}
      // Konsta shows the error in place of the info line; keep the info under it.
      error={
        bad(field, value[field], ok) ? (
          extra.info ? (
            <>
              {error}
              <span className="mt-1 block text-text-2">{extra.info}</span>
            </>
          ) : (
            error
          )
        ) : undefined
      }
      onChange={(e: { target: HTMLInputElement }) =>
        onChange({ ...value, [field]: e.target.value })
      }
      onBlur={() => setLeft((s) => new Set(s).add(field))}
    />
  );
  return (
    <>
      <Choice
        legend="Giới tính"
        name="sex"
        options={SEX_OPTIONS}
        value={value.sex}
        onChange={(sex) => onChange({ ...value, sex })}
      />
      <List strong inset className="mt-8">
        {input(
          BIRTH_YEAR_ID,
          "birthYear",
          "Năm sinh",
          parseBirthYear(value.birthYear) !== null,
          `Nhập năm sinh từ ${min} đến ${max}`,
          { inputMode: "numeric", autoComplete: "bday-year" },
        )}
        {input(
          HEIGHT_ID,
          "height",
          "Chiều cao (cm)",
          parseHeightCm(value.height) !== null,
          HEIGHT_ERROR,
          { inputMode: "decimal", autoComplete: "off" },
        )}
        {input(
          WEIGHT_ID,
          "weight",
          "Cân nặng lúc bắt đầu (kg)",
          parseStartKg(value.weight) !== null,
          WEIGHT_ERROR,
          { inputMode: "decimal", autoComplete: "off", info: START_WEIGHT_NOTE },
        )}
      </List>
      <Choice
        legend="Công việc hằng ngày"
        name="job"
        options={JOB_OPTIONS}
        value={value.jobActivity}
        onChange={(jobActivity) => onChange({ ...value, jobActivity })}
      />
    </>
  );
}

/** How the start weight differs from the daily weigh-ins, in one line under its field. */
export const START_WEIGHT_NOTE =
  "Số cân lúc bạn mới bắt đầu dùng Forge, chỉ để tính lúc đầu. Cân hằng ngày thì ghi ở Hôm nay, ô này không đổi theo.";
