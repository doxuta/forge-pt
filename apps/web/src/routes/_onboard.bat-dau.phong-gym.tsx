import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { OnboardPage } from "../components/onboarding/OnboardPage.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
import { t } from "../lib/i18n.ts";
import { type GymValue, readDraft, saveDraft } from "../lib/onboarding.ts";

export const Route = createFileRoute("/_onboard/bat-dau/phong-gym")({ component: GymPage });

const EMPTY: GymValue = { equipmentIds: [], gymHasAc: false };

function GymPage() {
  const navigate = useNavigate();
  const [gym, setGym] = useState(() => readDraft().gym ?? EMPTY);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveDraft({ gym });
    void navigate({ to: "/bat-dau/kinh-nghiem" });
  }

  return (
    <OnboardPage step={5} title={t("Phòng tập")}>
      <form onSubmit={onSubmit}>
        <GymStep value={gym} onChange={setGym} />
        {/* No equipment at all would leave the planner nothing to choose from. */}
        <StepNav disabled={gym.equipmentIds.length === 0} />
      </form>
    </OnboardPage>
  );
}
