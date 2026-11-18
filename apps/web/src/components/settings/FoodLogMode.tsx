import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { failureText, putJson } from "../../lib/api.ts";
import { t } from "../../lib/i18n.ts";
import { type Profile, profileQueryOptions } from "../../lib/onboarding.ts";
import { CheckIcon } from "../icons.tsx";
import { Section } from "../ui.tsx";

const OPTIONS = [
  [true, "Ghi món ăn mỗi ngày"],
  [false, "Chỉ cần cân"],
] as const;

/**
 * Cài đặt › Ghi món ăn: whether Hôm nay asks for food. "Chỉ cần cân" is for the weeks the food log
 * is the thing that makes him stop opening the app: the weigh-ins alone still let Monday's
 * check-in move the calories. Saved at once (PUT /api/profile/log-food); Hôm nay follows on its
 * next read of the day's targets.
 */
export function FoodLogMode() {
  const queryClient = useQueryClient();
  const profile = useQuery(profileQueryOptions).data?.profile;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;
  const now = profile.logFood !== false;

  async function pick(logFood: boolean) {
    if (logFood === now || busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await putJson<{ profile: Profile }>("/api/profile/log-food", { logFood });
      queryClient.setQueryData(profileQueryOptions.queryKey, saved);
      await queryClient.invalidateQueries({ queryKey: ["targets"] });
    } catch (err) {
      setError(failureText(err, t("Chưa lưu được.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      id="ghi-mon-title"
      title={t("Ghi món ăn")}
      list
      footer={t(
        "Chỉ cần cân: Hôm nay chỉ còn cân, ngủ và tập. Forge vẫn chỉnh calo mỗi thứ Hai từ số cân và nói bằng món quen của bạn. Muốn ghi món lúc nào vẫn dùng được nút +.",
      )}
    >
      <div className="rows">
        {OPTIONS.map(([value, label]) => (
          <div key={label}>
            <button
              type="button"
              aria-pressed={now === value}
              className="row"
              disabled={busy}
              onClick={() => void pick(value)}
            >
              <span className="min-w-0 flex-1">{t(label)}</span>
              {now === value && <CheckIcon className="size-5 shrink-0 text-ink" />}
            </button>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 px-[calc(var(--margin)+16px)] t-foot text-destructive">
          {error}
        </p>
      )}
    </Section>
  );
}
