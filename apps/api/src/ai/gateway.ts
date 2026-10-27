export type AiRoute = "food_text" | "food_photo" | "food_label" | "weekly_note" | "explain";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
};

export interface AiGateway {
  ping(): Promise<"up" | "down">;
  chat(
    route: AiRoute,
    messages: ChatMessage[],
    opts?: { jsonSchema?: Record<string, unknown>; maxTokens?: number },
  ): Promise<string>;
}

export class AiUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AiUnavailableError";
  }
}

/** The reply hit max_tokens: a cut-off string, never a usable answer. */
export class AiTruncatedError extends AiUnavailableError {
  constructor(message: string) {
    super(message);
    this.name = "AiTruncatedError";
  }
}

const PING_TIMEOUT_MS = 3000;
const CHAT_TIMEOUT_MS = 60000;

export function createAiGateway(opts: {
  baseUrl: string;
  apiKey?: string;
  models: Record<AiRoute, string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): AiGateway {
  const doFetch = opts.fetch ?? fetch;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.apiKey) headers.authorization = `Bearer ${opts.apiKey}`;

  return {
    async ping() {
      try {
        const res = await doFetch(`${opts.baseUrl}/models`, {
          headers,
          signal: AbortSignal.timeout(opts.timeoutMs ?? PING_TIMEOUT_MS),
        });
        return res.ok ? "up" : "down";
      } catch {
        return "down";
      }
    },

    async chat(route, messages, chatOpts) {
      const body: Record<string, unknown> = { model: opts.models[route], messages };
      if (chatOpts?.maxTokens !== undefined) body.max_tokens = chatOpts.maxTokens;
      if (chatOpts?.jsonSchema) {
        body.response_format = {
          type: "json_schema",
          json_schema: { name: "out", schema: chatOpts.jsonSchema, strict: true },
        };
      }

      let res: Response;
      try {
        res = await doFetch(`${opts.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(opts.timeoutMs ?? CHAT_TIMEOUT_MS),
        });
      } catch (cause) {
        throw new AiUnavailableError("9router unreachable", { cause });
      }
      if (!res.ok) throw new AiUnavailableError(`9router answered ${res.status}`);

      // Router output is untrusted: anything but a string reply counts as unavailable.
      const data: unknown = await res.json().catch(() => undefined);
      const choice = (
        data as
          | { choices?: Array<{ finish_reason?: unknown; message?: { content?: unknown } }> }
          | undefined
      )?.choices?.[0];
      if (choice?.finish_reason === "length") {
        throw new AiTruncatedError("9router reply truncated (finish_reason=length)");
      }
      const content = choice?.message?.content;
      if (typeof content !== "string") throw new AiUnavailableError("9router returned no content");
      return content;
    },
  };
}
