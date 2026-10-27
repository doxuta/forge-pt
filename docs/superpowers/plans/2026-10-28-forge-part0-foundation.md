# Forge Phần 0 — Nền móng: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chủ dự án mở được `https://forge.tail165c5b.ts.net` trên iPhone, đăng nhập bằng passkey qua lời mời, cài Forge ra màn hình chính, phần khung chạy được offline. Server, database và 9router chạy trên Mac.

**Architecture:** pnpm monorepo. `packages/engine` (TS thuần, chưa có logic), `packages/db` (Drizzle + Postgres; PGlite khi test), `apps/api` (Hono trên Node 22, chạy thẳng file `.ts` nhờ type stripping), `apps/web` (Vite + React SPA PWA). API phục vụ luôn web, nên chỉ có một origin. Docker Compose chạy Postgres 18, API và một node Tailscale riêng tên `forge` có bật Funnel. API gọi 9router trên Mac qua `host.docker.internal:20128`.

**Tech Stack:** Node 22.23 (type stripping), pnpm 12, TypeScript strict, Biome, Vitest, Hono, Drizzle ORM + postgres-js + PGlite, zod, @simplewebauthn/server và @simplewebauthn/browser, Vite, React 19, TanStack Router, TanStack Query, Tailwind 4, Konsta UI, vite-plugin-pwa và @vite-pwa/assets-generator, Docker Compose, tailscale/tailscale, age (mã hóa backup).

**Spec:** `docs/superpowers/specs/2026-10-28-forge-design.md` (mục 5, 6, 11, 13, 14)

## Global Constraints

- Node ≥ 22.18. Máy đang có 22.23, không có corepack. pnpm cài bằng Homebrew, ghi cố định `"packageManager": "pnpm@12.15.0"`.
- Package nội bộ tên `@forge/<tên>`, export thẳng `./src/index.ts`, không có bước build. Import tương đối phải có đuôi `.ts`. `tsconfig` bật `erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`, `strict`, `verbatimModuleSyntax`.
- API chạy bằng `node apps/api/src/index.ts`. Nếu Node từ chối strip types (lỗi `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), đổi sang bundle bằng esbuild và ghi rõ lý do trong commit.
- Postgres 18 trong Docker, map ra `127.0.0.1:54329`. Cổng 5432 của máy đang thuộc Postgres 14 của Homebrew, không được đụng vào.
- Origin chạy thật: `https://forge.tail165c5b.ts.net`; `RP_ID` = `forge.tail165c5b.ts.net`. Lúc dev: web `http://localhost:5173` proxy `/api` sang `http://localhost:3000`, `RP_ID` = `localhost`.
- Mọi lời gọi AI đi từ server qua 9router (endpoint kiểu OpenAI). Model đọc từ env. Không gọi AI từ trình duyệt.
- Câu chữ giao diện bằng tiếng Việt. Chân trang đăng nhập có đúng câu: "Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế."
- Màu: nhấn `#E8590C`, nền `#FFFBF7`, chữ `#1F1B18`. Không dùng tím hay indigo. Font Be Vietnam Pro, tự host qua `@fontsource/be-vietnam-pro`.
- Không commit `.env` hay bất kỳ bí mật nào. Có `.env.example` với tên biến và giá trị giả.
- Commit message tiếng Anh theo dạng `type(scope): description`, cuối message có dòng `Co-Authored-By: Claude Sonnet <noreply@anthropic.com>`.

## Review Focus

1. **Hostname lệch:** `ORIGIN` và `RP_ID` không khớp thì passkey tạo ra sẽ không dùng lại được. Kỳ vọng: app từ chối khởi động với thông báo rõ ràng. Test nằm ở Task 4.
2. **Bấm lời mời hai lần, hoặc hai thiết bị dùng cùng lúc:** kỳ vọng chỉ một tài khoản được tạo. Test nằm ở Task 5.
3. **Mac ngủ hoặc 9router tắt:** kỳ vọng `/api/health` vẫn trả 200 với `ai: "down"` trong ≤ 3 giây, phần không dùng AI chạy bình thường. Test nằm ở Task 3 và Task 4.
4. **iPhone giữ service worker cũ sau khi deploy:** kỳ vọng hiện "Có bản mới" và cập nhật khi bấm, không bị kẹt bản cũ. Test nằm ở Task 8.
5. **Mac khởi động lại:** kỳ vọng Postgres, API, node `forge` và 9router tự chạy lại, dữ liệu còn nguyên. Kiểm tra nằm ở Task 13.

---

### Task 1: Môi trường và khung monorepo

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `tsconfig.json`, `biome.json`, `.editorconfig`, `.node-version`, `vitest.config.ts`
- Create: `packages/engine/package.json`, `packages/engine/tsconfig.json`, `packages/engine/src/index.ts`
- Test: `packages/engine/test/smoke.test.ts`

**Interfaces:**
- Produces: các lệnh gốc `pnpm test` (`vitest run`, gom tất cả project), `pnpm typecheck` (`tsc -b`), `pnpm check` (`biome check .`), `pnpm format` (`biome check --write .`). Mỗi package nội bộ có `"exports": { ".": "./src/index.ts" }`.

- [ ] **Step 1: Cài pnpm và bật Docker**
Run: `brew install pnpm && pnpm -v` → Expected: `12.x`.
Run: `open -a Docker`, rồi chạy lại `docker info --format '{{.ServerVersion}}'` cho tới khi nó in ra số phiên bản. Nhắc chủ dự án bật "Start Docker Desktop when you sign in". Docker đang chiếm khoảng 87 GB đĩa: **không prune** khi chủ dự án chưa đồng ý.

- [ ] **Step 2: Tạo các file gốc**
`package.json`: `"private": true`, `"type": "module"`, `"packageManager": "pnpm@12.15.0"`, `"engines": { "node": ">=22.18" }`, cùng các script ở phần Produces. `pnpm-workspace.yaml`: `packages: ["apps/*", "packages/*"]`. `.node-version`: `22`. `vitest.config.ts` dùng `test.projects: ["packages/*", "apps/*"]`.

- [ ] **Step 3: Viết test lỗi**
```ts
// packages/engine/test/smoke.test.ts
import { describe, expect, it } from "vitest";
import { ENGINE_VERSION } from "../src/index.ts";

describe("engine package", () => {
  it("exposes a version string", () => {
    expect(ENGINE_VERSION).toBe("0.1.0");
  });
});
```

- [ ] **Step 4: Chạy để thấy lỗi**
Run: `pnpm install && pnpm test` → Expected: FAIL, không tìm thấy `ENGINE_VERSION`.

- [ ] **Step 5: Thêm `export const ENGINE_VERSION = "0.1.0"` vào `packages/engine/src/index.ts`**

- [ ] **Step 6: Kiểm tra cả bộ**
Run: `pnpm test && pnpm typecheck && pnpm check` → Expected: tất cả PASS.

- [ ] **Step 7: Commit**
```bash
git add -A && git commit -m "chore: scaffold pnpm monorepo with engine package"
```

### Task 2: `packages/db`: schema đăng nhập, client, migration

**Files:**
- Create: `packages/db/package.json`, `packages/db/tsconfig.json`, `packages/db/drizzle.config.ts`, `packages/db/src/index.ts`, `packages/db/src/schema/auth.ts`, `packages/db/src/client.ts`, `packages/db/src/testing.ts`, `packages/db/migrations/` (sinh tự động)
- Test: `packages/db/test/auth-schema.test.ts`

**Interfaces:**
- Produces:
  - `createDb(url: string): Db`: dùng postgres-js.
  - `createTestDb(): Promise<Db>`: PGlite trong bộ nhớ, đã chạy migration.
  - `runMigrations(db: Db): Promise<void>`
  - `type Db`: kiểu database Drizzle dùng chung cho cả hai driver.
  - Các bảng (tên TS, tên SQL dạng snake_case): `users`, `invites`, `passkeys`, `sessions`, `webauthnChallenges`.
- Các cột:
  - `users`: `id uuid pk default gen_random_uuid()`, `displayName text not null`, `role text not null default 'member'` (check: `'owner' | 'member'`), `aiEnabled boolean not null default true`, `createdAt timestamptz default now()`.
  - `invites`: `id uuid pk`, `codeHash text unique not null`, `role text not null`, `note text`, `expiresAt timestamptz not null`, `usedAt timestamptz`, `usedBy uuid references users`, `createdAt`.
  - `passkeys`: `id text pk` (credential ID dạng base64url), `userId uuid not null references users on delete cascade`, `publicKey bytea not null`, `counter bigint not null default 0`, `transports text[]`, `createdAt`, `lastUsedAt`.
  - `sessions`: `id uuid pk`, `userId uuid not null references users on delete cascade`, `tokenHash text unique not null`, `expiresAt timestamptz not null`, `lastSeenAt timestamptz`, `createdAt`.
  - `webauthnChallenges`: `id uuid pk`, `challenge text not null`, `kind text not null` (check: `'register' | 'login'`), `inviteId uuid`, `expiresAt timestamptz not null`, `createdAt`.

- [ ] **Step 1: Viết test lỗi**
```ts
// packages/db/test/auth-schema.test.ts
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, invites, passkeys, sessions, users } from "../src/index.ts";

const exp = new Date("2026-11-04T00:00:00Z");

describe("auth schema", () => {
  it("rejects duplicate invite code hashes", async () => {
    const db = await createTestDb();
    await db.insert(invites).values({ codeHash: "h1", role: "owner", expiresAt: exp });
    await expect(db.insert(invites).values({ codeHash: "h1", role: "member", expiresAt: exp })).rejects.toThrow();
  });

  it("cascades passkeys and sessions when a user is deleted", async () => {
    const db = await createTestDb();
    const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
    await db.insert(passkeys).values({ id: "cred1", userId: u.id, publicKey: new Uint8Array([1]) });
    await db.insert(sessions).values({ userId: u.id, tokenHash: "t1", expiresAt: exp });
    await db.delete(users).where(eq(users.id, u.id));
    expect(await db.select().from(passkeys)).toHaveLength(0);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("defaults aiEnabled to true", async () => {
    const db = await createTestDb();
    const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
    expect(u.aiEnabled).toBe(true);
  });
});
```

- [ ] **Step 2: Chạy để thấy lỗi**
Run: `pnpm --filter @forge/db test` → Expected: FAIL, chưa có module.

- [ ] **Step 3: Viết schema và client, sinh migration**
Viết schema bằng `drizzle-orm/pg-core`. `createTestDb` đọc thư mục `packages/db/migrations` bằng `migrate` của `drizzle-orm/pglite/migrator`. Sinh migration bằng `pnpm --filter @forge/db exec drizzle-kit generate`, rồi commit file SQL sinh ra.

- [ ] **Step 4: Chạy để thấy test qua**
Run: `pnpm --filter @forge/db test` → Expected: PASS (3 test).

- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(db): add auth schema, migrations and PGlite test db"
```

### Task 3: Cổng AI tới 9router

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/ai/gateway.ts`
- Test: `apps/api/test/ai-gateway.test.ts`

**Interfaces:**
- Produces:
  - `type AiRoute = "food_text" | "food_photo" | "food_label" | "weekly_note" | "explain"`
  - `type ChatMessage = { role: "system" | "user" | "assistant"; content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> }`
  - `interface AiGateway { ping(): Promise<"up" | "down">; chat(route: AiRoute, messages: ChatMessage[], opts?: { jsonSchema?: Record<string, unknown>; maxTokens?: number }): Promise<string> }`
  - `createAiGateway(opts: { baseUrl: string; apiKey?: string; models: Record<AiRoute, string>; fetch?: typeof fetch; timeoutMs?: number }): AiGateway` (mặc định `timeoutMs` 3000 cho `ping`, 60000 cho `chat`)
  - `class AiUnavailableError extends Error`

- [ ] **Step 1: Viết test lỗi**
```ts
// apps/api/test/ai-gateway.test.ts
import { describe, expect, it, vi } from "vitest";
import { AiUnavailableError, createAiGateway } from "../src/ai/gateway.ts";

const models = { food_text: "m-text", food_photo: "m-photo", food_label: "m-label", weekly_note: "m-week", explain: "m-explain" };
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("ai gateway", () => {
  it("pings GET /models and reports up on 200", async () => {
    const fetch = vi.fn(async () => ok({ data: [] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    expect(await ai.ping()).toBe("up");
    expect(fetch).toHaveBeenCalledWith("http://r/v1/models", expect.anything());
  });

  it("reports down when the router does not answer in time", async () => {
    const fetch = vi.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("aborted")))));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch, timeoutMs: 50 });
    expect(await ai.ping()).toBe("down");
  });

  it("sends the model mapped from the route and the bearer key", async () => {
    const fetch = vi.fn(async () => ok({ choices: [{ message: { content: "xin chào" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", apiKey: "k", models, fetch });
    expect(await ai.chat("food_text", [{ role: "user", content: "1 tô phở" }])).toBe("xin chào");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("http://r/v1/chat/completions");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer k");
    expect(JSON.parse(init!.body as string).model).toBe("m-text");
  });

  it("requests strict json_schema output when a schema is given", async () => {
    const fetch = vi.fn(async () => ok({ choices: [{ message: { content: "{}" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    await ai.chat("food_text", [{ role: "user", content: "x" }], { jsonSchema: { type: "object" } });
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).response_format).toEqual({ type: "json_schema", json_schema: { name: "out", schema: { type: "object" }, strict: true } });
  });

  it("throws AiUnavailableError on a non-2xx answer", async () => {
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch: vi.fn(async () => new Response("x", { status: 502 })) });
    await expect(ai.chat("explain", [{ role: "user", content: "x" }])).rejects.toBeInstanceOf(AiUnavailableError);
  });
});
```

- [ ] **Step 2: Chạy để thấy lỗi**
Run: `pnpm --filter @forge/api test` → Expected: FAIL.

- [ ] **Step 3: Viết `createAiGateway` trong `apps/api/src/ai/gateway.ts`**
Dùng `fetch` thuần và `AbortSignal.timeout(timeoutMs)`, không thêm SDK nào. `ping` không bao giờ throw.

- [ ] **Step 4: Chạy để thấy test qua**
Run: `pnpm --filter @forge/api test` → Expected: PASS (5 test).

- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(api): add 9router AI gateway with ping and chat"
```

### Task 4: Khung API: env, app factory, `/api/health`

**Files:**
- Create: `apps/api/src/env.ts`, `apps/api/src/app.ts`, `apps/api/src/index.ts`, `apps/api/src/routes/health.ts`, `.env.example`
- Test: `apps/api/test/env.test.ts`, `apps/api/test/health.test.ts`

**Interfaces:**
- Consumes: `createTestDb`, `Db` (Task 2); `AiGateway`, `AiRoute` (Task 3).
- Produces:
  - `parseEnv(raw: Record<string, string | undefined>): Env`, với `Env = { NODE_ENV: "development" | "production" | "test"; PORT: number; DATABASE_URL: string; ORIGIN: string; RP_ID: string; RP_NAME: string; SESSION_TTL_DAYS: number; AI_BASE_URL: string; AI_API_KEY?: string; AI_MODELS: Record<AiRoute, string>; WEB_DIST?: string }`
  - `AI_MODELS` lấy từ `AI_MODEL_DEFAULT`; các biến tùy chọn `AI_MODEL_FOOD_TEXT`, `AI_MODEL_FOOD_PHOTO`, `AI_MODEL_FOOD_LABEL`, `AI_MODEL_WEEKLY_NOTE`, `AI_MODEL_EXPLAIN` ghi đè cho từng route.
  - `type AppDeps = { db: Db; env: Env; ai: AiGateway; now: () => Date }`; `createApp(deps: AppDeps): Hono`
  - `GET /api/health` → `{ ok: boolean; db: "up" | "down"; ai: "up" | "down"; version: string }`. `ok` = `db === "up"`. Luôn trả 200.
- Giá trị mặc định: `PORT` 3000, `RP_NAME` "Forge", `SESSION_TTL_DAYS` 30, `AI_BASE_URL` `http://127.0.0.1:20128/v1`.

- [ ] **Step 1: Viết test lỗi**
```ts
// apps/api/test/env.test.ts
import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/env.ts";

const base = { NODE_ENV: "test", DATABASE_URL: "postgres://x", ORIGIN: "http://localhost:5173", RP_ID: "localhost", AI_MODEL_DEFAULT: "gemini-default" };

describe("parseEnv", () => {
  it("rejects an RP_ID that differs from the ORIGIN host", () => {
    expect(() => parseEnv({ ...base, ORIGIN: "https://forge.tail165c5b.ts.net", RP_ID: "localhost" })).toThrow("RP_ID phải trùng tên miền của ORIGIN");
  });
  it("fills every AI route from AI_MODEL_DEFAULT and applies overrides", () => {
    const env = parseEnv({ ...base, AI_MODEL_FOOD_PHOTO: "gemini-vision" });
    expect(env.AI_MODELS.food_text).toBe("gemini-default");
    expect(env.AI_MODELS.food_photo).toBe("gemini-vision");
  });
  it("applies defaults", () => {
    const env = parseEnv(base);
    expect([env.PORT, env.SESSION_TTL_DAYS, env.AI_BASE_URL]).toEqual([3000, 30, "http://127.0.0.1:20128/v1"]);
  });
});
```
```ts
// apps/api/test/health.test.ts
import { describe, expect, it } from "vitest";
import { createTestDb } from "@forge/db";
import { createApp } from "../src/app.ts";
import { parseEnv } from "../src/env.ts";

const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://x", ORIGIN: "http://localhost:5173", RP_ID: "localhost", AI_MODEL_DEFAULT: "m" });
const fakeAi = (state: "up" | "down") => ({ ping: async () => state, chat: async () => "" });

describe("GET /api/health", () => {
  it("reports db up and ai down without failing", async () => {
    const app = createApp({ db: await createTestDb(), env, ai: fakeAi("down"), now: () => new Date("2026-10-28T00:00:00Z") });
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "up", ai: "down", version: expect.any(String) });
  });
});
```

- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/api test` → Expected: FAIL.

- [ ] **Step 3: Viết `parseEnv` (zod) và `createApp`**
`createApp` gắn route `health` và một error handler trả JSON `{ error, message }`. `src/index.ts` đọc `process.env`, tạo db, ai và app, rồi chạy `serve` của `@hono/node-server` trên `PORT`. Trong `.env.example`, ghi chú rằng Forge không dùng các model `cc/`.

- [ ] **Step 4: Chạy để thấy test qua và thử chạy thật**
Run: `pnpm --filter @forge/api test` → Expected: PASS.
Run: `docker run -d --name forge-pg-dev -e POSTGRES_PASSWORD=dev -e POSTGRES_USER=forge -e POSTGRES_DB=forge -p 127.0.0.1:54329:5432 postgres:18-alpine`, rồi `DATABASE_URL=postgres://forge:dev@127.0.0.1:54329/forge ORIGIN=http://localhost:5173 RP_ID=localhost AI_MODEL_DEFAULT=x node apps/api/src/index.ts`, rồi `curl -s localhost:3000/api/health` → Expected: `{"ok":true,"db":"up",...}`. Container dev này chỉ dùng cho tới Task 9.

- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(api): add env parsing, app factory and health endpoint"
```

### Task 5: Lời mời

**Files:**
- Create: `apps/api/src/auth/invites.ts`, `apps/api/src/routes/invites.ts`, `apps/api/scripts/create-invite.ts`
- Test: `apps/api/test/invites.test.ts`

**Interfaces:**
- Consumes: `Db`, `invites` (Task 2); `createApp` (Task 4).
- Produces:
  - `createInvite(db: Db, opts: { role: "owner" | "member"; note?: string; now: Date; ttlDays?: number }): Promise<{ code: string }>`: mã là 32 byte ngẫu nhiên mã hóa base64url; chỉ lưu sha256 hex; mặc định `ttlDays` = 7.
  - `checkInvite(db: Db, code: string, now: Date): Promise<"valid" | "used" | "expired" | "missing">`
  - `consumeInvite(db: Db, code: string, userId: string, now: Date): Promise<{ role: "owner" | "member" } | null>`: một câu `UPDATE … WHERE code_hash = $1 AND used_at IS NULL AND expires_at > $now RETURNING role`.
  - `GET /api/invites/:code` → `{ status }`.
  - Lệnh `pnpm --filter @forge/api invite:create -- --role owner --note "Chủ dự án"` in ra `${ORIGIN}/moi/${code}`.

- [ ] **Step 1: Viết test lỗi**
```ts
// apps/api/test/invites.test.ts
import { describe, expect, it } from "vitest";
import { createTestDb, users } from "@forge/db";
import { checkInvite, consumeInvite, createInvite } from "../src/auth/invites.ts";

const t0 = new Date("2026-10-28T00:00:00Z");
const days = (n: number) => new Date(t0.getTime() + n * 86_400_000);

describe("invites", () => {
  it("is valid until it expires after 7 days", async () => {
    const db = await createTestDb();
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    expect(await checkInvite(db, code, days(6))).toBe("valid");
    expect(await checkInvite(db, code, days(8))).toBe("expired");
    expect(await checkInvite(db, "nope", t0)).toBe("missing");
  });

  it("can be consumed exactly once even under concurrent use", async () => {
    const db = await createTestDb();
    const [a] = await db.insert(users).values({ displayName: "A", role: "member" }).returning();
    const [b] = await db.insert(users).values({ displayName: "B", role: "member" }).returning();
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    const results = await Promise.all([consumeInvite(db, code, a.id, t0), consumeInvite(db, code, b.id, t0)]);
    expect(results.filter(Boolean)).toEqual([{ role: "owner" }]);
    expect(await checkInvite(db, code, t0)).toBe("used");
  });
});
```

- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/api test -- invites` → Expected: FAIL.
- [ ] **Step 3: Viết các hàm, route và script CLI theo phần Interfaces.**
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/api test -- invites` → Expected: PASS.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(api): add single-use invites with CLI"
```

### Task 6: Passkey: đăng ký qua lời mời, đăng nhập, phiên, `/api/me`, đăng xuất

**Files:**
- Create: `apps/api/src/auth/webauthn.ts`, `apps/api/src/auth/sessions.ts`, `apps/api/src/auth/middleware.ts`, `apps/api/src/routes/auth.ts`
- Test: `apps/api/test/auth.test.ts`

**Interfaces:**
- Consumes: `consumeInvite`, `checkInvite` (Task 5); các bảng ở Task 2; `AppDeps` (Task 4).
- Produces:
  - `type WebAuthnVerifier = { verifyRegistration(args: { response: unknown; expectedChallenge: string; expectedOrigin: string; expectedRPID: string }): Promise<{ verified: boolean; credentialId: string; publicKey: Uint8Array; counter: number; transports?: string[] }>; verifyAuthentication(args: { response: unknown; expectedChallenge: string; expectedOrigin: string; expectedRPID: string; credential: { id: string; publicKey: Uint8Array; counter: number } }): Promise<{ verified: boolean; newCounter: number }> }`
  - Bản thật bọc `@simplewebauthn/server`. `AppDeps` có thêm `webauthn?: WebAuthnVerifier`, mặc định là bản thật.
  - `createSession(db, userId, now, ttlDays): Promise<{ token: string; expiresAt: Date }>`
  - `getSessionUser(db, token, now): Promise<User | null>`: gia hạn khi còn dưới 15 ngày.
  - Middleware `requireUser`: gắn `c.var.user`; không có phiên thì trả 401 `{ error: "unauthorized" }`.
  - Cookie `forge_session`: HttpOnly; Secure khi `ORIGIN` bắt đầu bằng `https://`; SameSite=Lax; Path=/; Max-Age = `SESSION_TTL_DAYS` × 86400.
  - Các route:
    - `POST /api/auth/register/options` `{ inviteCode, displayName }` → `{ challengeId, options }`
    - `POST /api/auth/register/verify` `{ challengeId, inviteCode, response }` → `{ user }`
    - `POST /api/auth/login/options` → `{ challengeId, options }`, dùng discoverable credential.
    - `POST /api/auth/login/verify` `{ challengeId, response }` → `{ user }`
    - `POST /api/auth/logout` → 204
    - `GET /api/me` → `{ user: { id, displayName, role, aiEnabled } }`
  - Challenge sống 5 phút. `userVerification: "required"`.
  - Lỗi trả về: lời mời đã dùng → 409 `{ error: "invite_used" }`; lời mời hết hạn → 410 `{ error: "invite_expired" }`; challenge hết hạn → 400 `{ error: "challenge_expired" }`; credential lạ → 401 `{ error: "unknown_credential" }`.

- [ ] **Step 1: Viết test lỗi (dùng verifier giả)**
```ts
// apps/api/test/auth.test.ts (excerpt: write all five)
it("registers with a valid invite, consumes it and opens a session", async () => {
  const { app, invite } = await setup(); // createTestDb + createInvite(role "owner") + fake verifier returning verified: true, credentialId "cred-1"
  const opt = await post(app, "/api/auth/register/options", { inviteCode: invite, displayName: "Tài" });
  const res = await post(app, "/api/auth/register/verify", { challengeId: opt.challengeId, inviteCode: invite, response: {} });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")!;
  expect(cookie).toContain("forge_session=");
  expect(cookie).toContain("HttpOnly");
  const me = await app.request("/api/me", { headers: { cookie: cookie.split(";")[0] } });
  expect((await me.json()).user).toMatchObject({ displayName: "Tài", role: "owner", aiEnabled: true });
});
it("refuses a second registration with the same invite (409 invite_used)", async () => { /* … */ });
it("refuses an expired challenge (400 challenge_expired)", async () => { /* now = issue time + 6 min */ });
it("rejects login with an unknown credential (401 unknown_credential)", async () => { /* … */ });
it("logs out: /api/me returns 401 afterwards", async () => { /* … */ });
```
Viết đủ cả 5 test. Mỗi test dựng `setup()` riêng và một `now` giả lập điều khiển được.

- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/api test -- auth` → Expected: FAIL.
- [ ] **Step 3: Viết các module và route theo phần Interfaces.** Việc tạo user, `consumeInvite`, lưu passkey và tạo phiên phải nằm trong một transaction. Nếu `consumeInvite` trả `null`, rollback và trả 409.
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/api test` → Expected: PASS.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(api): add passkey registration, login and sessions"
```

### Task 7: Khung web: router, giao diện, màn đăng nhập và lời mời

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/styles.css`, `apps/web/src/lib/api.ts`, `apps/web/src/lib/auth.ts`, `apps/web/src/routes/__root.tsx`, `apps/web/src/routes/index.tsx`, `apps/web/src/routes/dang-nhap.tsx`, `apps/web/src/routes/moi.$code.tsx`
- Test: `apps/web/test/auth-routes.test.tsx`

**Interfaces:**
- Consumes: các route ở Task 5 và Task 6.
- Produces:
  - `api<T>(path: string, init?: RequestInit): Promise<T>`: dùng `credentials: "include"`, throw `ApiError` (có `status`, `error`) khi không 2xx.
  - `useMe()` (TanStack Query, key `["me"]`).
  - `registerWithPasskey(inviteCode: string, displayName: string): Promise<void>`
  - `loginWithPasskey(): Promise<void>`
  - Route `/` có `beforeLoad` chuyển sang `/dang-nhap` nếu `/api/me` trả 401.
  - Dev proxy: `/api` → `http://localhost:3000`.
- Câu chữ chính xác:
  - `/dang-nhap`: tiêu đề "Đăng nhập Forge", nút "Đăng nhập bằng passkey", chân trang là câu bắt buộc ở Global Constraints.
  - `/moi/$code`: tiêu đề "Bạn được mời dùng Forge", ô "Tên hiển thị", nút "Tạo passkey và bắt đầu". Lời mời không hợp lệ: "Lời mời không hợp lệ hoặc đã hết hạn."
  - `/`: tiêu đề "Hôm nay", nội dung "Chưa có buổi tập. Phần 1 sẽ thêm giáo án."
- `index.html`: `lang="vi"`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<meta name="theme-color" content="#E8590C">`.

- [ ] **Step 1: Viết test lỗi**
```tsx
// apps/web/test/auth-routes.test.tsx
it("redirects / to /dang-nhap when /api/me answers 401", async () => {
  mockFetch({ "/api/me": [401, { error: "unauthorized" }] });
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
});
it("shows the invalid message for an expired invite", async () => {
  mockFetch({ "/api/invites/abc": [200, { status: "expired" }] });
  renderAt("/moi/abc");
  expect(await screen.findByText("Lời mời không hợp lệ hoặc đã hết hạn.")).toBeInTheDocument();
});
it("shows the medical disclaimer on the login screen", async () => {
  mockFetch({ "/api/me": [401, {}] });
  renderAt("/dang-nhap");
  expect(await screen.findByText("Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế.")).toBeInTheDocument();
});
```
Hai helper `mockFetch` và `renderAt` để trong `apps/web/test/utils.tsx`: dựng router với memory history, chạy trên môi trường `jsdom`.

- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/web test` → Expected: FAIL.
- [ ] **Step 3: Viết app.** Dùng component của Konsta UI (`App`, `Page`, `Navbar`, `Block`, `Button`, `List`, `ListInput`). Tailwind 4 qua `@tailwindcss/vite`. Khai báo token màu trong `styles.css`.
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/web test` → Expected: PASS. Run: `pnpm --filter @forge/web build` → Expected: build xong, không lỗi type.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(web): add app shell with passkey login and invite screens"
```

### Task 8: PWA: manifest, icon, service worker, gợi ý cài, nhắc cập nhật, trang offline

**Files:**
- Create: `apps/web/public/forge-icon.svg` (chép từ `docs/brand/forge-icon.svg`), `apps/web/pwa-assets.config.ts`, `apps/web/src/lib/pwa.ts`, `apps/web/src/components/InstallHint.tsx`, `apps/web/src/components/UpdatePrompt.tsx`, `apps/web/src/components/OfflineBadge.tsx`
- Modify: `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/routes/__root.tsx`
- Test: `apps/web/test/pwa.test.tsx`

**Interfaces:**
- Produces:
  - `isStandalone(w: Pick<Window, "matchMedia"> & { navigator: { standalone?: boolean } }): boolean`
  - `isIosSafari(ua: string): boolean`
  - Manifest: `name` "Forge", `short_name` "Forge", `description` "PT riêng của bạn", `lang` "vi", `start_url` "/", `display` "standalone", `background_color` "#FFFBF7", `theme_color` "#E8590C", icon lấy từ preset `minimal-2023` của assets-generator.
  - Plugin PWA: `registerType: "prompt"`. Workbox: `navigateFallback: "/index.html"`, `navigateFallbackDenylist: [/^\/api\//]`.
- Câu chữ:
  - InstallHint (chỉ hiện trên iOS Safari khi chưa ở chế độ standalone): "Cài Forge: bấm nút Chia sẻ rồi chọn “Thêm vào MH chính”."
  - UpdatePrompt: "Có bản mới" và nút "Cập nhật".
  - OfflineBadge: "Đang offline".

- [ ] **Step 1: Viết test lỗi**
```tsx
it("detects standalone mode from display-mode or navigator.standalone", () => {
  expect(isStandalone({ matchMedia: () => ({ matches: true }) as MediaQueryList, navigator: {} })).toBe(true);
  expect(isStandalone({ matchMedia: () => ({ matches: false }) as MediaQueryList, navigator: { standalone: true } })).toBe(true);
  expect(isStandalone({ matchMedia: () => ({ matches: false }) as MediaQueryList, navigator: {} })).toBe(false);
});
it("hides the install hint inside the installed app", () => { /* render InstallHint with standalone true → queryByText(...) is null */ });
it("calls updateServiceWorker(true) when the user taps Cập nhật", async () => { /* render UpdatePrompt with needRefresh true and a spy */ });
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/web test -- pwa` → Expected: FAIL.
- [ ] **Step 3: Viết code và cấu hình PWA. Sinh icon bằng `pnpm --filter @forge/web exec pwa-assets-generator`.** Trong `index.html` thêm `<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">`.
- [ ] **Step 4: Chạy để thấy test qua và kiểm tra bản build.**
Run: `pnpm --filter @forge/web test && pnpm --filter @forge/web build` → Expected: PASS. Trong `dist/manifest.webmanifest` có `"name":"Forge"`; trong `dist/` có `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(web): make Forge an installable PWA with update prompt"
```

### Task 9: API phục vụ web, Docker Compose, node Tailscale `forge` có Funnel

**Files:**
- Create: `apps/api/src/static.ts`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `deploy/tailscale/serve.json`, `docs/ops.md`
- Modify: `apps/api/src/app.ts` (gắn static khi có `WEB_DIST`), `.env.example`
- Test: `apps/api/test/static.test.ts`

**Interfaces:**
- Consumes: `createApp` (Task 4); bản build web (Task 7 và Task 8).
- Produces:
  - `serveWeb(app: Hono, distDir: string): void`. Đường dẫn bắt đầu bằng `/api/` không bao giờ trả về `index.html`.
  - Dịch vụ trong Compose:
    - `postgres` (`postgres:18-alpine`, volume `pgdata:/var/lib/postgresql`, map `127.0.0.1:54329:5432`, healthcheck `pg_isready`).
    - `tailscale` (`tailscale/tailscale:v1.104.2`, `hostname: forge`, `TS_AUTHKEY`, `TS_STATE_DIR=/var/lib/tailscale`, `TS_USERSPACE=true`, `TS_SERVE_CONFIG=/config/serve.json`, volume `tsstate`).
    - `api` (build từ `Dockerfile`, `network_mode: service:tailscale`, `depends_on` chờ postgres healthy, `AI_BASE_URL=http://host.docker.internal:20128/v1`, `ORIGIN=https://forge.tail165c5b.ts.net`, `RP_ID=forge.tail165c5b.ts.net`, `WEB_DIST=/app/apps/web/dist`).
    - Mọi dịch vụ đặt `restart: unless-stopped`.
  - `serve.json`: `TCP.443.HTTPS=true`; `Web["${TS_CERT_DOMAIN}:443"].Handlers["/"].Proxy = "http://127.0.0.1:3000"`; `AllowFunnel["${TS_CERT_DOMAIN}:443"] = true`.
  - `Dockerfile`: stage build chạy `pnpm install --frozen-lockfile` rồi `pnpm --filter @forge/web build`; stage chạy dùng `node:22-slim`, lệnh khởi động là `node packages/db/src/migrate-cli.ts && node apps/api/src/index.ts`. Thêm `packages/db/src/migrate-cli.ts` (`runMigrations(createDb(process.env.DATABASE_URL))`).

- [ ] **Step 1: Viết test lỗi**
```ts
it("serves index.html for client routes and JSON 404 for unknown API paths", async () => {
  const app = createApp({ ...deps, env: { ...env, WEB_DIST: fixtureDir } }); // fixtureDir contains index.html with "<title>Forge</title>"
  expect(await (await app.request("/tap/123")).text()).toContain("<title>Forge</title>");
  const api = await app.request("/api/khong-co");
  expect(api.status).toBe(404);
  expect(await api.json()).toEqual({ error: "not_found" });
});
```
- [ ] **Step 2: Chạy để thấy lỗi.** Run: `pnpm --filter @forge/api test -- static` → Expected: FAIL.
- [ ] **Step 3: Viết `serveWeb`, Dockerfile, Compose, `serve.json`. Trong `docs/ops.md` ghi các việc chủ dự án phải tự làm trong Tailscale admin** (bật MagicDNS và HTTPS, cho phép Funnel, tạo auth key, tắt key expiry cho node `forge`), cách khởi động và cách xem log.
- [ ] **Step 4: Chạy để thấy test qua.** Run: `pnpm --filter @forge/api test` → Expected: PASS.
- [ ] **Step 5: Chạy thật (cần chủ dự án điền `TS_AUTHKEY` vào `.env`)**
Run: `docker rm -f forge-pg-dev; docker compose up -d --build`, rồi `docker compose ps` → Expected: ba dịch vụ đều `running`, postgres ở trạng thái `healthy`.
Run: `curl -fsS https://forge.tail165c5b.ts.net/api/health` → Expected: `{"ok":true,"db":"up",...}`.
- [ ] **Step 6: Commit**
```bash
git add -A && git commit -m "feat(deploy): serve web from api and expose it through a tailscale funnel node"
```

### Task 10: Bật lại 9router cho app và nối API tới nó

**Files:**
- Modify: `.env.example` (`AI_API_KEY`, `AI_MODEL_DEFAULT`, ghi chú tên model), `docs/ops.md` (mục 9router)

**Interfaces:**
- Consumes: `AiGateway` (Task 3), `/api/health` (Task 4).

- [ ] **Step 1: Bật lại các dịch vụ 9router, giữ Hermes tắt**
Chuyển `ai.9router.plist`, `ai.9router-watchdog.plist`, `com.9router.autostart.plist` từ `~/Library/LaunchAgents.disabled-9router-hermes/` về `~/Library/LaunchAgents/`, rồi chạy `launchctl bootstrap gui/501 <đường dẫn plist>` cho từng file. **Không** đụng tới hai plist của Hermes. Cập nhật file `BAT-LAI.txt` trong thư mục đó.
Run: `lsof -nP -iTCP:20128 -sTCP:LISTEN` → Expected: có process `node` đang lắng nghe.
- [ ] **Step 2: Kiểm tra Claude Code không đi qua 9router**
Run: `grep -c 20128 ~/.claude/settings.json` → Expected: `0`.
- [ ] **Step 3: Chủ dự án tạo API key cho Forge trong dashboard 9router (`http://127.0.0.1:20128`), rồi chọn model Gemini mặc định.**
Run: `curl -fsS -H "authorization: Bearer $AI_API_KEY" http://127.0.0.1:20128/v1/models` → Expected: danh sách model có ít nhất một model Gemini (không phải `cc/`). Ghi tên model vào `.env` ở biến `AI_MODEL_DEFAULT`.
- [ ] **Step 4: Thử JSON schema và ảnh qua route Gemini** (việc này quyết định thiết kế ghi món ở Phần 2):
Gọi `POST /v1/chat/completions` với `response_format.type = "json_schema"` và một ảnh base64 nhỏ. Ghi lại vào `docs/ops.md`: có trả JSON hợp lệ không, có nhận ảnh không.
- [ ] **Step 5: Kiểm tra từ trong container**
Run: `docker compose restart api && curl -fsS https://forge.tail165c5b.ts.net/api/health` → Expected: `"ai":"up"`. Tắt 9router (`launchctl bootout gui/501/ai.9router`), gọi lại → Expected: `"ai":"down"` trong ≤ 3 giây, `"ok":true`. Sau đó bật lại.
- [ ] **Step 6: Commit**
```bash
git add -A && git commit -m "docs(ops): wire forge api to the local 9router and record model checks"
```

### Task 11: Backup hằng đêm có mã hóa

**Files:**
- Create: `scripts/backup.sh`, `scripts/restore.sh`, `deploy/launchd/com.forge.backup.plist`
- Modify: `docs/ops.md` (mục Backup)

**Interfaces:**
- Produces:
  - `scripts/backup.sh`: `docker compose exec -T postgres pg_dump -U forge -Fc forge`, mã hóa bằng `age -R ~/.config/forge/backup.pub`, ghi vào `~/Library/Mobile Documents/com~apple~CloudDocs/ForgeBackups/forge-YYYY-MM-DD.dump.age`, xóa file cũ hơn 30 ngày.
  - `scripts/restore.sh <file> <dbname>`: giải mã bằng `~/.config/forge/backup.key` rồi `pg_restore` vào database chỉ định.
  - launchd chạy backup lúc 03:00. Nếu máy ngủ đúng giờ đó, launchd chạy bù khi máy thức.

- [ ] **Step 0: Kiểm tra mã hóa ổ đĩa.** Run: `fdesetup status` → Expected: `FileVault is On.` Nếu tắt, nhắc chủ dự án bật, vì Postgres lưu dữ liệu sức khỏe trên ổ của Mac.
- [ ] **Step 1: Cài và tạo khóa.** Run: `brew install age && mkdir -p ~/.config/forge && age-keygen -o ~/.config/forge/backup.key && age-keygen -y ~/.config/forge/backup.key > ~/.config/forge/backup.pub`. Nhắc chủ dự án cất `backup.key` ở ngoài máy.
- [ ] **Step 2: Viết hai script và file plist.**
- [ ] **Step 3: Thử backup rồi khôi phục**
Run: `scripts/backup.sh && ls ~/Library/Mobile\ Documents/com~apple~CloudDocs/ForgeBackups/` → Expected: có file của hôm nay.
Run: `scripts/restore.sh <file> forge_restore_test`, rồi so số dòng của `users` giữa `forge` và `forge_restore_test` → Expected: bằng nhau. Xóa `forge_restore_test` sau khi so.
- [ ] **Step 4: Cài lịch chạy.** Run: `cp deploy/launchd/com.forge.backup.plist ~/Library/LaunchAgents/ && launchctl bootstrap gui/501 ~/Library/LaunchAgents/com.forge.backup.plist` → Expected: `launchctl list | grep com.forge.backup` có một dòng.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "feat(ops): add encrypted nightly postgres backups to icloud drive"
```

### Task 12: CI trên GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: các script gốc ở Task 1.
- Produces: job `ci` chạy khi push và khi có PR: `pnpm/action-setup` (lấy phiên bản từ `packageManager`), `actions/setup-node` (Node 22, cache pnpm), rồi lần lượt `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm --filter @forge/web build`.

- [ ] **Step 1: Viết workflow.**
- [ ] **Step 2: Tạo repo private và push**
Repo private `doxuta/forge-pt` đã được tạo lúc commit tài liệu, nên ở bước này chỉ cần `git push`.
- [ ] **Step 3: Xem kết quả lượt chạy đầu.** Run: `gh run list --limit 1` → Expected: `completed success`.
- [ ] **Step 4: Commit** (nếu còn thay đổi) `ci: add github actions workflow`.

### Task 13: Nghiệm thu trên iPhone và bài thử 30 phút ở phòng gym

**Files:**
- Create: `apps/web/src/routes/thu-nghiem.tsx` (trang thử: đồng hồ nghỉ 90 giây, Wake Lock, tiếng bíp bằng Web Audio, đếm lại theo mốc thời gian sau khi mở khóa máy), `apps/web/src/lib/restTimer.ts`, `docs/ops/gym-test.md`
- Test: `apps/web/test/rest-timer.test.ts`

**Interfaces:**
- Produces: `remainingSec(startedAtMs: number, restSec: number, nowMs: number): number`, luôn ≥ 0. Phần 1 dùng lại hàm này.

- [ ] **Step 1: Viết test lỗi**
```ts
it("computes remaining rest from timestamps so a locked phone does not drift", () => {
  expect(remainingSec(1_000_000, 90, 1_000_000 + 30_000)).toBe(60);
  expect(remainingSec(1_000_000, 90, 1_000_000 + 95_000)).toBe(0);
});
```
- [ ] **Step 2: Chạy để thấy lỗi, viết `remainingSec` và trang `/thu-nghiem`, chạy để thấy qua, rồi build và deploy** (`docker compose up -d --build`).
- [ ] **Step 3: Nghiệm thu trên iPhone. Tắt Wi-Fi, dùng 4G, rồi đánh dấu từng mục:**
  1. Mở `https://forge.tail165c5b.ts.net` → thấy màn "Đăng nhập Forge".
  2. Chạy `pnpm --filter @forge/api invite:create -- --role owner` trong container. Mở link, bấm "Tạo passkey và bắt đầu", xác thực Face ID → vào màn "Hôm nay".
  3. Thêm vào màn hình chính. Mở từ icon → không còn thanh Safari, icon là quả tạ ấm.
  4. Tắt hẳn app rồi mở lại → vẫn đăng nhập.
  5. Bật chế độ máy bay → app vẫn mở được, thấy "Đang offline".
  6. Deploy một thay đổi nhỏ → thấy "Có bản mới", bấm "Cập nhật" → nhận bản mới.
  7. Khởi động lại Mac rồi đăng nhập → trong 2 phút `/api/health` trả `ok`, `ai` là `up`.
- [ ] **Step 4: Bài thử 30 phút ở phòng gym với `/thu-nghiem`**
Ghi vào `docs/ops/gym-test.md` câu trả lời cho từng câu hỏi:
  - Màn hình có giữ sáng suốt buổi không?
  - Tiếng bíp có kêu khi màn hình đang sáng không?
  - Khóa máy giữa lúc đang nghỉ rồi mở lại, đồng hồ có đúng không?
  - Sóng yếu thì có ảnh hưởng gì không?
Kết quả bài thử quyết định Phần 1 có cần đổi cách báo hết giờ nghỉ hay không.
- [ ] **Step 5: Commit**
```bash
git add -A && git commit -m "test: add rest timer, gym test page and part 0 acceptance notes"
```
