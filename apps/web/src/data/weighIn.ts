import { localDate, type SyncOp } from "@forge/engine";
import { type QueryClient, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { currentDb, type UserDb } from "./db.ts";
import { enqueue, onRefused, onSent } from "./outbox.ts";

// A weigh-in saves through POST /api/weigh-ins, which answers with the far-off question. Only when
// the server cannot be reached does it go through the outbox (weighin.log), as meals and sets do:
// kept on this phone, sent once, and judged by the server exactly as the online save. What the
// screen shows meanwhile is read from the outbox (waiting) and the dead letter table (refused).

type WeighInOp = Extract<SyncOp, { op: "weighin.log" }>;
/** A weigh-in that is on this phone only: the Vietnam day it was typed on, and the weight. */
export type LocalWeighIn = { day: string; kg: number };

const isWeighIn = (op: SyncOp): op is WeighInOp => op.op === "weighin.log";
const dayOf = (op: WeighInOp) => localDate(new Date(op.at));
const local = (op: WeighInOp): LocalWeighIn => ({ day: dayOf(op), kg: op.kg });

/** The newest weigh-in still waiting for the server, and the newest one it refused. */
export const localWeighInsQueryOptions = queryOptions({
  queryKey: ["weigh-ins", "local"],
  queryFn: async (): Promise<{ waiting: LocalWeighIn | null; refused: LocalWeighIn | null }> => {
    const db = currentDb();
    const newest = (rows: { op: SyncOp }[]) => {
      const op = rows
        .map((row) => row.op)
        .filter(isWeighIn)
        .at(-1);
      return op ? local(op) : null;
    };
    return {
      waiting: newest(await db.outbox.toArray()),
      refused: newest(await db.deadLetter.toArray()),
    };
  },
  // As the food lists: the default pauses while the browser reports offline, when this matters most.
  networkMode: "always",
  retry: false,
});

const reread = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: localWeighInsQueryOptions.queryKey });

/**
 * Takes the weigh-ins of `day` still waiting here out of the outbox, but for `keep`: a newer
 * number for that day is saved or queued, and one day holds one weigh-in. (The server also drops
 * an older queued one, should a flush have sent it already.)
 */
async function dropWaiting(db: UserDb, day: string, keep?: string): Promise<void> {
  const rows = await db.outbox
    .filter((row) => isWeighIn(row.op) && dayOf(row.op) === day && row.op.id !== keep)
    .toArray();
  await db.outbox.bulkDelete(rows.map((row) => row.seq));
}

/** After an online save of `day`'s weight: what was waiting for that day is behind it. */
export async function supersedeWaiting(queryClient: QueryClient, day: string): Promise<void> {
  await dropWaiting(currentDb(), day);
  await reread(queryClient);
}

/** Keeps a weigh-in typed just now on this phone, to send when the server can be reached. */
export async function queueWeighIn(queryClient: QueryClient, kg: number): Promise<void> {
  const at = new Date();
  const id = crypto.randomUUID();
  // One transaction: the day's older waiting number goes only as this one comes in.
  await enqueue({ op: "weighin.log", id, kg, at: at.toISOString() }, (db) =>
    dropWaiting(db, localDate(at), id),
  );
  await reread(queryClient);
}

/** Drops the weigh-ins the server refused, once the owner has read that they were not saved. */
export async function dropRefused(queryClient: QueryClient): Promise<void> {
  const db = currentDb();
  const rows = await db.deadLetter.filter((row) => isWeighIn(row.op)).toArray();
  await db.deadLetter.bulkDelete(rows.map((row) => row.seq));
  await reread(queryClient);
}

/**
 * The weigh-ins on this phone only, for the weight tile: read again when the server takes one or
 * refuses one. Taken, the targets are fetched first, so the tile goes from "waiting" straight to
 * the server's answer (counted, or set aside for a yes) with no old number in between.
 */
export function useLocalWeighIns() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const stopSent = onSent((ops) => {
      if (!ops.some(isWeighIn)) return;
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
      void queryClient.invalidateQueries({ queryKey: ["analysis"] });
      void queryClient.refetchQueries({ queryKey: ["targets"] }).then(() => reread(queryClient));
    });
    const stopRefused = onRefused((ops) => {
      if (ops.some(isWeighIn)) void reread(queryClient);
    });
    return () => {
      stopSent();
      stopRefused();
    };
  }, [queryClient]);
  return useQuery(localWeighInsQueryOptions).data ?? { waiting: null, refused: null };
}
