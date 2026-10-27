import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useState } from "react";
import { logout, meQueryOptions } from "../lib/auth.ts";

export const Route = createFileRoute("/")({
  // fetchMe only throws on a definite 401 or when offline with nothing cached.
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.fetchQuery(meQueryOptions);
    } catch {
      throw redirect({ to: "/dang-nhap" });
    }
  },
  component: Home,
});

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
