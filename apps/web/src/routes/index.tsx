import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useEffect, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { cachedMe, logout, meQueryOptions, useMe } from "../lib/auth.ts";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    // A known user renders at once (the Mac may be asleep, the gym signal weak); Home
    // revalidates /api/me in the background.
    const cached = cachedMe();
    if (cached) {
      context.queryClient.setQueryData(meQueryOptions.queryKey, cached);
      return;
    }
    // fetchMe only throws on a definite 401 or when offline with nothing cached.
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
  const { error } = useMe();

  // The background revalidation found the session gone.
  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) void navigate({ to: "/dang-nhap" });
  }, [error, navigate]);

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
