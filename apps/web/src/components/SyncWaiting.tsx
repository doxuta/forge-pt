import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { currentDb } from "../data/db.ts";
import { t } from "../lib/i18n.ts";

// With a connection an op leaves the outbox within a moment of being queued; one still there
// after this long is waiting for the server, and worth a line.
const SETTLE_MS = 2000;

/**
 * How many ops (of any kind) have waited in the outbox for over SETTLE_MS, live: Dexie reads the
 * table again whenever it changes. 0 as soon as it is empty.
 */
function useWaitingCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = liveQuery(async () => {
      const db = currentDb();
      const oldest = await db.outbox.orderBy("seq").first();
      return { n: await db.outbox.count(), since: oldest?.createdAt ?? 0 };
    }).subscribe({
      next: ({ n, since }) => {
        clearTimeout(timer);
        const wait = n === 0 ? 0 : since + SETTLE_MS - Date.now();
        if (wait <= 0) setCount(n);
        else timer = setTimeout(() => setCount(n), wait);
      },
      // No database open (signed out): nothing waits that this screen could show.
      error: () => {},
    });
    return () => {
      clearTimeout(timer);
      sub.unsubscribe();
    };
  }, []);
  return count;
}

/**
 * Hôm nay's one quiet line while sets, meals or a weigh-in logged on this phone still wait for the
 * server; nothing when the outbox is empty. Ops the server refused are not waiting: Cài đặt and
 * their own cards name those.
 */
export function SyncWaiting() {
  const n = useWaitingCount();
  if (n === 0) return null;
  return (
    <p role="status" className="px-[calc(var(--margin)+4px)] pt-2 t-foot text-text-2">
      {t("{n} lần ghi đang chờ kết nối để gửi.", { n })}
    </p>
  );
}
