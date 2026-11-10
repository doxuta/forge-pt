import {
  CHECKIN,
  type CheckinStatus,
  localDate,
  type Reason,
  type TargetWarning,
  type TodayTargets,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { shown, useHiddenNumbers, whyReasons } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { profileQueryOptions, readProfileFlag } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { dayShort } from "../lib/today.ts";
import { EyeIcon, EyeOffIcon } from "./icons.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { GlassButton, LinkRow } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

const SAVED_TARGETS = "targets";

export const targetsQueryOptions = queryOptions({
  queryKey: ["targets", "today"],
  queryFn: async () => {
    const targets = await api<TodayTargets>("/api/targets/today");
    // Saved for the rings and the weight card on Hôm nay, which still show today's copy offline.
    saveCopy(SAVED_TARGETS, targets);
    return targets;
  },
  retry: false,
});

/** Today's targets as last fetched on this device; null for another day's copy or none. */
export function savedTargets(): TodayTargets | null {
  const saved = readCopy<TodayTargets>(SAVED_TARGETS);
  return saved?.day === localDate(new Date()) ? saved : null;
}

/** What the weight tile and the weigh-in sheet read of the targets. */
export type SavedWeights = Pick<
  TodayTargets,
  "day" | "weighIn" | "lastWeighIn" | "recentWeighIns" | "trendKg"
>;

/**
 * The weigh-ins of the copy last saved on this device, whatever its day: on a morning with no
 * connection the weight tile and the weigh-in sheet still have the last weight to start from. An
 * older copy's "today" is over, so its weigh-in of that day is only the last one.
 */
export function savedWeights(): SavedWeights | null {
  const saved = readCopy<TodayTargets>(SAVED_TARGETS);
  const day = localDate(new Date());
  if (!saved || saved.day === day) return saved;
  return {
    day,
    weighIn: null,
    lastWeighIn: saved.lastWeighIn ?? null,
    recentWeighIns: saved.recentWeighIns ?? [],
    trendKg: saved.trendKg,
  };
}

/**
 * Pregnant or breastfeeding (status paused_screening): energy needs rise above maintenance, so no
 * kcal figure is shown as a target. NASEM 2023 DRI for Energy, tables 5-13 and 5-14: tissue
 * deposition from the 2nd trimester, 353–462 kcal/day for exclusive lactation in months 0–6.
 * Protein and fibre stay. The engine still keeps its internal number for the check-in rows.
 */
export const NO_KCAL_TARGET =
  "Khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo: nhu cầu cao hơn mức giữ cân vài trăm kcal mỗi ngày (từ quý 2 của thai kỳ, và khoảng 350–460 kcal mỗi ngày khi cho con bú hoàn toàn) và đổi theo từng tuần. Hãy ăn theo cảm giác đói no và theo lời dặn của bác sĩ hoặc nữ hộ sinh.";
/** The same in one short line, under Hôm nay's rings. */
export const NO_KCAL_TARGET_SHORT = "Mang thai hoặc cho con bú: Forge không đặt chỉ tiêu calo.";
/** No kcal figure is shown as a target (NO_KCAL_TARGET). */
export const noKcalTarget = (x: { status: CheckinStatus } | null | undefined): boolean =>
  x?.status === "paused_screening";

const LEARNING = "Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa để chỉ tiêu sát hơn.";
const STATUS_TEXT: Partial<Record<CheckinStatus, string>> = {
  calibrating: LEARNING,
  few_weighins: LEARNING,
  too_little_data: LEARNING,
  paused_screening: NO_KCAL_TARGET,
  intake_off: "Chỉ tiêu giữ nguyên vì tuần qua bạn ăn lệch chỉ tiêu.",
  recheck: "Forge nhờ bạn xem lại cách ăn và cách cân trước khi chỉnh tiếp.",
};

/**
 * A check-in held for weigh-ins, with its own numbers (the checkin.calibrating params): the Monday
 * it can start, last week's weigh-ins against the 4 it needs, or what is still missing. Never "weigh
 * more" while only the calendar holds it. Null without those numbers: LEARNING says it in general.
 */
export function holdLine(status: CheckinStatus, p: Reason["params"] = {}): string | null {
  // Held by the user's own off-target answer, not by learning: name that week, and that the date
  // still needs the weeks until it eaten close to target.
  if (status === "calibrating" && typeof p.readyFrom === "string" && typeof p.offWeek === "string")
    return t(
      "Tuần từ thứ Hai {off} bạn báo ăn lệch chỉ tiêu, nên Forge không tính. Forge sẽ chỉnh calo sớm nhất từ thứ Hai {day}, nếu các tuần tới đó bạn ăn gần đúng chỉ tiêu.",
      { off: dayShort(p.offWeek), day: dayShort(p.readyFrom) },
    );
  if (status === "calibrating" && typeof p.readyFrom === "string")
    return t("Forge đang làm quen với cơ thể bạn và sẽ chỉnh calo sớm nhất từ thứ Hai {day}.", {
      day: dayShort(p.readyFrom),
    });
  // last7 counts the weigh-ins the check-in could use: none from a day marked ill or away, nor a
  // far-off number left out, so it may be fewer than the user typed.
  if (status === "few_weighins" && typeof p.last7 === "number")
    return [
      t(
        "Tuần qua Forge dùng được {n} lần cân của bạn (không tính ngày khác thường hay số khác xa chưa xác nhận).",
        {
          n: p.last7,
        },
      ),
      t("Cân ít nhất {min} buổi sáng mỗi tuần thì Forge mới chỉnh calo.", {
        min: CHECKIN.minLast7,
      }),
    ].join(" ");
  // The engine names only the rule not met yet: too few weigh-ins, too few days, or both.
  const points = typeof p.points === "number" ? CHECKIN.minPoints - p.points : 0;
  const days = typeof p.spanDays === "number" ? CHECKIN.minSpanDays - p.spanDays : 0;
  if (status !== "too_little_data" || (points <= 0 && days <= 0)) return null;
  return [
    t("Forge chưa đủ số cân để chỉnh calo."),
    points > 0 ? t("Còn thiếu {n} lần cân.", { n: points }) : "",
    days > 0 ? t("Các lần cân cần kéo dài thêm {n} ngày.", { n: days }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const WARNING_TEXT: Record<TargetWarning, string> = {
  fast_loss: "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
  at_floor:
    "Chỉ tiêu đang ở mức thấp nhất Forge cho phép. Nếu thấy mệt, hãy chọn tốc độ chậm hơn trong Cài đặt.",
  lean_cut:
    "BMI của bạn dưới 20, nên Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, không cho ăn ít đi. Tập tạ đều vẫn giúp bớt mỡ và lên cơ.",
};

/** Kidney disease: protein is a ceiling of 0.8 g/kg (spec §8.7), never a target to reach. */
export const KIDNEY_PROTEIN_G_PER_KG = 0.8;

// The macro bar's parts in three shades of the one nutrition hue; the legend names each part with
// its grams, so colour never carries the meaning alone.
const MACRO_BG = {
  protein: "bg-protein",
  fat: "bg-nutrition/60",
  carb: "bg-nutrition/30",
} as const;

/**
 * "Chi tiết chỉ tiêu" on Hôm nay, a sheet opened from the summary's "Chi tiết": how today's
 * calories split into macros, what changes on Monday, and why. Always mounted: it is the one that
 * asks for the targets, which the summary and the weight tile read. Offline or on an error the
 * sheet shows today's saved copy and says so.
 */
export function TargetCard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const online = useOnline();
  const { user } = useRouteContext({ from: "/_app" });
  const profile = useQuery(profileQueryOptions);
  // As NextSessionCard: a brand-new user is sent to onboarding without a 409 first.
  const waitForProfile =
    readProfileFlag(user.id) === null && (profile.isPending || profile.data?.profile === null);
  const query = useQuery({ ...targetsQueryOptions, enabled: !waitForProfile });
  const [hidden, toggleHidden] = useHiddenNumbers();
  const [whyOpen, setWhyOpen] = useState(false);
  const stale = !online || query.isError;
  const data = query.data ?? savedTargets();

  if (!data || !open) return null;
  const n = (x: number) => shown(numberVi(x), hidden);
  const { macros, weekChange } = data;
  const kidney = macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  // Pregnant or breastfeeding: no kcal target, so neither its split nor its change nor a warning
  // about it; protein and fibre stay.
  const noKcal = noKcalTarget(data);
  const warnings = noKcal
    ? data.warnings.filter((w) => w !== "at_floor" && w !== "lean_cut")
    : data.warnings;

  const fiber =
    macros.fiberG > macros.fiberMinG
      ? `${n(macros.fiberMinG)}–${n(macros.fiberG)}`
      : n(macros.fiberMinG);
  // As on Tuần này: a hold with its numbers says what it waits for, never "weigh more" while only
  // the calendar holds it.
  const general = STATUS_TEXT[data.status];
  const statusText =
    holdLine(data.status, data.reasons.find((r) => r.ruleId === "checkin.calibrating")?.params) ??
    (general && t(general));
  // The Vietnamese stays the catalog key; the line is translated where it is shown.
  const proteinText = kidney
    ? t("Đạm tối đa {n} g", { n: n(macros.proteinG) })
    : t("Đạm {n} g", { n: n(macros.proteinG) });

  // Shares of the energy (4 kcal/g protein and carbs, 9 fat), not of the grams. Targets only: what
  // was eaten and what is left show in "Tóm tắt".
  const parts: { key: keyof typeof MACRO_BG; text: string; kcal: number }[] = [
    { key: "protein", text: proteinText, kcal: 4 * macros.proteinG },
    ...(noKcal
      ? []
      : [
          {
            key: "fat" as const,
            text: t("Béo {n} g", { n: n(macros.fatG) }),
            kcal: 9 * macros.fatG,
          },
          {
            key: "carb" as const,
            text: t("Tinh bột {n} g", { n: n(macros.carbG) }),
            kcal: 4 * macros.carbG,
          },
        ]),
  ];
  const totalKcal = parts.reduce((sum, part) => sum + part.kcal, 0);

  return (
    <>
      <ModalSheet label={t("Chi tiết chỉ tiêu")} onClose={onClose}>
        <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto pb-6">
          <SheetTitle
            onClose={onClose}
            action={
              <GlassButton
                aria-label={hidden ? t("Hiện số") : t("Ẩn số")}
                aria-pressed={hidden}
                onClick={toggleHidden}
              >
                {hidden ? <EyeIcon /> : <EyeOffIcon />}
              </GlassButton>
            }
          >
            {t("Chi tiết chỉ tiêu")}
          </SheetTitle>
          {stale && (
            <p className="px-4 pt-2 t-foot text-text-2">
              {t("Số đã lưu trên máy. Có mạng là Forge cập nhật.")}
            </p>
          )}
          <section className="mx-[var(--margin)] mt-4 rounded-3xl bg-sheet-card p-4">
            <p className="t-sub font-semibold">
              {noKcal
                ? t("Đạm và chất xơ hôm nay:")
                : t("Chỉ tiêu {kcal} kcal, chia ra:", { kcal: n(data.targetKcal) })}
            </p>
            {/* The legend below carries every value; under Ẩn số the bar is an empty track, since
                its widths would give the split away. */}
            {!noKcal && (
              <div
                data-testid="macro-bar"
                aria-hidden="true"
                className={`mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full ${hidden ? "bg-fill" : ""}`}
              >
                {!hidden &&
                  totalKcal > 0 &&
                  parts.map((part) => (
                    <span
                      key={part.key}
                      className={`h-full ${MACRO_BG[part.key]}`}
                      style={{ width: `${Math.round((part.kcal / totalKcal) * 1000) / 10}%` }}
                    />
                  ))}
              </div>
            )}
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 t-sub">
              {parts.map((part) => (
                <li key={part.key} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`size-2.5 shrink-0 rounded-full ${MACRO_BG[part.key]}`}
                  />
                  {part.text}
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-2 t-sub">
              <p className="text-text-2">{t("Chất xơ {n} g", { n: fiber })}</p>
              {statusText && <p>{statusText}</p>}
              {weekChange && !weekChange.undone && !noKcal && (
                <p>
                  {t("Chỉ tiêu mới từ thứ Hai: {to} kcal (trước {from} kcal).", {
                    to: n(weekChange.toKcal),
                    from: n(weekChange.fromKcal),
                  })}
                </p>
              )}
              {warnings.map((w) => (
                <p key={w}>{t(WARNING_TEXT[w])}</p>
              ))}
            </div>
          </section>
          <LinkRow sheet className="mt-4" onClick={() => setWhyOpen(true)}>
            {t("Cách Forge tính chỉ tiêu hôm nay")}
          </LinkRow>
        </div>
      </ModalSheet>
      {whyOpen && (
        <WhySheet reasons={whyReasons(data.reasons, hidden)} onClose={() => setWhyOpen(false)} />
      )}
    </>
  );
}
