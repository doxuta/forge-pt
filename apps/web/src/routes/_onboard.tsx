import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireMe, useLogoutOn401 } from "../lib/guards.ts";

// Pathless layout for /bat-dau/*: logged in only. Checking the profile here would loop, since
// these are the screens that create it.
export const Route = createFileRoute("/_onboard")({
  beforeLoad: async ({ context }) => ({ user: await requireMe(context) }),
  component: OnboardLayout,
});

function OnboardLayout() {
  useLogoutOn401();
  return <Outlet />;
}
