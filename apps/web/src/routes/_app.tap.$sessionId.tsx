import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { useEffect, useState } from "react";
import { getActiveSession } from "../data/activeSession.ts";
import type { ActiveSession } from "../data/db.ts";

// Placeholder until Task 18's session player: shows which session was started.
export const Route = createFileRoute("/_app/tap/$sessionId")({ component: SessionPlaceholder });

function SessionPlaceholder() {
  const { sessionId } = Route.useParams();
  const [active, setActive] = useState<ActiveSession | null>();
  useEffect(() => {
    let live = true;
    getActiveSession().then(
      (s) => live && setActive(s ?? null),
      () => live && setActive(null),
    );
    return () => {
      live = false;
    };
  }, []);

  if (active === undefined) return null;
  const current = active?.sessionId === sessionId ? active : null;
  return (
    <Page>
      <Navbar title={<h1>{current ? current.plan.nameVi : "Không có buổi đang tập"}</h1>} />
      <Block>
        <Link to="/" className="block py-2 text-center text-accent underline">
          Về màn Hôm nay
        </Link>
      </Block>
    </Page>
  );
}
