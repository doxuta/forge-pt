import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Navbar, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { GymStep } from "../components/onboarding/GymStep.tsx";
import { StepNav } from "../components/onboarding/StepNav.tsx";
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
    <Page>
      <Navbar title={<h1>Phòng gym</h1>} />
      <form onSubmit={onSubmit}>
        <GymStep value={gym} onChange={setGym} />
        {/* No equipment at all would leave the planner nothing to choose from. */}
        <StepNav back="/bat-dau/lich" disabled={gym.equipmentIds.length === 0} />
      </form>
    </Page>
  );
}
