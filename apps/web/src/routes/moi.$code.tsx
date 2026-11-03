import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button, List, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { DumbbellIcon } from "../components/icons.tsx";
import { FieldRow } from "../components/ui.tsx";
import { ApiError, api } from "../lib/api.ts";
import { registerWithPasskey } from "../lib/auth.ts";
import { t } from "../lib/i18n.ts";

type InviteStatus = "valid" | "used" | "expired" | "missing";

// A Vietnamese key, put through t() where it is shown.
const INVALID = "Lời mời không hợp lệ hoặc đã hết hạn.";

export const Route = createFileRoute("/moi/$code")({
  loader: ({ params }) =>
    api<{ status: InviteStatus }>(`/api/invites/${encodeURIComponent(params.code)}`),
  component: Invite,
});

function Invite() {
  const { code } = Route.useParams();
  const { status } = Route.useLoaderData();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(status === "valid" ? null : INVALID);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await registerWithPasskey(code, displayName.trim());
      await navigate({ to: "/" });
    } catch (err) {
      // 404/409/410: the invite went missing, was used, or expired since the page loaded.
      const gone = err instanceof ApiError && [404, 409, 410].includes(err.status);
      setError(gone ? INVALID : "Chưa tạo được passkey. Thử lại nhé.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <main className="flex min-h-full flex-col px-[var(--margin)] pt-[calc(env(safe-area-inset-top)+12vh)]">
        <div className="flex flex-col items-center text-center">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-[18px] bg-tint text-white"
          >
            <DumbbellIcon className="size-9" />
          </span>
          <h1 className="mt-6 t-title1">{t("Bạn được mời dùng Forge")}</h1>
          {status === "valid" && (
            <p className="mt-2 t-body text-text-2">{t("Đặt tên cho tài khoản rồi tạo passkey.")}</p>
          )}
        </div>
        {status === "valid" && (
          <form id="invite-form" className="mt-8 -mx-[var(--margin)]" onSubmit={onSubmit}>
            <List strong inset>
              <FieldRow
                id="display-name"
                label={t("Tên hiển thị")}
                type="text"
                placeholder={t("Tài")}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                maxLength={60}
              />
            </List>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-4 text-center text-ink">
            {t(error)}
          </p>
        )}
        {status === "valid" && (
          <div className="mt-auto pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button
              rounded
              large
              type="submit"
              form="invite-form"
              disabled={busy || !displayName.trim()}
            >
              {t("Tạo passkey và bắt đầu")}
            </Button>
          </div>
        )}
      </main>
    </Page>
  );
}
