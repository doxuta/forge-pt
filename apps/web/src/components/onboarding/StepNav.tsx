import { Link, type LinkProps } from "@tanstack/react-router";
import { Block, Button } from "konsta/react";

/** Submit button plus "Quay lại" for a wizard step; the installed app has no browser back. */
export function StepNav({
  back,
  disabled,
  label = "Tiếp tục",
}: {
  back: LinkProps["to"];
  disabled: boolean;
  label?: string;
}) {
  return (
    <Block>
      <Button large rounded type="submit" disabled={disabled}>
        {label}
      </Button>
      <Link to={back} className="mt-2 block min-h-11 py-2 text-center t-body text-ink">
        Bước trước
      </Link>
    </Block>
  );
}
