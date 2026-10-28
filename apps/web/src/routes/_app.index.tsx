import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useState } from "react";
import { logout } from "../lib/auth.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    setBusy(true);
    await logout();
    queryClient.clear();
    await navigate({ to: "/dang-nhap" });
  }

  return (
    <Page>
      <Navbar title={<h1>Hôm nay</h1>} />
      <Block>Chưa có buổi tập. Phần 1 sẽ thêm giáo án.</Block>
      <Block>
        <Link to="/cai-dat" className="mb-4 block py-2 text-center text-accent underline">
          Cài đặt
        </Link>
        <Link to="/thu-nghiem" className="mb-4 block py-2 text-center text-accent underline">
          Thử đồng hồ nghỉ
        </Link>
        <Button large outline onClick={onLogout} disabled={busy}>
          Đăng xuất
        </Button>
      </Block>
    </Page>
  );
}
