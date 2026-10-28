import { isPlausibleWeight, parseKg } from "@forge/engine";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { List, ListInput, Navbar, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { Choice } from "../components/onboarding/Choice.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { type BodyValue, parseCm, readDraft, saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/ho-so")({ component: BodyStep });

const SEX = [
  ["male", "Nam"],
  ["female", "Nữ"],
] as const;
const JOBS = [
  ["sedentary", "Ngồi nhiều"],
  ["light", "Đi lại nhẹ"],
  ["moderate", "Vận động vừa"],
  ["heavy", "Lao động nặng"],
] as const;

const CM_ERROR = "Nhập số từ 10 đến 300";
// Same bounds as PUT /api/profile: the weigh-in range, and a height the energy formulas stay sane on.
const HEIGHT = { min: 100, max: 250 };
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

  const cm = parseCm(text.height);
  const heightCm = cm !== null && cm >= HEIGHT.min && cm <= HEIGHT.max ? cm : null;
  const kg = parseKg(text.weight);
  const weightKg = kg !== null && isPlausibleWeight(kg) ? kg : null;
  const waistCm = parseCm(text.waist);
  const neckCm = parseCm(text.neck);
  const neckOk = !text.neck.trim() || neckCm !== null; // optional
  const body: BodyValue | null =
    sex && job && heightCm !== null && weightKg !== null && waistCm !== null && neckOk
      ? { sex, heightCm, weightKg, waistCm, neckCm, jobActivity: job }
      : null;

  // Only flag a field once something was typed into it.
  const bad = (field: keyof typeof text, ok: boolean) => text[field].trim() !== "" && !ok;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!body) return;
    saveDraft({ body });
    void navigate({ to: "/bat-dau/muc-tieu" });
  }

  const input = (field: keyof typeof text, label: string, ok: boolean, error: string) => (
    <ListInput
      inputId={`body-${field}`}
      label={<label htmlFor={`body-${field}`}>{label}</label>}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text[field]}
      error={bad(field, ok) ? error : undefined}
      onChange={(e: { target: HTMLInputElement }) => setText({ ...text, [field]: e.target.value })}
    />
  );

  return (
    <Page>
      <Navbar title={<h1>Hồ sơ</h1>} />
      <form onSubmit={onSubmit}>
        <Choice legend="Giới tính" name="sex" options={SEX} value={sex} onChange={setSex} />
        <List strong inset>
          {input("height", "Chiều cao (cm)", heightCm !== null, "Nhập số từ 100 đến 250")}
          {input(
            "weight",
            "Cân nặng (kg)",
            weightKg !== null,
            "Nhập số kg từ 30 đến 250, ví dụ 62,5",
          )}
          {input("waist", "Vòng eo (cm)", waistCm !== null, CM_ERROR)}
          {input("neck", "Vòng cổ (cm, không bắt buộc)", neckOk, CM_ERROR)}
        </List>
        <Choice
          legend="Công việc hằng ngày"
          name="job"
          options={JOBS}
          value={job}
          onChange={setJob}
        />
        <StepNav back="/bat-dau/an-toan" disabled={!body} />
      </form>
    </Page>
  );
}
