import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button, Page } from "konsta/react";
import { useState } from "react";
import { DumbbellIcon } from "../components/icons.tsx";
import { loginWithPasskey } from "../lib/auth.ts";

export const Route = createFileRoute("/dang-nhap")({ component: Login });

function Login() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onLogin() {
    setBusy(true);
    setError(null);
    try {
      await loginWithPasskey();
      await navigate({ to: "/" });
    } catch {
      setError("Không đăng nhập được. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <main className="flex min-h-full flex-col px-[var(--margin)] pt-[calc(env(safe-area-inset-top)+20vh)]">
        <div className="flex flex-col items-center text-center">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-[18px] bg-tint text-white"
          >
            <DumbbellIcon className="size-9" />
          </span>
          <h1 className="mt-6 t-title1">Đăng nhập Forge</h1>
          <p className="mt-2 t-body text-text-2">
            Tập luyện và ăn uống theo kế hoạch của riêng bạn. Đăng nhập bằng passkey trên máy này.
          </p>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-center text-ink">
            {error}
          </p>
        )}
        <div className="mt-auto pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button rounded large onClick={onLogin} disabled={busy}>
            Đăng nhập bằng passkey
          </Button>
          <p className="mt-4 text-center t-foot text-text-2">
            Forge hỗ trợ tập luyện &amp; dinh dưỡng, không thay thế tư vấn y tế.
          </p>
        </div>
      </main>
    </Page>
  );
}
