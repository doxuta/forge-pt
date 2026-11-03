import type { Context } from "hono";
import { z } from "zod";

// Per-parse error map: schema-level messages still win, everything else reads in Vietnamese.
const vi = z.locales.vi().localeError;

export type BodyResult<T> = { ok: true; data: T } | { ok: false; response: Response };

/**
 * Reads a JSON body: 400 `invalid_body` when it is not JSON, 422 `invalid` (first zod message)
 * when it does not match `schema`. Callers return `response` as is.
 */
export async function readBody<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<BodyResult<z.infer<T>>> {
  // Wrapped so a literal `null` body is not mistaken for broken JSON.
  const raw = await c.req.json().then(
    (value: unknown) => ({ value }),
    () => null,
  );
  if (!raw) return { ok: false, response: c.json({ error: "invalid_body" }, 400) };
  const parsed = schema.safeParse(raw.value, { error: vi });
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ";
    return { ok: false, response: c.json({ error: "invalid", message }, 422) };
  }
  return { ok: true, data: parsed.data };
}
