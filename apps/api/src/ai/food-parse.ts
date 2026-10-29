import { foodById, foods, guessFoods } from "@forge/content/foods";
import { users } from "@forge/db";
import {
  FOOD_SIZES,
  type FoodParse,
  type FoodPick,
  type FoodSize,
  mergePicks,
  toQuantity,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { AiUnavailableError, type ChatMessage } from "./gateway.ts";

// The AI only picks dish ids and portions from a closed list; the engine does the numbers and the
// user confirms (spec §9). Whatever happens, the answer falls back to the on-device search.
export const FOOD_PARSE = {
  /** The whole turn, repairs included: someone is waiting on the sheet. */
  budgetMs: 12_000,
  maxRepairs: 2,
  maxItems: 8,
  maxTokens: 1024,
} as const;

const SYSTEM = [
  "Bạn giúp ghi món ăn cho app Forge. Người dùng gõ một câu về những gì họ vừa ăn hoặc uống. Hãy chọn các món khớp trong danh sách bên dưới.",
  "- Chỉ dùng id có trong danh sách. Không thêm món người dùng không nhắc tới.",
  "- size: S khi phần nhỏ, L khi phần lớn hoặc đặc biệt, còn lại M.",
  "- quantity: số phần, tính theo khẩu phần ghi trong danh sách, bước 0.5 (nửa tô là 0.5). Không nói số lượng thì 1.",
  "- Món ăn kèm như trứng, quẩy, chả, thêm thịt là một món riêng.",
  `- Tối đa ${FOOD_PARSE.maxItems} món. Không có món nào khớp thì trả items rỗng.`,
  "",
  "Danh sách món (id | tên | khẩu phần):",
  ...foods.map((f) => `${f.id} | ${f.nameVi} | ${f.serving}`),
].join("\n");

const JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      maxItems: FOOD_PARSE.maxItems,
      items: {
        type: "object",
        properties: {
          foodId: { type: "string", enum: foods.map((f) => f.id) },
          size: { type: "string", enum: [...FOOD_SIZES] },
          quantity: { type: "number" },
        },
        required: ["foodId", "size", "quantity"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

// Loose on purpose: ids, sizes and amounts are checked one by one below.
const replyShape = z.object({
  items: z.array(z.object({ foodId: z.string(), size: z.string(), quantity: z.number() })),
});

type Checked =
  | { kind: "ok"; picks: FoodPick[] }
  | { kind: "empty" }
  | { kind: "wrong"; why: string };

const isSize = (s: string): s is FoodSize => (FOOD_SIZES as readonly string[]).includes(s);

/** Checks a reply: bad JSON or shape is "wrong" (worth a fix), bad items are dropped. */
function check(reply: string): Checked {
  let json: unknown;
  try {
    // Gemini sometimes wraps the object in a code fence despite the instruction.
    json = JSON.parse(reply.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { kind: "wrong", why: "không đọc được JSON" };
  }
  const parsed = replyShape.safeParse(json);
  if (!parsed.success) return { kind: "wrong", why: 'JSON không có dạng {"items": [...]}' };
  if (parsed.data.items.length === 0) return { kind: "empty" };
  const picks: FoodPick[] = [];
  for (const { foodId, size, quantity } of parsed.data.items) {
    const q = toQuantity(quantity);
    if (foodById(foodId) && isSize(size) && q !== null) picks.push({ foodId, size, quantity: q });
  }
  if (picks.length === 0) {
    return { kind: "wrong", why: "không món nào dùng được (id lạ, cỡ sai hoặc số lượng 0)" };
  }
  return { kind: "ok", picks: mergePicks(picks).slice(0, FOOD_PARSE.maxItems) };
}

const repairMessage = (why: string): ChatMessage => ({
  role: "user",
  content: `Câu trả lời trên chưa dùng được: ${why}. Hãy trả lại đúng một object JSON {"items": [{"foodId", "size", "quantity"}]}, chỉ dùng id trong danh sách, size là S, M hoặc L, quantity từ 0.5 đến 10.`,
});

/** Rejects with AiUnavailableError after `ms`, even if the gateway ignores its own timeout. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiUnavailableError("food parse: out of time")), ms);
  });
  // race() attaches a handler to `p`, so its later rejection is never unhandled.
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/**
 * Reads a typed meal into dish picks. Sends the AI only the text as typed plus the store list;
 * repairs a broken reply at most FOOD_PARSE.maxRepairs times within one time budget. Falls back
 * to guessFoods when AI is off for the user, down, out of time, empty or still wrong.
 */
export async function parseFood(
  deps: Pick<AppDeps, "db" | "ai">,
  userId: string,
  text: string,
  opts: { budgetMs?: number } = {},
): Promise<FoodParse> {
  const search = (): FoodParse => ({
    source: "search",
    items: guessFoods(text).slice(0, FOOD_PARSE.maxItems),
  });
  const [user] = await deps.db
    .select({ aiEnabled: users.aiEnabled })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.aiEnabled) return search();

  const deadline = Date.now() + (opts.budgetMs ?? FOOD_PARSE.budgetMs);
  let messages: ChatMessage[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content: text },
  ];
  for (let round = 0; round <= FOOD_PARSE.maxRepairs; round++) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    let reply: string;
    try {
      reply = await withDeadline(
        deps.ai.chat("food_text", messages, {
          jsonSchema: JSON_SCHEMA,
          maxTokens: FOOD_PARSE.maxTokens,
          timeoutMs: left,
        }),
        left,
      );
    } catch (err) {
      // AI resting (Mac asleep, 9router down, out of time) is expected; anything else is a bug.
      if (!(err instanceof AiUnavailableError)) console.error("food parse failed", err);
      return search();
    }
    const checked = check(reply);
    if (checked.kind === "ok") return { source: "ai", items: checked.picks };
    if (checked.kind === "empty") break;
    messages = [...messages, { role: "assistant", content: reply }, repairMessage(checked.why)];
  }
  return search();
}
