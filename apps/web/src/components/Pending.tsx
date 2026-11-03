import { Block, Page, Preloader } from "konsta/react";
import { t } from "../lib/i18n.ts";

// Shown while a route waits on the network, e.g. the first /api/me with no cached user.
export function Pending() {
  return (
    <Page>
      <Block className="flex flex-col items-center gap-3" role="status">
        <Preloader />
        <span>{t("Đang tải…")}</span>
      </Block>
    </Page>
  );
}
