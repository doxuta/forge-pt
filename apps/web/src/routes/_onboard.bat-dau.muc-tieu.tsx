import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Navbar, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { GoalStep } from "../components/onboarding/GoalStep.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { readDraft, saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/muc-tieu")({ component: GoalPage });

function GoalPage() {
  const navigate = useNavigate();
  const [goal, setGoal] = useState(() => readDraft().goal ?? null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!goal) return;
    saveDraft({ goal });
    void navigate({ to: "/bat-dau/lich" });
  }

  return (
    <Page>
      <Navbar title={<h1>Mục tiêu</h1>} />
      <form onSubmit={onSubmit}>
        <GoalStep value={goal} onChange={setGoal} />
        <StepNav back="/bat-dau/ho-so" disabled={!goal} />
      </form>
    </Page>
  );
}
