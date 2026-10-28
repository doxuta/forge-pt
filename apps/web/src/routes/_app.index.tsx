import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Block, Button, Navbar, Page } from "konsta/react";
import { useState } from "react";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { SportLogSheet } from "../components/SportLogSheet.tsx";
import { StreakCard } from "../components/StreakCard.tsx";
import { TargetCard } from "../components/TargetCard.tsx";
import { logout } from "../lib/auth.ts";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [sportOpen, setSportOpen] = useState(false);

  async function onLogout() {
    setBusy(true);
    await logout();
    queryClient.clear();
    await navigate({ to: "/dang-nhap" });
  }

  return (
    <Page>
      <Navbar title={<h1>Hôm nay</h1>} />
      <StreakCard />
      <IfThenCard />
      <NextSessionCard />
      <TargetCard />
      <Block>
        <Button large outline className="mb-4" onClick={() => setSportOpen(true)}>
          Ghi buổi thể thao
        </Button>
        <Link to="/tuan-nay" className="mb-4 block min-h-11 py-2 text-center text-accent underline">
          Kế hoạch tuần
        </Link>
        <Link to="/tien-do" className="mb-4 block min-h-11 py-2 text-center text-accent underline">
          Tiến độ
        </Link>
        <Link to="/cai-dat" className="mb-4 block min-h-11 py-2 text-center text-accent underline">
          Cài đặt
        </Link>
        <Link
          to="/thu-nghiem"
          className="mb-4 block min-h-11 py-2 text-center text-accent underline"
        >
          Thử đồng hồ nghỉ
        </Link>
        <Button large outline onClick={onLogout} disabled={busy}>
          Đăng xuất
        </Button>
      </Block>
      {sportOpen && <SportLogSheet onClose={() => setSportOpen(false)} />}
    </Page>
  );
}
