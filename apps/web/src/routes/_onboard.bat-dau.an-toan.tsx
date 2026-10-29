import type { ScreeningAnswers, ScreeningResult } from "@forge/engine";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Block, Button, List } from "konsta/react";
import { type FormEvent, useState } from "react";
import { Choice } from "../components/onboarding/Choice.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { FieldRow } from "../components/ui.tsx";
import { BLOCKED_TEXT, failureText, postJson } from "../lib/api.ts";
import { saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/an-toan")({ component: Screening });

type YesNoKey = Exclude<keyof ScreeningAnswers, "age">;

// Forge's own questions on the ACSM 2015 logic (not PAR-Q+, whose licence forbids embedding it).
// Question 3 still names kidney disease: ACSM counts it as known disease. Question 7 only feeds
// the protein limit.
const QUESTIONS: [YesNoKey, string][] = [
  [
    "exercisesRegularly",
    "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?",
  ],
  [
    "knownDisease",
    "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?",
  ],
  [
    "symptoms",
    "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?",
  ],
  ["pregnantOrBreastfeeding", "Bạn đang mang thai hoặc cho con bú?"],
  ["insulinOrSulfonylurea", "Bạn đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea?"],
  ["kidneyDisease", "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?"],
];

const YES_NO = [
  ["yes", "Có"],
  ["no", "Không"],
] as const;

const SEE_DOCTOR =
  "Bạn nên hỏi ý kiến bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để tiếp tục.";
const MODERATE_ONLY =
  "Vì bạn có bệnh đã được chẩn đoán, Forge giữ cường độ ở mức vừa (còn ít nhất 3 lần nữa mới hết sức, không có bài bật nhảy) cho tới khi bác sĩ đồng ý.";

// docs/research/06-an-toan-phap-ly-va-rui-ro.md, reference [39].
const PARQ_VI =
  "https://eparmedx.com/wp-content/uploads/2026/01/VIETNAMESE-PARQPLUS-2026-WORD-VERSION.pdf";

// The API takes 0–130; a minor is still sent, since the server must record the block.
const parseAge = (text: string) => {
  const t = text.trim();
  return /^\d{1,3}$/.test(t) && Number(t) <= 130 ? Number(t) : null;
};

function Screening() {
  const navigate = useNavigate();
  const [ageText, setAgeText] = useState("");
  // No answer is preselected: each one must be a deliberate tap.
  const [yes, setYes] = useState<Partial<Record<YesNoKey, boolean>>>({});
  const [sent, setSent] = useState<{ answers: ScreeningAnswers; result: ScreeningResult } | null>(
    null,
  );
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
      if (result.status === "clear" && !result.limits.moderateOnly) return void (await next());
      setSent({ answers: a, result });
    } catch (err) {
      setError(failureText(err, "Không gửi được câu trả lời."));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (answers) void send(answers, false);
  }

  const attest = sent && (
    <Button rounded large className="mb-4" disabled={busy} onClick={() => send(sent.answers, true)}>
      Bác sĩ đã đồng ý
    </Button>
  );

  return (
    <OnboardPage step={1} title="An toàn trước khi tập">
      {sent === null ? (
        <form onSubmit={onSubmit}>
          <Block>Vài câu hỏi để Forge biết bạn tập ở mức nào là an toàn.</Block>
          <List strong inset>
            <FieldRow
              id="age"
              label="Bạn bao nhiêu tuổi?"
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
              Nhập tuổi bằng số, từ 0 đến 130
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
              Xem kết quả
            </Button>
          </Block>
        </form>
      ) : sent.result.status === "blocked" ? (
        <Block>
          <p role="alert">{BLOCKED_TEXT}</p>
        </Block>
      ) : sent.result.status === "see_doctor" ? (
        <Block>
          <p className="mb-4">{SEE_DOCTOR}</p>
          {attest}
          <a
            href={PARQ_VI}
            target="_blank"
            rel="noreferrer"
            className="block py-2 text-center text-ink"
          >
            Xem phiếu PAR-Q+ tiếng Việt
          </a>
        </Block>
      ) : (
        // status "clear" with moderateOnly: known disease, regular exerciser, no clearance yet.
        <Block>
          <p className="mb-4">{MODERATE_ONLY}</p>
          {attest}
          <Button rounded large clear disabled={busy} onClick={() => void next()}>
            Tiếp tục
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
