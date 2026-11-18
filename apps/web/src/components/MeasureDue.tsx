import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { t } from "../lib/i18n.ts";
import { ChevronRightIcon } from "./icons.tsx";

/**
 * Hôm nay's one line on a measuring day (the cadence chosen in Hồ sơ has passed): a row to the
 * measuring page. Nothing on other days.
 */
export function MeasureDue() {
  const { data } = useQuery(statsQueryOptions);
  if (!(data ?? savedStats())?.measureDue) return null;
  return (
    <div className="rows mt-3">
      <div>
        <Link to="/so-do" className="row min-h-11">
          <span className="min-w-0 flex-1">
            <span className="block">{t("Đến lịch đo số đo")}</span>
            <span className="block t-foot text-text-2">
              {t("Mất khoảng 5 phút, đo sau khi dậy, trước khi ăn")}
            </span>
          </span>
          <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
        </Link>
      </div>
    </div>
  );
}
