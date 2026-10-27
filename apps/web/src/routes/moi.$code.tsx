import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Block, Button, List, ListInput, Navbar, Page } from "konsta/react";
import { type FormEvent, useState } from "react";
import { ApiError, api } from "../lib/api.ts";
import { registerWithPasskey } from "../lib/auth.ts";

type InviteStatus = "valid" | "used" | "expired" | "missing";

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
      setError(gone ? INVALID : "Không tạo được passkey. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <Navbar title={<h1>Bạn được mời dùng Forge</h1>} />
      {status === "valid" && (
        <form onSubmit={onSubmit}>
          <List strong inset>
            {/* Konsta renders `label` as a div; a real <label> gives the input its name. */}
            <ListInput
              inputId="display-name"
              label={<label htmlFor="display-name">Tên hiển thị</label>}
              type="text"
              value={displayName}
              onChange={(e: { target: HTMLInputElement }) => setDisplayName(e.target.value)}
              required
              maxLength={60}
            />
          </List>
          <Block>
            <Button large type="submit" disabled={busy || !displayName.trim()}>
              Tạo passkey và bắt đầu
            </Button>
          </Block>
        </form>
      )}
      {error && (
        <Block>
          <p role="alert" className="text-brand-primary">
            {error}
          </p>
        </Block>
      )}
    </Page>
  );
}
