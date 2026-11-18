import {
  daysBetween,
  localDate,
  PROGRAMME_SUGGEST,
  type ProgrammeSuggestion,
  type Reason,
} from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useId, useState } from "react";
import { failureText, putJson } from "../lib/api.ts";
import { t } from "../lib/i18n.ts";
import { type Profile, profileQueryOptions } from "../lib/onboarding.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { refreshQueue } from "./NextSessionCard.tsx";
import { MoreRow, Section } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

/** The day "Giữ" was tapped, on this device (lib/savedCopy.ts), as the other dismissals are kept. */
const KEPT = "programme.kept";
const WHY: Reason[] = [{ ruleId: "programme.full_body" }];

/** Whether "Giữ" still hides the offer: for PROGRAMME_SUGGEST.keepDays from the day it was tapped. */
export const offerKept = (today: string): boolean => {
  const day = readCopy<string>(KEPT);
  return (
    typeof day === "string" &&
    daysBetween(day, today) >= 0 &&
    daysBetween(day, today) < PROGRAMME_SUGGEST.keepDays
  );
};

/**
 * Tuần này's offer of a programme with fewer days, after two weeks that held at most half the
 * planned sessions (suggestProgramme, sent by GET /api/week). It says what the two weeks were and
 * what the switch means, and changes nothing by itself: "Đổi" saves the days through the profile,
 * as Cài đặt does (the server then switches the programme), "Giữ" puts the card away for 4 weeks.
 */
export function ProgrammeOffer({ offer }: { offer: ProgrammeSuggestion }) {
  const titleId = useId();
  const queryClient = useQueryClient();
  const profile = useQuery(profileQueryOptions).data?.profile;
  const today = localDate(new Date());
  const [kept, setKept] = useState(() => offerKept(today));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [why, setWhy] = useState(false);
  const [older, last] = offer.weeks;
  if (kept || !older || !last) return null;

  async function change(current: Profile) {
    setBusy(true);
    setFailed(null);
    try {
      // PUT /api/profile replaces the whole row: the profile as it is now, with the new days.
      const saved = await putJson<{ profile: Profile }>("/api/profile", {
        ...current,
        daysPerWeek: offer.days,
      });
      queryClient.setQueryData(profileQueryOptions.queryKey, saved);
      // The programme, so the next session and the week; the days also feed the calorie estimate.
      refreshQueue(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["targets"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
    } catch (err) {
      setFailed(failureText(err, t("Không lưu được. Thử lại.")));
      setBusy(false);
    }
  }

  return (
    <Section id={titleId} title={t("Giáo án {days} buổi mỗi tuần", { days: offer.days })}>
      <div className="rows">
        <div>
          <div className="px-4 pt-4">
            <p className="t-sub text-text">
              {t(
                "Tuần trước nữa bạn tập {older} buổi, tuần trước {last} buổi; kế hoạch là {planned} buổi mỗi tuần.",
                { older: older.done, last: last.done, planned: offer.planned },
              )}
            </p>
            <p className="mt-1 t-foot text-text-2">
              {t(
                "Giáo án {days} buổi tập toàn thân mỗi buổi, nên tuần ít buổi vẫn tập được mọi nhóm cơ lớn; muốn đổi lại thì vào Cài đặt.",
                { days: offer.days },
              )}
            </p>
          </div>
          <div className="flex gap-2 px-4 pt-3 pb-4">
            <Button
              rounded
              className="min-h-11 flex-1"
              // Without the profile there is no row to save the days into.
              disabled={busy || !profile}
              onClick={() => profile && void change(profile)}
            >
              {t("Đổi sang {days} buổi", { days: offer.days })}
            </Button>
            <Button
              rounded
              clear
              className="min-h-11 w-auto px-4"
              disabled={busy}
              onClick={() => {
                saveCopy(KEPT, today);
                setKept(true);
              }}
            >
              {t("Giữ {planned} buổi", { planned: offer.planned })}
            </Button>
          </div>
          {failed && (
            <p role="alert" className="px-4 pb-3 t-foot text-destructive">
              {failed}
            </p>
          )}
          <MoreRow onClick={() => setWhy(true)}>
            {t("Tìm hiểu thêm về giáo án {days} buổi", { days: offer.days })}
          </MoreRow>
        </div>
      </div>
      {why && <WhySheet reasons={WHY} onClose={() => setWhy(false)} />}
    </Section>
  );
}
