import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, Button } from "konsta/react";
import { useState } from "react";
import { IfThenCard } from "../components/IfThenCard.tsx";
import { NextSessionCard } from "../components/NextSessionCard.tsx";
import { SportLogSheet } from "../components/SportLogSheet.tsx";
import { StreakCard } from "../components/StreakCard.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { TargetCard } from "../components/TargetCard.tsx";

// The `_app` layout guards this route (login, profile) and handles a background 401.
export const Route = createFileRoute("/_app/")({ component: Home });

function Home() {
  const [sportOpen, setSportOpen] = useState(false);

  return (
    <TabPage title="Hôm nay">
      <StreakCard />
      <IfThenCard />
      <NextSessionCard />
      <TargetCard />
      <Block>
        <Button large outline className="mb-4" onClick={() => setSportOpen(true)}>
          Ghi buổi thể thao
        </Button>
        <Link to="/thu-nghiem" className="block min-h-11 py-2 text-center text-accent underline">
          Thử đồng hồ nghỉ
        </Link>
      </Block>
      {sportOpen && <SportLogSheet onClose={() => setSportOpen(false)} />}
    </TabPage>
  );
}
