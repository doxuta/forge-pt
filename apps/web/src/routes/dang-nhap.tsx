import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, BlockFooter, Button, Navbar, Page } from "konsta/react";
import { useState } from "react";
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
      <Navbar title={<h1>Đăng nhập Forge</h1>} />
      <Block>
        <Button large onClick={onLogin} disabled={busy}>
          Đăng nhập bằng passkey
        </Button>
        {error && (
          <p role="alert" className="mt-4 text-brand-primary">
            {error}
          </p>
        )}
        <Link to="/thu-nghiem" className="mt-4 block py-2 text-center text-accent underline">
          Thử đồng hồ nghỉ
        </Link>
      </Block>
      <BlockFooter>
        Forge hỗ trợ tập luyện &amp; dinh dưỡng, không thay thế tư vấn y tế.
      </BlockFooter>
    </Page>
  );
}
