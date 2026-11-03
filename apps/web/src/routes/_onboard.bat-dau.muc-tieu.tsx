import { bmi } from "@forge/engine";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { t } from "../lib/i18n.ts";
import { readDraft, saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/muc-tieu")({ component: GoalPage });

function GoalPage() {
  const navigate = useNavigate();
  const [goal, setGoal] = useState(() => readDraft().goal ?? null);
  const body = readDraft().body;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!goal) return;
    saveDraft({ goal });
    void navigate({ to: "/bat-dau/lich" });
  }

  return (
    <OnboardPage step={3} title={t("Mục tiêu")}>
      <form onSubmit={onSubmit}>
        <GoalStep
          value={goal}
          onChange={setGoal}
          bmi={body ? bmi(body.weightKg, body.heightCm) : null}
        />
        <StepNav disabled={!goal} />
      </form>
    </OnboardPage>
  );
}
