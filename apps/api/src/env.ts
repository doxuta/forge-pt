import { z } from "zod";
import type { AiRoute } from "./ai/gateway.ts";

const ROUTE_OVERRIDES: Record<AiRoute, string> = {
  food_text: "AI_MODEL_FOOD_TEXT",
  food_photo: "AI_MODEL_FOOD_PHOTO",
  food_label: "AI_MODEL_FOOD_LABEL",
  weekly_note: "AI_MODEL_WEEKLY_NOTE",
  explain: "AI_MODEL_EXPLAIN",
  assistant: "AI_MODEL_ASSISTANT",
  inbody: "AI_MODEL_INBODY",
};

const optional = z.string().min(1).optional();

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1),
    ORIGIN: z.url(),
    RP_ID: z.string().min(1),
    RP_NAME: z.string().min(1).default("Forge"),
    SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
    AI_BASE_URL: z
      .url()
      .default("http://127.0.0.1:20128/v1")
      .transform((url) => url.replace(/\/+$/, "")),
    AI_API_KEY: optional,
    AI_MODEL_DEFAULT: z.string().min(1),
    AI_MODEL_FOOD_TEXT: optional,
    AI_MODEL_FOOD_PHOTO: optional,
    AI_MODEL_FOOD_LABEL: optional,
    AI_MODEL_WEEKLY_NOTE: optional,
    AI_MODEL_EXPLAIN: optional,
    AI_MODEL_ASSISTANT: optional,
    AI_MODEL_INBODY: optional,
    WEB_DIST: optional,
    // Web Push. Both or neither: without them push is off.
    VAPID_PUBLIC_KEY: optional,
    VAPID_PRIVATE_KEY: optional,
  })
  // The CSRF guard and WebAuthn compare ORIGIN to the browser's Origin header byte for byte.
  .refine((e) => URL.canParse(e.ORIGIN) && new URL(e.ORIGIN).origin === e.ORIGIN, {
    path: ["ORIGIN"],
    message: "ORIGIN chỉ gồm scheme://host[:port], không có dấu / cuối hay đường dẫn",
  })
  .refine((e) => URL.canParse(e.ORIGIN) && new URL(e.ORIGIN).hostname === e.RP_ID, {
    path: ["RP_ID"],
    message: "RP_ID phải trùng tên miền của ORIGIN",
  })
  .refine((e) => !e.VAPID_PUBLIC_KEY === !e.VAPID_PRIVATE_KEY, {
    path: ["VAPID_PUBLIC_KEY"],
    message: "VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY phải đi cùng nhau",
  })
  // Raw base64url of a P-256 point (65 bytes) and scalar (32 bytes), as generate-vapid-keys prints.
  .refine((e) => !e.VAPID_PUBLIC_KEY || /^[A-Za-z0-9_-]{87}$/.test(e.VAPID_PUBLIC_KEY), {
    path: ["VAPID_PUBLIC_KEY"],
    message: "Khóa VAPID sai định dạng (chạy lại npx web-push generate-vapid-keys)",
  })
  .refine((e) => !e.VAPID_PRIVATE_KEY || /^[A-Za-z0-9_-]{43}$/.test(e.VAPID_PRIVATE_KEY), {
    path: ["VAPID_PRIVATE_KEY"],
    message: "Khóa VAPID sai định dạng (chạy lại npx web-push generate-vapid-keys)",
  })
  // ORIGIN is the VAPID subject, and Apple rejects a localhost one.
  .refine(
    (e) =>
      !(e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY) ||
      (URL.canParse(e.ORIGIN) && new URL(e.ORIGIN).protocol === "https:"),
    { path: ["ORIGIN"], message: "Thông báo đẩy cần ORIGIN https" },
  );

export type Env = {
  NODE_ENV: "development" | "production" | "test";
  PORT: number;
  DATABASE_URL: string;
  ORIGIN: string;
  RP_ID: string;
  RP_NAME: string;
  SESSION_TTL_DAYS: number;
  AI_BASE_URL: string;
  AI_API_KEY?: string;
  AI_MODELS: Record<AiRoute, string>;
  WEB_DIST?: string;
  VAPID?: { publicKey: string; privateKey: string };
};

export function parseEnv(raw: Record<string, string | undefined>): Env {
  // An empty value (`AI_API_KEY=` in a dotenv file) means "unset".
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ""));
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`);
    throw new Error(`Biến môi trường không hợp lệ:\n${lines.join("\n")}`);
  }
  const e = parsed.data;
  const models = Object.fromEntries(
    Object.entries(ROUTE_OVERRIDES).map(([route, key]) => [
      route,
      e[key as keyof typeof e] ?? e.AI_MODEL_DEFAULT,
    ]),
  ) as Record<AiRoute, string>;
  return {
    NODE_ENV: e.NODE_ENV,
    PORT: e.PORT,
    DATABASE_URL: e.DATABASE_URL,
    ORIGIN: e.ORIGIN,
    RP_ID: e.RP_ID,
    RP_NAME: e.RP_NAME,
    SESSION_TTL_DAYS: e.SESSION_TTL_DAYS,
    AI_BASE_URL: e.AI_BASE_URL,
    AI_API_KEY: e.AI_API_KEY,
    AI_MODELS: models,
    WEB_DIST: e.WEB_DIST,
    VAPID:
      e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY
        ? { publicKey: e.VAPID_PUBLIC_KEY, privateKey: e.VAPID_PRIVATE_KEY }
        : undefined,
  };
}
