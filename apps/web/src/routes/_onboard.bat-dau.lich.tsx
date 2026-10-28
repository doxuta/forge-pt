import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Navbar, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { ScheduleStep } from "../components/onboarding/ScheduleStep.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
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
    <Page>
      <Navbar title={<h1>Lịch tập</h1>} />
      <form onSubmit={onSubmit}>
        <ScheduleStep value={schedule} onChange={setSchedule} />
        <StepNav back="/bat-dau/muc-tieu" disabled={false} />
      </form>
    </Page>
  );
}
