import { foodById, foods, guessFoods } from "@forge/content/foods";
import { users } from "@forge/db";
import {
  CUSTOM_MAX,
  FOOD_SIZES,
  type FoodEstimate,
  type FoodParse,
  type FoodPick,
  type FoodSize,
  mergePicks,
  normalizeVi,
  overCap,
  toQuantity,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { AiUnavailableError, type ChatMessage } from "./gateway.ts";

// The AI picks dish ids and portions from a closed list; the engine does the numbers and the user
// confirms (spec §9). Only for a dish the store lacks does the AI give numbers itself, checked here
// and shown as an estimate the user can change. Whatever happens, the answer falls back to the
// on-device search.
export const FOOD_PARSE = {
  /** The whole turn, repairs included: someone is waiting on the sheet. */
  budgetMs: 12_000,
  maxRepairs: 2,
  maxItems: 8,
  maxTokens: 1536,
  /** Estimates of dishes the store lacks, on top of the picks. */
  maxEstimates: 4,
  /** 4 kcal per g of protein and carb, 9 per g of fat must come within this share of kcal. */
  energySlack: 0.25,
} as const;

const SYSTEM = [
  "Bạn giúp ghi món ăn cho app Forge. Người dùng gõ một câu về những gì họ vừa ăn hoặc uống. Hãy chọn các món khớp trong danh sách bên dưới.",
  "- Chỉ dùng id có trong danh sách. Không thêm món người dùng không nhắc tới.",
  "- size: S khi phần nhỏ, L khi phần lớn hoặc đặc biệt, còn lại M.",
  "- quantity: số phần, tính theo khẩu phần ghi trong danh sách, bước 0.5 (nửa tô là 0.5). Không nói số lượng thì 1.",
  "- Người dùng nói số gam hoặc ml thì quantity là số đó chia cho số gam (ml) của khẩu phần, làm tròn bước 0.5: 200 g ức gà luộc (khẩu phần ~150 g) là 1.5. Đã nói số lượng thì quantity là số lượng đó: 2 lon bia 330ml là 2.",
  "- Món ăn kèm như trứng, quẩy, chả, thêm thịt là một món riêng.",
  `- Tối đa ${FOOD_PARSE.maxItems} món. Không có món nào khớp thì trả items rỗng.`,
  "- Món người dùng nhắc tới mà danh sách không có: đưa vào unknown, không đưa vào items. Món có trong danh sách luôn ở items.",
  '- Mỗi món trong unknown: name là tên món như người dùng gõ; portion là phần bạn giả định, ví dụ "1 đĩa ~350 g"; kcal, proteinG, fatG, carbG là ước tính của cả phần đó (kcal là số nguyên, gam lấy 1 chữ số thập phân). Đạm × 4 + tinh bột × 4 + béo × 9 phải gần bằng kcal.',
  `- Tối đa ${FOOD_PARSE.maxEstimates} món trong unknown. Không có món lạ thì trả unknown rỗng.`,
  "",
  "Danh sách món (id | tên | khẩu phần ~ số gam, đồ uống ~ số ml):",
  ...foods.map(
    (f) =>
      `${f.id} | ${f.nameVi} | ${f.serving} ~${f.grams} ${f.category === "do-uong" ? "ml" : "g"}`,
  ),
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
    unknown: {
      type: "array",
      maxItems: FOOD_PARSE.maxEstimates,
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          portion: { type: "string" },
          kcal: { type: "number" },
          proteinG: { type: "number" },
          fatG: { type: "number" },
          carbG: { type: "number" },
        },
        required: ["name", "portion", "kcal", "proteinG", "fatG", "carbG"],
        additionalProperties: false,
      },
    },
  },
  // Strict mode: every property listed.
  required: ["items", "unknown"],
  additionalProperties: false,
};

// Loose on purpose: ids, sizes, amounts and estimates are checked one by one below.
const replyShape = z.object({
  items: z.array(z.object({ foodId: z.string(), size: z.string(), quantity: z.number() })),
  unknown: z.array(z.unknown()).default([]),
});

// The model can be wrong: an estimate must fit a custom line and add up, or it is dropped.
const text60 = z.string().normalize("NFC").trim().min(1).max(60);
const gram = z.number().min(0).max(CUSTOM_MAX.grams);
const estimateShape = z.object({
  name: text60,
  portion: text60,
  kcal: z.number().min(1).max(CUSTOM_MAX.kcal),
  proteinG: gram,
  fatG: gram,
  carbG: gram,
});

// Every label the store answers to: an "unknown" dish named like one is not unknown.
const STORE_NAMES = new Set(foods.flatMap((f) => [f.nameVi, ...f.aliases].map(normalizeVi)));

const round1 = (x: number) => Math.round(x * 10) / 10;

/** The usable estimates, rounded, one per name, at most FOOD_PARSE.maxEstimates. */
function estimatesOf(unknown: unknown[]): FoodEstimate[] {
  const out = new Map<string, FoodEstimate>();
  for (const raw of unknown) {
    const parsed = estimateShape.safeParse(raw);
    if (!parsed.success) continue;
    const { name, portion, ...n } = parsed.data;
    const e: FoodEstimate = {
      name,
      portion,
      kcal: Math.round(n.kcal),
      proteinG: round1(n.proteinG),
      fatG: round1(n.fatG),
      carbG: round1(n.carbG),
    };
    const energy = 4 * e.proteinG + 4 * e.carbG + 9 * e.fatG;
    if (Math.abs(energy - e.kcal) > FOOD_PARSE.energySlack * e.kcal) continue;
    const key = normalizeVi(name);
    if (STORE_NAMES.has(key) || out.has(key)) continue;
    out.set(key, e);
  }
  return [...out.values()].slice(0, FOOD_PARSE.maxEstimates);
}

type Checked =
  | { kind: "ok"; picks: FoodPick[]; estimates: FoodEstimate[] }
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
  if (!parsed.success) {
    return { kind: "wrong", why: 'JSON không có dạng {"items": [...], "unknown": [...]}' };
  }
  // A bad estimate is dropped, never repaired: it must not cost the picks time.
  const estimates = estimatesOf(parsed.data.unknown);
  if (parsed.data.items.length === 0) {
    return estimates.length > 0 ? { kind: "ok", picks: [], estimates } : { kind: "empty" };
  }
  const picks: FoodPick[] = [];
  for (const { foodId, size, quantity } of parsed.data.items) {
    const q = toQuantity(quantity);
    if (foodById(foodId) && isSize(size) && q !== null)
      picks.push({ foodId, size, quantity: q, ...overCap(quantity) });
  }
  if (picks.length === 0) {
    return { kind: "wrong", why: "không món nào dùng được (id lạ, cỡ sai hoặc số lượng 0)" };
  }
  return { kind: "ok", picks: mergePicks(picks).slice(0, FOOD_PARSE.maxItems), estimates };
}

const repairMessage = (why: string): ChatMessage => ({
  role: "user",
  content: `Câu trả lời trên chưa dùng được: ${why}. Hãy trả lại đúng một object JSON {"items": [{"foodId", "size", "quantity"}], "unknown": [{"name", "portion", "kcal", "proteinG", "fatG", "carbG"}]}, items chỉ dùng id trong danh sách, size là S, M hoặc L, quantity từ 0.5 đến 10.`,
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
    if (checked.kind === "ok") {
      const { picks: items, estimates } = checked;
      return estimates.length > 0 ? { source: "ai", items, estimates } : { source: "ai", items };
    }
    if (checked.kind === "empty") break;
    messages = [...messages, { role: "assistant", content: reply }, repairMessage(checked.why)];
  }
  return search();
}
