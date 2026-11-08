import type { ScreeningAnswers, ScreeningResult } from "@forge/engine";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { Choice } from "../components/onboarding/Choice.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { FieldRow } from "../components/ui.tsx";
import { BLOCKED_TEXT, failureText, postJson } from "../lib/api.ts";
import { lang, t } from "../lib/i18n.ts";
import { saveDraft } from "../lib/onboarding.ts";
import {
  CLEARED_MODERATE,
  MODERATE_ONLY,
  PARQ_EN,
  PARQ_VI,
  PREGNANCY_DOCTOR,
  QUESTIONS,
  SEE_DOCTOR,
  YES_NO,
  type YesNoKey,
} from "../lib/screening.ts";

export const Route = createFileRoute("/_onboard/bat-dau/an-toan")({ component: Screening });

// The API takes 0–130; a minor is still sent, since the server must record the block.
const parseAge = (text: string) => {
  const s = text.trim();
  return /^\d{1,3}$/.test(s) && Number(s) <= 130 ? Number(s) : null;
};

function Screening() {
  const navigate = useNavigate();
  const [ageText, setAgeText] = useState("");
  // No answer is preselected: each one must be a deliberate tap.
  const [yes, setYes] = useState<Partial<Record<YesNoKey, boolean>>>({});
  const [sent, setSent] = useState<{
    answers: ScreeningAnswers;
    result: ScreeningResult;
    attested: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const age = parseAge(ageText);
  const answers: ScreeningAnswers | null =
    age !== null && QUESTIONS.every(([key]) => yes[key] !== undefined)
      ? ({ age, ...yes } as ScreeningAnswers)
      : null;

  const next = () => navigate({ to: "/bat-dau/ho-so" });

  // Every submission is stored server-side, minors included, so the latest one decides.
  async function send(a: ScreeningAnswers, attestedClearance: boolean) {
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<ScreeningResult>("/api/screening", {
        answers: a,
        attestedClearance,
      });
      saveDraft({ answers: a, startNovice: result.limits.startNovice });
      // Pregnant or breastfeeding stops here once, for the reminder (PREGNANCY_DOCTOR).
      if (result.status === "clear" && !result.limits.moderateOnly && !a.pregnantOrBreastfeeding)
        return void (await next());
      setSent({ answers: a, result, attested: attestedClearance });
    } catch (err) {
      setError(failureText(err, t("Không gửi được câu trả lời.")));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (answers) void send(answers, false);
  }

  const pregnancy = sent?.answers.pregnantOrBreastfeeding && (
    <p className="mb-4">{t(PREGNANCY_DOCTOR)}</p>
  );
  const attest = sent && (
    <Button rounded large className="mb-4" disabled={busy} onClick={() => send(sent.answers, true)}>
      {t("Bác sĩ đã đồng ý")}
    </Button>
  );

  return (
    <OnboardPage step={1} title={t("An toàn trước khi tập")}>
      {sent === null ? (
        <form onSubmit={onSubmit}>
          <Block>{t("Vài câu hỏi để Forge biết bạn tập mức nào thì an toàn.")}</Block>
          <List strong inset>
            <FieldRow
              id="age"
              label={t("Bạn bao nhiêu tuổi?")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="25"
              value={ageText}
              aria-invalid={ageText.trim() !== "" && age === null ? true : undefined}
              onChange={(e) => setAgeText(e.target.value)}
            />
          </List>
          {ageText.trim() !== "" && age === null && (
            <p role="alert" className="px-[calc(var(--margin)+16px)] pt-2 t-foot text-destructive">
              {t("Nhập tuổi bằng số, từ 0 đến 130")}
            </p>
          )}
          {QUESTIONS.map(([key, question]) => (
            <Choice
              key={key}
              legend={question}
              name={key}
              options={YES_NO}
              value={yes[key] === undefined ? undefined : yes[key] ? "yes" : "no"}
              onChange={(v) => setYes({ ...yes, [key]: v === "yes" })}
            />
          ))}
          <Block>
            <Button rounded large type="submit" disabled={!answers || busy}>
              {t("Xem kết quả")}
            </Button>
          </Block>
        </form>
      ) : sent.result.status === "blocked" ? (
        <Block>
          <p role="alert">{t(BLOCKED_TEXT)}</p>
        </Block>
      ) : sent.result.status === "see_doctor" ? (
        <Block>
          <p className="mb-4">{t(SEE_DOCTOR)}</p>
          {pregnancy}
          {attest}
          <a
            href={lang() === "en" ? PARQ_EN : PARQ_VI}
            target="_blank"
            rel="noreferrer"
            className="block py-2 text-center text-ink"
          >
            {t("Xem phiếu PAR-Q+ tiếng Việt")}
          </a>
        </Block>
      ) : !sent.result.limits.moderateOnly ? (
        // Clear, pregnant or breastfeeding: the reminder, then on.
        <Block>
          {pregnancy}
          <Button rounded large disabled={busy} onClick={() => void next()}>
            {t("Tiếp tục")}
          </Button>
        </Block>
      ) : (
        // status "clear" with moderateOnly: known disease, regular exerciser, no clearance yet; or
        // a non-exerciser just cleared, for whom another tap on the doctor's button changes nothing.
        <Block>
          <p className="mb-4">{t(sent.attested ? CLEARED_MODERATE : MODERATE_ONLY)}</p>
          {pregnancy}
          {!sent.attested && attest}
          <Button rounded large clear disabled={busy} onClick={() => void next()}>
            {t("Tiếp tục")}
          </Button>
        </Block>
      )}
      {error && (
        <Block>
          <p role="alert" className="text-ink">
            {error}
          </p>
        </Block>
      )}
    </OnboardPage>
  );
}
