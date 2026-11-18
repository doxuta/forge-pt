import analysis from "./analysis.ts";
import api from "./api.ts";
import body3d from "./body3d.ts";
import checkin from "./checkin.ts";
import content from "./content.ts";
import cycle from "./cycle.ts";
import exercises from "./exercises.ts";
import foodDays from "./food-days.ts";
import foodPhoto from "./food-photo.ts";
import handy from "./handy.ts";
import healthLink from "./health-link.ts";
import healthRecheck from "./health-recheck.ts";
import inbody from "./inbody.ts";
import library from "./library.ts";
import marks from "./marks.ts";
import nextStep from "./next-step.ts";
import notes from "./notes.ts";
import onboarding from "./onboarding.ts";
import polish from "./polish.ts";
import programme from "./programme.ts";
import progress from "./progress.ts";
import progressChecks from "./progress-checks.ts";
import session from "./session.ts";
import sessionEdit from "./session-edit.ts";
import settings from "./settings.ts";
import sheets from "./sheets.ts";
import shell from "./shell.ts";
import smart from "./smart.ts";
import standards from "./standards.ts";
import today from "./today.ts";
import todayOffline from "./today-offline.ts";
import week from "./week.ts";
import week3d from "./week3d.ts";
import weighIns from "./weigh-ins.ts";
import weighOnly from "./weigh-only.ts";
import year from "./year.ts";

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
  ...analysis,
  ...body3d,
  // Fix catalogs: one file per change, so work done in parallel never clashes.
  ...foodDays,
  ...weighIns,
  ...sessionEdit,
  ...progressChecks,
  ...checkin,
  ...todayOffline,
  ...healthRecheck,
  ...polish,
  ...standards,
  ...smart,
  ...handy,
  ...marks,
  ...cycle,
  ...year,
  ...notes,
  ...healthLink,
  ...foodPhoto,
  ...nextStep,
  ...weighOnly,
  ...programme,
  ...week3d,
};
