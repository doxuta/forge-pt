import { ddmm, foodTime, localDate } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, failureText, postJson } from "../../lib/api.ts";
import { t } from "../../lib/i18n.ts";
import { TabPage } from "../TabPage.tsx";
import { ActionRow, Section, TextRows } from "../ui.tsx";

/**
 * Cài đặt › Số bước từ iPhone: a Shortcut on his iPhone sends the Health app's step count to
 * Forge each day (POST /api/ingest/health), so the one thing never typed is never missing. This
 * page makes the personal code the Shortcut carries (shown once), walks through building the
 * Shortcut, says when a number last arrived, and takes the code back.
 */

type TokenState = { createdAt: string; lastUsedAt: string | null } | null;
type State = { token: TokenState };
const KEY = ["ingest", "token"] as const;
export const ingestTokenQueryOptions = {
  queryKey: KEY,
  queryFn: () => api<State>("/api/ingest/token"),
} as const;

export const HEALTH_LINK_TITLE = "Số bước từ iPhone";

// The Shortcuts app's own action names in English follow in brackets: its Vietnamese names differ
// between iOS versions.
const STEPS = [
  "Mở app Phím tắt (Shortcuts) trên iPhone, tạo một phím tắt mới.",
  "Thêm thao tác tìm mẫu sức khoẻ (Find Health Samples): loại Bước (Steps), ngày bắt đầu trong 7 ngày qua.",
  "Thêm thao tác tính thống kê (Calculate Statistics): chọn Tổng (Sum) của các mẫu vừa tìm.",
  "Thêm thao tác lấy nội dung của URL (Get Contents of URL): dán địa chỉ bên dưới, phương thức POST.",
  "Trong thao tác đó, thêm tiêu đề (Header) tên Authorization, giá trị là dòng “Bearer …” bên dưới.",
  "Phần nội dung yêu cầu chọn JSON, thêm một trường tên stepsWeek, kiểu Số, giá trị là kết quả thống kê.",
  "Chạy thử một lần và cho phép phím tắt đọc Sức khoẻ. Trang này sẽ báo đã nhận số.",
  "Sang tab Tự động hoá (Automation): tạo tự động hoá theo giờ trong ngày, chạy ngay không hỏi, chọn phím tắt này.",
];

/** "14:52 ngày 18/11" / "14:52 on 18/11", Vietnam time. */
const when = (iso: string) => {
  const at = new Date(iso);
  return t("{time} ngày {day}", { time: foodTime(at), day: ddmm(localDate(at)) });
};

/** A line to copy: the words, and a button that copies them (or selects them where it cannot). */
function CopyLine({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="px-4 py-3">
      <p className="t-foot text-text-2">{label}</p>
      <div className="mt-1 flex items-center gap-3">
        <code className="min-w-0 flex-1 select-all break-all font-mono t-sub">{value}</code>
        <button
          type="button"
          className="press-dim min-h-11 shrink-0 px-1 text-ink"
          onClick={() => {
            // Inside the tap, as browsers ask; where it is refused the text stays selectable.
            navigator.clipboard?.writeText(value).then(
              () => setCopied(true),
              () => {},
            );
          }}
        >
          {copied ? t("Đã chép") : t("Sao chép")}
        </button>
      </div>
    </div>
  );
}

export function HealthLink() {
  const queryClient = useQueryClient();
  const { data, isError } = useQuery({ ...ingestTokenQueryOptions, refetchInterval: 15_000 });
  // The code itself, only in this page's memory and only until it is left.
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = data?.token ?? null;
  const url = `${window.location.origin}/api/ingest/health`;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(failureText(err, t("Chưa làm được. Thử lại khi có mạng.")));
    } finally {
      setBusy(false);
    }
  }
  const make = () =>
    run(async () => {
      const made = await postJson<State & { secret: string }>("/api/ingest/token", {});
      setSecret(made.secret);
      queryClient.setQueryData(KEY, { token: made.token });
    });
  const cut = () =>
    run(async () => {
      queryClient.setQueryData(KEY, await api<State>("/api/ingest/token", { method: "DELETE" }));
      setSecret(null);
    });

  return (
    <TabPage title={t(HEALTH_LINK_TITLE)} back>
      <p className="mb-4 px-[calc(var(--margin)+16px)] t-sub text-text-2">
        {t(
          "Một phím tắt trên iPhone gửi số bước từ app Sức khoẻ sang Forge mỗi ngày, bạn không phải gõ.",
        )}
      </p>
      {isError && !data ? (
        <p className="px-[calc(var(--margin)+16px)] t-body">{t("Cần mạng để xem phần này.")}</p>
      ) : data ? (
        <>
          <Section id="ma-ket-noi-title" title={t("Mã kết nối")} list>
            {token && (
              <p role="status" className="mb-2 px-[calc(var(--margin)+16px)] t-body">
                {token.lastUsedAt
                  ? t("Đã nhận số lần cuối lúc {when}.", { when: when(token.lastUsedAt) })
                  : t("Đã có mã từ {when}, chưa nhận số nào.", { when: when(token.createdAt) })}
              </p>
            )}
            {secret && (
              <div className="rows mb-3">
                <div>
                  <CopyLine label={t("Địa chỉ (URL)")} value={url} />
                </div>
                <div>
                  <CopyLine label={t("Giá trị của Authorization")} value={`Bearer ${secret}`} />
                </div>
              </div>
            )}
            {secret && (
              <p className="mb-3 px-[calc(var(--margin)+16px)] t-foot text-text-2">
                {t(
                  "Mã chỉ hiện lần này, hãy dán vào phím tắt ngay. Ai có mã này ghi được số bước, giấc ngủ và cân nặng vào tài khoản của bạn, nhưng không đọc được gì.",
                )}
              </p>
            )}
            <ActionRow disabled={busy} onClick={() => void make()}>
              {token ? t("Tạo mã mới (mã cũ hết dùng được)") : t("Tạo mã kết nối")}
            </ActionRow>
            {token && (
              <div className="rows mt-3">
                <div>
                  <button
                    type="button"
                    className="row min-h-11 text-destructive disabled:text-text-3"
                    disabled={busy}
                    onClick={() => void cut()}
                  >
                    {t("Ngắt kết nối")}
                  </button>
                </div>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="mt-2 px-[calc(var(--margin)+16px)] t-foot text-destructive"
              >
                {error}
              </p>
            )}
          </Section>
          <Section id="cach-lam-title" title={t("Cách làm phím tắt")}>
            <TextRows lines={STEPS} numbered />
            {!secret && (
              <div className="rows mt-3">
                <div>
                  <CopyLine label={t("Địa chỉ (URL)")} value={url} />
                </div>
              </div>
            )}
          </Section>
        </>
      ) : (
        <p role="status" className="px-[calc(var(--margin)+16px)] t-body">
          {t("Đang tải…")}
        </p>
      )}
    </TabPage>
  );
}
