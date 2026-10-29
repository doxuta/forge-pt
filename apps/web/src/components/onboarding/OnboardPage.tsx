import { Navbar, Page } from "konsta/react";
import type { ReactNode } from "react";
import { BackLink } from "../BackLink.tsx";

export const ONBOARD_STEPS = 6;

/**
 * A wizard step's frame: a transparent bar with the back button from step 2 and "Bước 2/6" in its
 * middle, then the step's title as a large heading at the left. Only the first step has no back.
 */
export function OnboardPage({
  step,
  title,
  intro,
  children,
}: {
  step: number;
  title: string;
  /** A line under the title. */
  intro?: string;
  children: ReactNode;
}) {
  return (
    <Page>
      <Navbar
        transparent
        left={step > 1 ? <BackLink /> : undefined}
        title={<span className="t-foot text-text-2">{`Bước ${step}/${ONBOARD_STEPS}`}</span>}
        colors={{ bgIos: "bg-bg" }}
      />
      <header className="px-[calc(var(--margin)+4px)] pt-3">
        <h1 className="t-title1">{title}</h1>
        {intro && <p className="mt-1 t-body text-text-2">{intro}</p>}
      </header>
      {children}
    </Page>
  );
}
