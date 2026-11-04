import { bodyPlausibility, isPlausibleWeight, parseKg } from "@forge/engine";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { List, ListInput } from "konsta/react";
import { type FormEvent, useState } from "react";
import { Choice } from "../components/onboarding/Choice.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { t } from "../lib/i18n.ts";
import {
  type BodyValue,
  HEIGHT_ERROR,
  IMPOSSIBLE_BODY,
  JOB_OPTIONS,
  NECK_ERROR,
  parseCm,
  parseHeightCm,
  readDraft,
  SEX_OPTIONS,
  saveDraft,
  UNUSUAL_BODY,
  WAIST_ERROR,
  WEIGHT_ERROR,
} from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/ho-so")({ component: BodyStep });

const show = (n: number | null | undefined) => (n == null ? "" : String(n));

function BodyStep() {
  const navigate = useNavigate();
  const [saved] = useState(() => readDraft().body);
  const [sex, setSex] = useState(saved?.sex);
  const [job, setJob] = useState(saved?.jobActivity);
  const [text, setText] = useState({
    height: show(saved?.heightCm),
    weight: show(saved?.weightKg),
    waist: show(saved?.waistCm),
    neck: show(saved?.neckCm),
  });

  // Same bounds as PUT /api/profile: the weigh-in range, and a height the energy formulas stay sane on.
  const heightCm = parseHeightCm(text.height);
  const kg = parseKg(text.weight);
  const weightKg = kg !== null && isPlausibleWeight(kg) ? kg : null;
  const waistCm = parseCm(text.waist, "waist");
  const neckCm = parseCm(text.neck, "neck");
  const neckOk = !text.neck.trim() || neckCm !== null; // optional
  // The pair the user was last asked about: tapping on with the same numbers means they are right.
  const [askedPair, setAskedPair] = useState<string | null>(null);
  const pair = `${heightCm}/${weightKg}`;
  const fit = heightCm !== null && weightKg !== null ? bodyPlausibility(weightKg, heightCm) : "ok";
  const body: BodyValue | null =
    sex &&
    job &&
    heightCm !== null &&
    weightKg !== null &&
    waistCm !== null &&
    neckOk &&
    fit !== "impossible"
      ? { sex, heightCm, weightKg, waistCm, neckCm, jobActivity: job }
      : null;

  // Only flag a field once something was typed into it.
  const bad = (field: keyof typeof text, ok: boolean) => text[field].trim() !== "" && !ok;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!body) return;
    if (fit === "unusual" && askedPair !== pair) return setAskedPair(pair);
    saveDraft({ body });
    void navigate({ to: "/bat-dau/muc-tieu" });
  }

  // Label and error in Vietnamese, translated here; Choice does the same for its own.
  const input = (field: keyof typeof text, label: string, ok: boolean, error: string) => (
    <ListInput
      inputId={`body-${field}`}
      label={<label htmlFor={`body-${field}`}>{t(label)}</label>}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text[field]}
      error={bad(field, ok) ? t(error) : undefined}
      onChange={(e: { target: HTMLInputElement }) => setText({ ...text, [field]: e.target.value })}
    />
  );

  return (
    <OnboardPage step={2} title={t("Hồ sơ")}>
      <form onSubmit={onSubmit}>
        <Choice legend="Giới tính" name="sex" options={SEX_OPTIONS} value={sex} onChange={setSex} />
        <List strong inset>
          {input("height", "Chiều cao (cm)", heightCm !== null, HEIGHT_ERROR)}
          {input("weight", "Cân nặng (kg)", weightKg !== null, WEIGHT_ERROR)}
          {input("waist", "Vòng eo (cm)", waistCm !== null, WAIST_ERROR)}
          {input("neck", "Vòng cổ (cm, không bắt buộc)", neckOk, NECK_ERROR)}
        </List>
        {(fit === "impossible" || (fit === "unusual" && askedPair === pair)) && (
          <p role="alert" className="px-[calc(var(--margin)+16px)] pt-2 t-foot text-destructive">
            {t(fit === "impossible" ? IMPOSSIBLE_BODY : UNUSUAL_BODY)}
          </p>
        )}
        <Choice
          legend="Công việc hằng ngày"
          name="job"
          options={JOB_OPTIONS}
          value={job}
          onChange={setJob}
        />
        <StepNav disabled={!body} />
      </form>
    </OnboardPage>
  );
}
