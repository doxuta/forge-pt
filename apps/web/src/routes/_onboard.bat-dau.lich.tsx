import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { t } from "../lib/i18n.ts";
import { readDraft, type ScheduleValue, saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/lich")({ component: SchedulePage });

const DEFAULT: ScheduleValue = { daysPerWeek: 4, minutesPerSession: 60, preferredTime: null };

function SchedulePage() {
  const navigate = useNavigate();
  const [schedule, setSchedule] = useState(() => readDraft().schedule ?? DEFAULT);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveDraft({ schedule });
    void navigate({ to: "/bat-dau/phong-gym" });
  }

  return (
    <OnboardPage step={4} title={t("Lịch tập")}>
      <form onSubmit={onSubmit}>
        <ScheduleStep value={schedule} onChange={setSchedule} />
        <StepNav disabled={false} />
      </form>
    </OnboardPage>
  );
}
