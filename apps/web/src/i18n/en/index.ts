import api from "./api.ts";
import body3d from "./body3d.ts";
import content from "./content.ts";
import exercises from "./exercises.ts";
import inbody from "./inbody.ts";
import library from "./library.ts";
import onboarding from "./onboarding.ts";
import progress from "./progress.ts";
import session from "./session.ts";
import settings from "./settings.ts";
import sheets from "./sheets.ts";
import shell from "./shell.ts";
import today from "./today.ts";
import week from "./week.ts";

/** Every English line, keyed by the Vietnamese it replaces. One file per area, so areas never clash. */
export const EN: Readonly<Record<string, string>> = {
  ...shell,
  ...today,
  ...week,
  ...progress,
  ...session,
  ...sheets,
  ...settings,
  ...library,
  ...onboarding,
  ...api,
  ...content,
  ...exercises,
  ...inbody,
  ...body3d,
};
