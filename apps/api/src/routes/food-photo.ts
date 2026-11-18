import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { FOOD_PHOTO, readFoodPhoto } from "../ai/food-photo.ts";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";

export const FOOD_PHOTO_MESSAGES = {
  image: "Chọn ảnh bữa ăn dạng JPEG, PNG hoặc WebP",
  aiDown: "AI chưa xem được ảnh lúc này. Thử lại sau, hoặc gõ tên món.",
  aiOff: "AI đang tắt cho tài khoản này.",
} as const;

/** A photo as the client sends it: a downscaled JPEG (or PNG, WebP) data URL. */
const photoBody = z.object({
  image: z
    .string({ error: FOOD_PHOTO_MESSAGES.image })
    .max(FOOD_PHOTO.maxBodyBytes, FOOD_PHOTO_MESSAGES.image)
    .regex(
      /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/,
      FOOD_PHOTO_MESSAGES.image,
    ),
});

/**
 * "Chụp ảnh bữa ăn" (POST /api/food/photo): what the photo shows, as a typed meal for the sheet's
 * text field. Registered before app.ts's 64 KB cap, with its own.
 */
export function foodPhotoRoutes(deps: AppDeps) {
  return new Hono<AuthVars>().post(
    "/food/photo",
    requireUser(deps),
    requireNotBlocked(deps),
    bodyLimit({
      maxSize: FOOD_PHOTO.maxBodyBytes,
      onError: (c) => c.json({ error: "payload_too_large" }, 413),
    }),
    async (c) => {
      if (!c.var.user.aiEnabled)
        return c.json({ error: "ai_unavailable", message: FOOD_PHOTO_MESSAGES.aiOff }, 503);
      const body = await readBody(c, photoBody);
      if (!body.ok) return body.response;
      const read = await readFoodPhoto(deps, c.var.user.id, body.data.image);
      if (read.kind === "unavailable")
        return c.json({ error: "ai_unavailable", message: FOOD_PHOTO_MESSAGES.aiDown }, 503);
      return c.json({ text: read.text });
    },
  );
}
