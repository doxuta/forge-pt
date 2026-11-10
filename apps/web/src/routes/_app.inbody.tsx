import type { InBodyScan } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button, Segmented, SegmentedButton } from "konsta/react";
import { useState } from "react";
import {
  BodyFillIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  TargetIcon,
  TrendUpIcon,
} from "../components/icons.tsx";
import { Body3D } from "../components/inbody/Body3D.tsx";
import {
  AdviceCard,
  HistoryCard,
  LatestCard,
  PartsCard,
} from "../components/inbody/InBodyCards.tsx";
import { InBodySheet } from "../components/inbody/InBodySheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { GlassButton, Panel } from "../components/ui.tsx";
import { inbodyQueryOptions } from "../data/inbody.ts";
import { ApiError, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { useOnline } from "../lib/online.ts";

export const Route = createFileRoute("/_app/inbody")({
  // ?them=1 opens the add sheet straight away (the + menu's way in).
  validateSearch: (search: Record<string, unknown>): { them?: 1 } =>
    String(search.them) === "1" ? { them: 1 } : {},
  component: InBodyPage,
});

/**
 * InBody: the latest scan as a 3D body (muscle or fat per part), its figures, Forge's reading with
 * the muscles to train more, each part's numbers, and the change across scans. A photo of the
 * result sheet (or the numbers typed in) adds a scan.
 */
// The anatomical body (body3dScene.ts) replaced the capsule figure the owner found ugly; this
// switch turns the card off again without touching the rest of the screen.
const BODY_3D = true;

/** What a first scan opens on this screen, a glyph each: the empty state's three lines. */
const UNLOCKS = [
  [BodyFillIcon, "Cơ và mỡ của từng tay, chân và thân trên mô hình 3D."],
  [TargetIcon, "Nhóm cơ đang kém, để Forge thêm hiệp cho đúng chỗ."],
  [TrendUpIcon, "Từ lần đo thứ hai: bạn đang lên cơ hay lên mỡ."],
] as const;

function InBodyPage() {
  const online = useOnline();
  const [hidden, toggleHidden] = useHiddenNumbers();
  const { them } = Route.useSearch();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(them === 1);
  const { data, isError, error } = useQuery(inbodyQueryOptions);
  const latest = data?.scans[0];

  const close = () => {
    setAdding(false);
    // Opened by the link: a reload or a step back must not open it again.
    if (them) void navigate({ to: "/inbody", search: {}, replace: true });
  };

  return (
    <TabPage
      title="InBody"
      actions={
        <>
          <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
            {hidden ? <EyeIcon /> : <EyeOffIcon />}
          </GlassButton>
          <GlassButton aria-label={t("Thêm kết quả InBody")} onClick={() => setAdding(true)}>
            <PlusIcon />
          </GlassButton>
        </>
      }
    >
      {data ? (
        latest ? (
          <>
            {/* No parts on this scan, no figure: a grey body would only cost three.js and WebGL. */}
            {BODY_3D && (latest.lean || latest.fat) && (
              <BodyCard key={latest.id} scan={latest} hidden={hidden} />
            )}
            <LatestCard scan={latest} hidden={hidden} />
            {data.advice && <AdviceCard advice={data.advice} hidden={hidden} />}
            <PartsCard scan={latest} hidden={hidden} />
            <HistoryCard scans={data.scans} hidden={hidden} />
          </>
        ) : (
          // No scan yet: the body glyph, what the machine is, what a result opens here, one action.
          // (It was one sentence and a button over three quarters of a black screen.)
          <Panel>
            <div className="flex flex-col items-center text-center">
              <span
                aria-hidden="true"
                className="flex size-16 items-center justify-center rounded-full bg-body/15 text-body"
              >
                <BodyFillIcon className="size-9" />
              </span>
              <p className="mt-3 t-title3">{t("Chưa có kết quả InBody")}</p>
              <p className="mt-1 t-sub text-text-2">
                {t(
                  "InBody là máy đo lượng cơ, mỡ và nước trong cơ thể, cho từng tay, chân và thân.",
                )}
              </p>
            </div>
            <ul
              aria-label={t("Một kết quả cho bạn thấy")}
              className="mt-4 space-y-3 border-t border-separator pt-4"
            >
              {UNLOCKS.map(([Icon, line]) => (
                <li key={line} className="flex items-start gap-3 t-sub">
                  <Icon className="mt-px size-5 shrink-0 text-body" />
                  <span className="min-w-0 flex-1">{t(line)}</span>
                </li>
              ))}
            </ul>
            <Button large rounded className="mt-5 min-h-11" onClick={() => setAdding(true)}>
              {t("Thêm kết quả đầu tiên")}
            </Button>
          </Panel>
        )
      ) : !online || (isError && !(error instanceof ApiError)) ? (
        <Panel>{t("Cần mạng để xem kết quả InBody.")}</Panel>
      ) : isError ? (
        <Panel>{failureText(error, t("Không tải được kết quả InBody."))}</Panel>
      ) : (
        <Panel role="status">{t("Đang tải…")}</Panel>
      )}
      {adding && <InBodySheet onClose={close} />}
    </TabPage>
  );
}

/**
 * The latest scan as a 3D body, muscle or fat per part, with what it is (a model, not a photo).
 * It opens on a view the scan has numbers for, and a missing block cannot be picked. Keyed by the
 * scan, so a new latest scan starts afresh.
 */
function BodyCard({ scan, hidden }: { scan: InBodyScan; hidden: boolean }) {
  // Muscle and fat are the scan's two views; the skeleton is the model's own, with no numbers on it.
  const [view, setView] = useState<"lean" | "fat" | "bones">(scan.lean ? "lean" : "fat");
  const [mode, setMode] = useState<"lean" | "fat">(scan.lean ? "lean" : "fat");
  return (
    <Panel aria-label={t("Cơ thể 3D")}>
      <Segmented strong>
        {(["lean", "fat", "bones"] as const).map((v) => (
          <SegmentedButton
            key={v}
            type="button"
            className="min-h-11"
            active={view === v}
            aria-pressed={view === v}
            disabled={v !== "bones" && !scan[v]}
            onClick={() => {
              setView(v);
              if (v !== "bones") setMode(v);
            }}
          >
            {v === "lean" ? t("Cơ") : v === "fat" ? t("Mỡ") : t("Xương")}
          </SegmentedButton>
        ))}
      </Segmented>
      <div className="mt-3">
        <Body3D
          lean={scan.lean}
          fat={scan.fat}
          mode={mode}
          layer={view === "bones" ? "skeleton" : "muscle"}
          hidden={hidden}
        />
      </div>
      <p className="mt-2 t-foot text-text-2">
        {t("Mô hình vẽ từ số đo của lần gần nhất, không phải ảnh chụp. Chỗ chưa đo là ước tính.")}
      </p>
    </Panel>
  );
}
