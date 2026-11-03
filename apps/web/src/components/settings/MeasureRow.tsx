import { SITE_SHORT_VI } from "@forge/content";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { List, ListButton, ListItem } from "konsta/react";
import { bodyQueryOptions } from "../../data/body.ts";
import { useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { dayShort } from "../../lib/today.ts";

/**
 * Hồ sơ's tape measurements, under the weigh-ins: the day of the last session with each site's
 * latest value (only the day while numbers are hidden), and the way to the measuring page. A
 * button, never a submit: it sits inside Hồ sơ's form.
 */
export function MeasureRow() {
  const { data, isLoading } = useQuery(bodyQueryOptions);
  const [hidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const summary = data?.readings
    .flatMap((r) => (r.last ? [`${t(SITE_SHORT_VI[r.site])} ${numberVi(r.last.cm)}`] : []))
    .join(" · ");
  return (
    <section aria-labelledby="measures">
      <h2 id="measures" className="px-[calc(var(--margin)+16px)] pt-8 t-head text-text-2">
        {t("Số đo cơ thể")}
      </h2>
      <List strong inset className="mt-2">
        {isLoading ? (
          <ListItem title={t("Lần đo gần nhất")} after="…" footer={t("Đang tải…")} />
        ) : (
          data?.lastDay && (
            <ListItem
              title={t("Lần đo gần nhất")}
              after={<span className="font-semibold text-text">{dayShort(data.lastDay)}</span>}
              footer={hidden ? undefined : summary}
            />
          )
        )}
        <ListButton type="button" linkProps={{ onClick: () => void navigate({ to: "/so-do" }) }}>
          {t("Nhập số đo")}
        </ListButton>
      </List>
    </section>
  );
}
