import { ageFrom, type ScreeningAnswers, type ScreeningResult } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Block, Button } from "konsta/react";
import { type FormEvent, useState } from "react";
import { failureText, postJson } from "../../lib/api.ts";
import { lang, t } from "../../lib/i18n.ts";
import { profileQueryOptions } from "../../lib/onboarding.ts";
import {
  CLEARED_MODERATE,
  type LatestScreening,
  MODERATE_LIFTED,
  MODERATE_ONLY,
  PARQ_EN,
  PARQ_VI,
  PREGNANCY_DOCTOR,
  QUESTIONS,
  SEE_DOCTOR,
  screeningQueryOptions,
  YES_NO,
  type YesNoKey,
} from "../../lib/screening.ts";
import { CheckIcon } from "../icons.tsx";
import { nextSessionQueryOptions } from "../NextSessionCard.tsx";
import { Choice } from "../onboarding/Choice.tsx";
import { TabPage } from "../TabPage.tsx";
import { GlassButton } from "../ui.tsx";

const TITLE = "Sức khỏe";
const FORM_ID = "health-form";
// A "my doctor agreed" stands for these answers: a new one needs asking the doctor again.
const CLEARED_FOR: readonly YesNoKey[] = [
  "exercisesRegularly",
  "knownDisease",
  "symptoms",
  "insulinOrSulfonylurea",
  // Kidney disease is renal disease, a known disease to ACSM (screen()).
  "kidneyDisease",
];

/**
 * Cài đặt's #suc-khoe page: the onboarding questions again, for when something changed (no longer
 * breastfeeding, a doctor's clearance, a new diagnosis). Each save is a new screening row, and the
 * latest one decides everywhere.
 */
export function HealthForm() {
  const latest = useQuery(screeningQueryOptions);
  const profile = useQuery(profileQueryOptions);
  const birthYear = profile.data?.profile?.birthYear;
  if (latest.data && birthYear !== undefined)
    return <HealthFields saved={latest.data.screening} birthYear={birthYear} />;
  return (
    <TabPage title={t(TITLE)} back>
      {latest.isError || profile.isError ? (
        <Block>{t("Không tải được cài đặt. Cần có mạng mới đổi được.")}</Block>
      ) : (
        <Block role="status">{t("Đang tải…")}</Block>
      )}
    </TabPage>
  );
}

type Status = "idle" | "busy" | "saved" | { error: string };

function HealthFields({ saved, birthYear }: { saved: LatestScreening | null; birthYear: number }) {
  const queryClient = useQueryClient();
  const [yes, setYes] = useState<Partial<Record<YesNoKey, boolean>>>(() => saved?.answers ?? {});
  const [status, setStatus] = useState<Status>("idle");
  // Answers changed and not sent yet: the back button asks before dropping them.
  const [dirty, setDirty] = useState(false);
  // Not asked again here: Hồ sơ already holds the age, and a slip must not lock the account.
  const answers: ScreeningAnswers | null = QUESTIONS.every(([key]) => yes[key] !== undefined)
    ? ({ ...yes, age: ageFrom(birthYear, new Date()) } as ScreeningAnswers)
    : null;

  async function send(a: ScreeningAnswers, attestedClearance: boolean) {
    setStatus("busy");
    try {
      const result = await postJson<ScreeningResult>("/api/screening", {
        answers: a,
        attestedClearance,
      });
      queryClient.setQueryData(screeningQueryOptions.queryKey, {
        screening: { ...result, answers: a, attested: attestedClearance },
      });
      // The target, its reasons, and the intensity of the next session all read the latest answers.
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
      void queryClient.invalidateQueries({ queryKey: ["sessions", "next"] });
      setDirty(false);
      setStatus("saved");
    } catch (err) {
      setStatus({ error: failureText(err, t("Không gửi được câu trả lời.")) });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!answers) return;
    const stillCleared =
      !!saved?.attested && CLEARED_FOR.every((key) => saved.answers[key] === answers[key]);
    void send(answers, stillCleared);
  }

  const seeDoctor = saved?.status === "see_doctor";
  // A non-exerciser already cleared keeps moderate intensity: another tap changes nothing.
  const clearedModerate = !seeDoctor && !!saved?.limits.moderateOnly && saved.attested;
  // The saved limit stays as answered; the log can have ended it since (moderateLimitLifted).
  const lifted = useQuery({ ...nextSessionQueryOptions, enabled: clearedModerate }).data
    ?.moderateLifted;
  const needsClearance = seeDoctor || (!!saved?.limits.moderateOnly && !saved.attested);
  return (
    <TabPage
      title={t(TITLE)}
      back
      unsaved={dirty}
      save={
        <GlassButton
          prominent
          type="submit"
          form={FORM_ID}
          aria-label={t("Lưu")}
          disabled={!answers || status === "busy"}
        >
          <CheckIcon />
        </GlassButton>
      }
    >
      <form id={FORM_ID} onSubmit={onSubmit}>
        <div className="px-[var(--margin)] pt-1">
          <p role="status" className="t-foot text-text-2 empty:hidden">
            {status === "saved" && t("Đã lưu.")}
            {typeof status === "object" && status.error}
          </p>
        </div>
        <Block>
          {t(
            "Có gì thay đổi (hết cho con bú, bác sĩ đã đồng ý, bệnh mới, thuốc mới) thì sửa ở đây.",
          )}
        </Block>
        {clearedModerate && <Block>{t(lifted ? MODERATE_LIFTED : CLEARED_MODERATE)}</Block>}
        {saved?.answers.pregnantOrBreastfeeding && <Block>{t(PREGNANCY_DOCTOR)}</Block>}
        {needsClearance && saved && answers && (
          <Block>
            <p className="mb-4">{t(seeDoctor ? SEE_DOCTOR : MODERATE_ONLY)}</p>
            {/* A button, never a submit: it sits inside the form. */}
            <Button
              rounded
              large
              type="button"
              disabled={status === "busy"}
              onClick={() => void send(answers, true)}
            >
              {t("Bác sĩ đã đồng ý")}
            </Button>
            {seeDoctor && (
              <a
                href={lang() === "en" ? PARQ_EN : PARQ_VI}
                target="_blank"
                rel="noreferrer"
                className="block py-2 text-center text-ink"
              >
                {t("Xem phiếu PAR-Q+ tiếng Việt")}
              </a>
            )}
          </Block>
        )}
        {QUESTIONS.map(([key, question]) => (
          <Choice
            key={key}
            legend={question}
            name={key}
            options={YES_NO}
            value={yes[key] === undefined ? undefined : yes[key] ? "yes" : "no"}
            onChange={(v) => {
              setYes({ ...yes, [key]: v === "yes" });
              setDirty(true);
              setStatus("idle");
            }}
          />
        ))}
      </form>
    </TabPage>
  );
}
