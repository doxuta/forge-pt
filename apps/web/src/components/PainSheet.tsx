import {
  isNewPain,
  JOINT_VI,
  JOINTS,
  PAIN_SITE_MIN,
  type PainKind,
  type PainSite,
  painFlagsMuscles,
  painLight,
} from "@forge/engine";
import { Block, Button } from "konsta/react";
import { CHOICE } from "../lib/classes.ts";
import { t } from "../lib/i18n.ts";
import { ScalePicker } from "./FinishSheet.tsx";
import { ModalSheet, SheetTitle } from "./ModalSheet.tsx";
import { Choice } from "./onboarding/Choice.tsx";
import { LinkRow } from "./ui.tsx";

const capitalized = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Chips, not a list: seven rows would push "Dừng bài này" and its buttons off the sheet. */
function SitePicker({
  value,
  onPick,
}: {
  value: PainSite | null;
  onPick: (site: PainSite) => void;
}) {
  const sites: readonly (readonly [PainSite, string])[] = [
    ...JOINTS.map((j) => [j, capitalized(t(JOINT_VI[j]))] as const),
    ["unknown", t("Không rõ")],
  ];
  return (
    <fieldset className="px-[calc(var(--margin)+16px)]">
      <legend className="pt-8 pb-2 t-head text-text-2">{t("Đau ở đâu?")}</legend>
      <ul className="flex flex-wrap gap-2">
        {sites.map(([s, label]) => (
          <li key={s}>
            <Button
              rounded
              tonal={value !== s}
              colors={value === s ? undefined : CHOICE}
              type="button"
              className="min-h-11 px-4"
              aria-pressed={value === s}
              onClick={() => onPick(s)}
            >
              {label}
            </Button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** Pain for the set being done (kept as pendingPain until "Xong hiệp"). Render only while open. */
export function PainSheet({
  value,
  kind,
  site,
  canReduce,
  reduceNote = null,
  canSwap,
  onPick,
  onKind,
  onSite,
  onSwap,
  onSkip,
  onReduce,
  onLearn,
  onClose,
}: {
  value: number | null;
  /** The answer to "Đau này mới hay đã lâu?"; null until answered. */
  kind: PainKind | null;
  /** The answer to "Đau ở đâu?"; null until answered. */
  site: PainSite | null;
  canReduce: boolean;
  /** Why "Giảm 10%" is off (e.g. already the lightest step), shown under it. */
  reduceNote?: string | null;
  /** False when no swap is left that spares the painful muscles (new pain filters them out). */
  canSwap: boolean;
  onPick: (level: number) => void;
  onKind: (kind: PainKind) => void;
  onSite: (site: PainSite) => void;
  onSwap: () => void;
  /** Drops the exercise: its open sets stay unlogged. */
  onSkip: () => void;
  onReduce: () => void;
  /**
   * Opens the library card. The caller renders it as a sibling of this sheet: Konsta's sheet has no
   * portal and its transform would make it the containing block of a nested fixed WhySheet.
   */
  onLearn: () => void;
  onClose: () => void;
}) {
  const kinds = [
    ["acute", t("Đau mới hoặc khác lạ")],
    ["chronic", t("Đau đã lâu, quen thuộc, không nặng thêm")],
  ] as const;
  // Red during a set is pain above 5, the same line the pain.light card draws.
  const red = value !== null && painLight(value, null, false) === "red";
  // New pain, or long-standing pain at the ceiling: avoid the area, do not just lighten the lift.
  const fresh = isNewPain(value, kind);
  const swap = (
    <Button rounded large onClick={onSwap}>
      {t("Đổi bài")}
    </Button>
  );
  const reduce = (
    <>
      <Button rounded large clear disabled={!canReduce} onClick={onReduce}>
        {t("Giảm 10%")}
      </Button>
      {!canReduce && reduceNote && <p className="t-sub text-text-2">{reduceNote}</p>}
    </>
  );
  return (
    <ModalSheet label={t("Đau ở mức nào? (0–10)")} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto">
        <SheetTitle onClose={onClose}>{t("Đau ở mức nào? (0–10)")}</SheetTitle>
        <Block>
          <p className="mb-3 t-sub text-text-2">{t("0 là không đau, 10 là đau nhất.")}</p>
          <ScalePicker legend={t("Mức đau")} from={0} to={10} value={value} onPick={onPick} />
        </Block>
        {value !== null && value > 0 && (
          <>
            <Choice
              legend={t("Đau này mới hay đã lâu?")}
              name="pain-kind"
              options={kinds}
              value={kind}
              onChange={onKind}
            />
            {value >= PAIN_SITE_MIN && <SitePicker value={site} onPick={onSite} />}
            {site !== null &&
              site !== "unknown" &&
              value >= PAIN_SITE_MIN &&
              painFlagsMuscles({ pain: value, painKind: kind, painSite: site }) && (
                <p className="mt-2 px-[calc(var(--margin)+16px)] t-sub text-text-2">
                  {t("Trong 7 ngày, Forge tránh mọi bài đè lên {joint}.", {
                    joint: t(JOINT_VI[site]),
                  })}
                </p>
              )}
            <Block>
              <p className="t-sub text-text-2">
                {t("Đau mới: mới chấn thương, sưng, đau tăng dần, tê, yếu hoặc đau nhói.")}
              </p>
              {fresh && (
                <div className="mt-4 space-y-2">
                  {kind === "chronic" && (
                    <p className="t-sub">{t("Mức này Forge tính như đau mới.")}</p>
                  )}
                  <p className="font-semibold">
                    {t("Dừng bài này. Nếu đổi, chọn bài không đụng chỗ đau.")}
                  </p>
                  <p className="t-sub">
                    {t("Nên đi khám bác sĩ hoặc chuyên viên vật lý trị liệu.")}
                  </p>
                  {canSwap ? (
                    swap
                  ) : (
                    <p className="t-sub">{t("Không còn bài thay nào tránh được chỗ đau này.")}</p>
                  )}
                  <Button rounded large clear={canSwap} onClick={onSkip}>
                    {t("Bỏ bài này")}
                  </Button>
                </div>
              )}
              {kind === "chronic" && !fresh && (
                <div className="mt-4 space-y-2">
                  <p className="font-semibold">{t("Không cần bỏ bài, chỉ cần tập nhẹ đi")}</p>
                  <p className="t-sub">
                    {t("Giảm tạ, làm biên độ ngắn hơn hoặc đổi kiểu bài, miễn đau vẫn chịu được.")}
                  </p>
                  {reduce}
                  {swap}
                </div>
              )}
              {kind === null && red && (
                <div className="mt-4 space-y-2">
                  <p className="font-semibold">{t("Nên đổi bài hoặc giảm tạ")}</p>
                  {canSwap ? (
                    swap
                  ) : (
                    <p className="t-sub">{t("Không còn bài thay nào tránh được chỗ đau này.")}</p>
                  )}
                  {reduce}
                </div>
              )}
            </Block>
          </>
        )}
        <LinkRow sheet className="mb-6" onClick={onLearn}>
          {t("Tìm hiểu thêm về báo đau")}
        </LinkRow>
      </div>
    </ModalSheet>
  );
}
