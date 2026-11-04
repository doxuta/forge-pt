import { formatNumberVi, isPlausibleWeight, parseKg } from "@forge/engine";
import { List, ListInput } from "konsta/react";
import { useState } from "react";
import { lang, t } from "../../lib/i18n.ts";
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
import { LinkRow } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";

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

/**
 * A number put back in a field to edit, every decimal kept ("62,25", or "62.25" in English): a
 * rounded one would save a different number on an untouched Lưu. Both spellings parse back.
 */
export const typedNumber = (n: number): string => (lang() === "en" ? String(n) : formatNumberVi(n));

export const bodyText = (p: Profile): BodyText => ({
  sex: p.sex,
  birthYear: p.birthYear == null ? "" : String(p.birthYear),
  height: p.heightCm == null ? "" : typedNumber(p.heightCm),
  weight: p.weightKg == null ? "" : typedNumber(p.weightKg),
  jobActivity: p.jobActivity,
});

/** The start weight as typed ("62,5" or "62.5"); null outside the weigh-in range, as onboarding. */
export function parseStartKg(text: string): number | null {
  const kg = parseKg(text);
  return kg !== null && isPlausibleWeight(kg) ? kg : null;
}

/**
 * The body PUT /api/profile takes, or null with the labels of the fields in the way (the Vietnamese
 * labels, as keys: shown through t()).
 */
export function readBody(t: BodyText): { body: Body | null; bad: string[] } {
  const { sex, jobActivity } = t;
  const birthYear = parseBirthYear(t.birthYear);
  const heightCm = parseHeightCm(t.height);
  const weightKg = parseStartKg(t.weight);
  const bad = [
    !sex && "Giới tính",
    birthYear === null && "Năm sinh",
    heightCm === null && "Chiều cao",
    weightKg === null && "Cân nặng hiện tại",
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

/** The library card behind the one line under the weight. */
export const PROFILE_WEIGHT_TOPIC = "edu.weigh.profile_weight";

/**
 * Sex, birth year, height, start weight and job, with the options and limits of the onboarding
 * body step. A field is flagged once the user leaves it with a bad value (never mid-typing: the
 * "5" of "57" is not an error), or for every field after a refused Lưu.
 */
export function ProfileFields({
  value,
  onChange,
  flagEmpty,
  weightOptional = false,
}: {
  value: BodyText;
  onChange: (value: BodyText) => void;
  flagEmpty: boolean;
  /** Under Ẩn số the weight is not put in the field, and left blank it stays as it is. */
  weightOptional?: boolean;
}) {
  const { min, max } = birthYearRange();
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [why, setWhy] = useState(false);
  const bad = (field: string, text: string, ok: boolean) =>
    !ok && (flagEmpty || (left.has(field) && text.trim() !== ""));
  const input = (
    id: string,
    field: "birthYear" | "height" | "weight",
    label: string,
    ok: boolean,
    error: string,
    extra: {
      inputMode: "numeric" | "decimal";
      autoComplete: string;
      info?: string;
      placeholder?: string;
    },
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
        legend={t("Giới tính")}
        name="sex"
        options={SEX_OPTIONS.map(([v, label]) => [v, t(label)] as const)}
        value={value.sex}
        onChange={(sex) => onChange({ ...value, sex })}
      />
      <List strong inset className="mt-8">
        {input(
          BIRTH_YEAR_ID,
          "birthYear",
          t("Năm sinh"),
          parseBirthYear(value.birthYear) !== null,
          t("Nhập năm sinh từ {min} đến {max}", { min, max }),
          { inputMode: "numeric", autoComplete: "bday-year" },
        )}
        {input(
          HEIGHT_ID,
          "height",
          t("Chiều cao (cm)"),
          parseHeightCm(value.height) !== null,
          t(HEIGHT_ERROR),
          { inputMode: "decimal", autoComplete: "off" },
        )}
        {input(
          WEIGHT_ID,
          "weight",
          t("Cân nặng hiện tại (kg)"),
          parseStartKg(value.weight) !== null || (weightOptional && value.weight.trim() === ""),
          t(WEIGHT_ERROR),
          {
            inputMode: "decimal",
            autoComplete: "off",
            info: t(START_WEIGHT_NOTE),
            ...(weightOptional ? { placeholder: "•••" } : {}),
          },
        )}
      </List>
      {/* A button, never a submit: it sits inside Hồ sơ's form. */}
      <LinkRow className="mt-4" onClick={() => setWhy(true)}>
        {t("Tìm hiểu thêm về cân nặng hiện tại")}
      </LinkRow>
      {why && (
        <WhySheet reasons={[]} topics={[PROFILE_WEIGHT_TOPIC]} onClose={() => setWhy(false)} />
      )}
      <Choice
        legend={t("Công việc hằng ngày")}
        name="job"
        options={JOB_OPTIONS.map(([v, label]) => [v, t(label)] as const)}
        value={value.jobActivity}
        onChange={(jobActivity) => onChange({ ...value, jobActivity })}
      />
    </>
  );
}

/** What saving a new number here does, in one line under the field; the rest is in the library. */
// A learned maintenance is kept: a new number restarts the average and BMI, the calories move at
// the next check-in, which may keep them (rebaseTargets).
export const START_WEIGHT_NOTE =
  "Lưu số mới thì Forge tính lại từ số này; khi đã quen cơ thể bạn, Forge xem lại calo vào sáng thứ Hai.";
