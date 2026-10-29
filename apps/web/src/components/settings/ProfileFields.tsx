import { formatNumberVi, type WeighIn } from "@forge/engine";
import { List, ListButton, ListInput, ListItem } from "konsta/react";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import {
  birthYearRange,
  HEIGHT_ERROR,
  JOB_OPTIONS,
  type Profile,
  parseBirthYear,
  parseHeightCm,
  SEX_OPTIONS,
} from "../../lib/onboarding.ts";
import { Choice } from "../onboarding/Choice.tsx";
import { ddmm } from "../WaistSheet.tsx";
import { weighTitle } from "../WeighInSheet.tsx";

/** Cài đặt › Hồ sơ as typed. Weight is not here: it follows the weigh-ins. */
export type BodyText = {
  sex: Profile["sex"] | undefined;
  birthYear: string;
  height: string;
  jobActivity: Profile["jobActivity"] | undefined;
};
export type Body = Pick<Profile, "sex" | "birthYear" | "heightCm" | "jobActivity">;

export const bodyText = (p: Profile): BodyText => ({
  sex: p.sex,
  birthYear: p.birthYear == null ? "" : String(p.birthYear),
  height: p.heightCm == null ? "" : formatNumberVi(p.heightCm),
  jobActivity: p.jobActivity,
});

/** The body PUT /api/profile takes, or null with the labels of the fields in the way. */
export function readBody(t: BodyText): { body: Body | null; bad: string[] } {
  const { sex, jobActivity } = t;
  const birthYear = parseBirthYear(t.birthYear);
  const heightCm = parseHeightCm(t.height);
  const bad = [
    !sex && "Giới tính",
    birthYear === null && "Năm sinh",
    heightCm === null && "Chiều cao",
    !jobActivity && "Công việc hằng ngày",
  ].filter((x): x is string => x !== false);
  const body =
    sex && jobActivity && birthYear !== null && heightCm !== null
      ? { sex, birthYear, heightCm, jobActivity }
      : null;
  return { body, bad };
}

export const BIRTH_YEAR_ID = "profile-birth-year";
export const HEIGHT_ID = "profile-height";

/**
 * Sex, birth year, height and job, with the options and limits of the onboarding body step. A
 * field is flagged once something is typed into it, or for every field after a refused Lưu.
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
  const bad = (text: string, ok: boolean) => !ok && (flagEmpty || text.trim() !== "");
  const input = (
    id: string,
    field: "birthYear" | "height",
    label: string,
    ok: boolean,
    error: string,
    extra: { inputMode: "numeric" | "decimal"; autoComplete: string },
  ) => (
    <ListInput
      inputId={id}
      label={<label htmlFor={id}>{label}</label>}
      type="text"
      {...extra}
      value={value[field]}
      error={bad(value[field], ok) ? error : undefined}
      onChange={(e: { target: HTMLInputElement }) =>
        onChange({ ...value, [field]: e.target.value })
      }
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
      {/* mt-0: the list above ends inside its fieldset, so the two margins would not collapse. */}
      <List strong inset className="mt-0">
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

const kgText = (kg: number) => formatNumberVi(Math.round(kg * 10) / 10);

/**
 * Weight, read-only: the number last typed first (as on Hôm nay), with the average under it; the
 * weight typed at the start while there is no weigh-in. It changes through the weigh-in sheet,
 * never by editing the profile. One-line captions keep the rows' height fixed while the targets
 * load (Cài đặt#ke-hoach sits below).
 */
export function WeightRow({
  loading,
  today,
  lastWeighIn,
  trendKg,
  weighIn,
  startKg,
  onWeigh,
}: {
  loading: boolean;
  /** The server's today, to say "hôm nay" for today's weigh-in. */
  today: string | null;
  lastWeighIn: WeighIn | null;
  trendKg: number | null;
  weighIn: WeighIn | null;
  startKg: number;
  onWeigh: () => void;
}) {
  const [hidden] = useHiddenNumbers();
  const kg = (x: number) => `${shown(kgText(x), hidden)} kg`;
  const [value, caption] = lastWeighIn
    ? [
        lastWeighIn.kg,
        `${lastWeighIn.day === today ? "Lần cân hôm nay" : `Lần cân gần nhất · ${ddmm(lastWeighIn.day)}`}${lastWeighIn.status === "excluded" ? ", chưa tính vào trung bình" : ""}`,
      ]
    : [startKg, "Cân nặng lúc bắt đầu"];
  return (
    <List strong inset className="mt-0">
      <ListItem
        title="Cân nặng"
        after={loading ? "…" : <span className="font-semibold text-text">{kg(value)}</span>}
        footer={loading ? "Đang tải…" : caption}
      />
      {!loading && trendKg !== null && (
        <ListItem
          title="Cân nặng trung bình"
          after={<span className="font-semibold text-text">{kg(trendKg)}</span>}
        />
      )}
      {/* onClick on the button itself (Konsta puts the rest props on the <li>). */}
      <ListButton type="button" linkProps={{ onClick: onWeigh }}>
        {weighTitle(weighIn)}
      </ListButton>
    </List>
  );
}
