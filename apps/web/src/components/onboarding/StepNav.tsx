import { Button } from "konsta/react";

/**
 * The step's one prominent button, pinned at the foot of the screen (the way back is the bar's
 * back button). The forms around it submit on it.
 */
export function StepNav({ disabled, label = "Tiếp tục" }: { disabled: boolean; label?: string }) {
  return (
    <div className="sticky bottom-0 mt-6 bg-bg px-[var(--margin)] pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Button large rounded type="submit" disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}
