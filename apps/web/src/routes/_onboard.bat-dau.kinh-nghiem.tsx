import { exerciseById } from "@forge/content";
import { type Level, parseKg } from "@forge/engine";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, BlockTitle, List, ListInput } from "konsta/react";
import { type FormEvent, useState } from "react";
import { Choice } from "../components/onboarding/Choice.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { failureText, postJson, putJson } from "../lib/api.ts";
import { exName, t } from "../lib/i18n.ts";
import {
  birthYearFromAge,
  clearDraft,
  type Profile,
  profileQueryOptions,
  readDraft,
  writeProfileFlag,
} from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/kinh-nghiem")({ component: Experience });

// Labels in Vietnamese; Choice translates them.
const LEVELS = [
  ["novice", "Mới tập (dưới 1 năm)"],
  ["intermediate", "Tập đều 1–3 năm"],
  ["advanced", "Tập trên 3 năm"],
] as const;

// The five main lifts a user may declare a current load for (optional).
const LIFTS = [
  "barbell-back-squat",
  "barbell-bench-press",
  "barbell-row",
  "overhead-press",
  "romanian-deadlift",
] as const;

type Row = { kg: string; reps: string };
const EMPTY_ROW: Row = { kg: "", reps: "" };

// The API takes 1–10 reps: a declared load is a heavy set, not an endurance test.
const parseReps = (text: string) => {
  const s = text.trim();
  return /^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= 10 ? Number(s) : null;
};
const touched = (row: Row) => row.kg.trim() !== "" || row.reps.trim() !== "";

/** The rows the user filled in, or null while a touched row is incomplete or invalid. */
function declaredItems(typed: Record<string, Row>) {
  const items: { exerciseId: string; loadKg: number; reps: number }[] = [];
  for (const exerciseId of LIFTS) {
    const row = typed[exerciseId] ?? EMPTY_ROW;
    if (!touched(row)) continue;
    const loadKg = parseKg(row.kg);
    const reps = parseReps(row.reps);
    if (loadKg === null || reps === null) return null;
    items.push({ exerciseId, loadKg, reps });
  }
  return items;
}

function Experience() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft] = useState(readDraft);
  // A non-regular exerciser (screening startNovice) starts as a novice.
  const [level, setLevel] = useState<Level | null>(draft.startNovice ? "novice" : null);
  const [typed, setTyped] = useState<Record<string, Row>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { answers, body, goal, schedule, gym } = draft;
  // sessionStorage dies with the app, so a resumed wizard can arrive here with gaps.
  if (!answers || !body || !goal || !schedule || !gym) {
    return (
      <OnboardPage step={6} title={t("Kinh nghiệm")}>
        <Block>{t("Còn thiếu câu trả lời ở các bước trước.")}</Block>
        <Block>
          <Link to="/bat-dau/an-toan" className="press-dim block py-2 text-center text-ink">
            {t("Làm lại từ đầu")}
          </Link>
        </Block>
      </OnboardPage>
    );
  }

  const items = declaredItems(typed);
  const fromDraft: Omit<Profile, "level"> = {
    ...body,
    ...goal,
    ...schedule,
    gymHasAc: gym.gymHasAc,
    birthYear: birthYearFromAge(answers.age),
  };
  const { equipmentIds } = gym;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!level || !items) return;
    setBusy(true);
    setError(null);
    try {
      // Program last: it answers 409 until the profile exists.
      const saved = await putJson<{ profile: Profile }>("/api/profile", { ...fromDraft, level });
      await putJson("/api/equipment", { equipmentIds });
      await putJson("/api/declared-loads", { items });
      await postJson("/api/program", {});
      writeProfileFlag(user.id, true);
      // Replace a cached `{ profile: null }`, or the _app layout would send the user back here.
      queryClient.setQueryData(profileQueryOptions.queryKey, saved);
      clearDraft();
      await navigate({ to: "/" });
    } catch (err) {
      setError(failureText(err, t("Không lưu được.")));
      setBusy(false);
    }
  }

  const set = (id: string, field: keyof Row, value: string) =>
    setTyped({ ...typed, [id]: { ...EMPTY_ROW, ...typed[id], [field]: value } });

  return (
    <OnboardPage step={6} title={t("Kinh nghiệm")}>
      <form onSubmit={onSubmit}>
        <Choice
          legend="Bạn tập tạ bao lâu rồi?"
          name="level"
          options={LEVELS}
          value={level}
          onChange={setLevel}
        />
        <BlockTitle>{t("Mức tạ hiện tại (không bắt buộc)")}</BlockTitle>
        <Block>
          {t(
            "Điền mức tạ và số lần gần đây bạn làm được mà vẫn còn dư khoảng 2 lần. Bỏ trống thì Forge cho thử tạ ở buổi đầu.",
          )}
        </Block>
        {LIFTS.map((id) => {
          const row = typed[id] ?? EMPTY_ROW;
          // A row is all or nothing: once one box is filled, both must be valid.
          const kgBad = touched(row) && parseKg(row.kg) === null;
          const repsBad = touched(row) && parseReps(row.reps) === null;
          return (
            <fieldset key={id}>
              <legend className="px-4 pt-4 pb-1 font-semibold">
                {exName(exerciseById(id), id)}
              </legend>
              <List strong inset className="mt-2">
                <ListInput
                  inputId={`load-${id}`}
                  label={<label htmlFor={`load-${id}`}>{t("Mức tạ (kg)")}</label>}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={row.kg}
                  error={kgBad ? t("Nhập số kg, ví dụ 62,5") : undefined}
                  onChange={(e: { target: HTMLInputElement }) => set(id, "kg", e.target.value)}
                />
                <ListInput
                  inputId={`reps-${id}`}
                  label={<label htmlFor={`reps-${id}`}>{t("Số lần")}</label>}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={row.reps}
                  error={repsBad ? t("Chỉ từ 1 đến 10 lần") : undefined}
                  onChange={(e: { target: HTMLInputElement }) => set(id, "reps", e.target.value)}
                />
              </List>
            </fieldset>
          );
        })}
        {error && (
          <Block>
            <p role="alert" className="text-ink">
              {error}
            </p>
          </Block>
        )}
        <StepNav label={t("Hoàn tất")} disabled={!level || !items || busy} />
      </form>
    </OnboardPage>
  );
}
