import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Actions, ActionsButton, ActionsGroup } from "konsta/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { PlusIcon } from "./icons.tsx";
import { SportLogSheet } from "./SportLogSheet.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { GlassButton } from "./ui.tsx";
import { WeighInSheet } from "./WeighInSheet.tsx";

/**
 * Hôm nay's one way in for logging: a glass "+" in the top bar opening an action sheet. The meal
 * sheet belongs to Hôm nay (one sheet and one undo note for the whole screen), so it only asks
 * for it; the weigh-in and sport sheets live here, and the tape measurements have their own page.
 */
export function LogMenu({ onLogFood }: { onLogFood: () => void }) {
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<"weigh" | "sport" | null>(null);
  const navigate = useNavigate();
  // Today's weigh-in from TargetCard's query (or today's saved copy offline), never fetched from
  // here: TargetCard waits for the profile check before asking a brand-new user's targets.
  const { data } = useQuery({ ...targetsQueryOptions, enabled: false });
  const weighIn = (data ?? savedTargets())?.weighIn ?? null;
  const pick = (run: () => void) => () => {
    setMenu(false);
    run();
  };
  const close = () => setOpen(null);
  return (
    <>
      <GlassButton aria-label="Ghi" aria-haspopup="dialog" onClick={() => setMenu(true)}>
        <PlusIcon />
      </GlassButton>
      {/* On the body: inside the top bar the sheet would be clipped to the bar's corner. */}
      {createPortal(
        <>
          <Actions data-log-menu opened={menu} onBackdropClick={() => setMenu(false)}>
            <ActionsGroup>
              <ActionsButton bold onClick={pick(onLogFood)}>
                Ghi bữa ăn
              </ActionsButton>
              <ActionsButton onClick={pick(() => setOpen("weigh"))}>
                {weighIn ? "Sửa cân nặng" : "Nhập cân nặng"}
              </ActionsButton>
              <ActionsButton onClick={pick(() => setOpen("sport"))}>Ghi thể thao</ActionsButton>
              <ActionsButton onClick={pick(() => void navigate({ to: "/so-do" }))}>
                Nhập số đo
              </ActionsButton>
            </ActionsGroup>
            <ActionsGroup>
              <ActionsButton onClick={() => setMenu(false)}>Huỷ</ActionsButton>
            </ActionsGroup>
          </Actions>
          {open === "weigh" && <WeighInSheet today={weighIn} onClose={close} />}
          {open === "sport" && <SportLogSheet onClose={close} />}
        </>,
        document.body,
      )}
    </>
  );
}
