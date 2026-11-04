export type AiRoute =
  | "food_text"
  | "food_photo"
  | "food_label"
  | "weekly_note"
  | "explain"
  | "assistant"
  | "inbody";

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
    // timeoutMs: this call only; the default fits the weekly note, not a user waiting on a sheet.
    opts?: { jsonSchema?: Record<string, unknown>; maxTokens?: number; timeoutMs?: number },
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
/** How long a failed chat keeps ping at "down": /models answers from 9router alone, so it stays up when the model cannot answer. */
const CHAT_DOWN_MS = 2 * 60_000;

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
  let chatDownAt: number | null = null;

  return {
    async ping() {
      try {
        const res = await doFetch(`${opts.baseUrl}/models`, {
          headers,
          signal: AbortSignal.timeout(opts.timeoutMs ?? PING_TIMEOUT_MS),
        });
        if (!res.ok) return "down";
        // A spare chat call per /health would spend model quota; the last real one says enough.
        return chatDownAt !== null && Date.now() - chatDownAt < CHAT_DOWN_MS ? "down" : "up";
      } catch {
        return "down";
      }
    },

    async chat(route, messages, chatOpts) {
      // 9router streams SSE unless told otherwise.
      const body: Record<string, unknown> = { model: opts.models[route], messages, stream: false };
      if (chatOpts?.maxTokens !== undefined) body.max_tokens = chatOpts.maxTokens;
      if (chatOpts?.jsonSchema) {
        body.response_format = {
          type: "json_schema",
          json_schema: { name: "out", schema: chatOpts.jsonSchema, strict: true },
        };
        // 9router drops response_format on its Gemini route, so state the schema in the prompt too.
        // Its Gemini route keeps only the last system message, so fold the rule into that one.
        const rule = `Respond ONLY with one JSON object that strictly follows this JSON schema, no prose, no code fences:\n${JSON.stringify(chatOpts.jsonSchema)}`;
        const i = messages.findLastIndex((m) => m.role === "system");
        if (i === -1) {
          body.messages = [{ role: "system", content: rule }, ...messages];
        } else {
          const { content } = messages[i];
          const merged: ChatMessage = {
            role: "system",
            content:
              typeof content === "string"
                ? `${content}\n\n${rule}`
                : [...content, { type: "text", text: rule }],
          };
          body.messages = messages.with(i, merged);
        }
      }

      let res: Response;
      try {
        res = await doFetch(`${opts.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(chatOpts?.timeoutMs ?? opts.timeoutMs ?? CHAT_TIMEOUT_MS),
        });
      } catch (cause) {
        // Out of time is our own deadline on a slow model, not an AI that is down.
        if (!(cause instanceof Error && cause.name === "TimeoutError")) chatDownAt = Date.now();
        throw new AiUnavailableError("9router unreachable", { cause });
      }
      if (!res.ok) {
        chatDownAt = Date.now();
        throw new AiUnavailableError(`9router answered ${res.status}`);
      }
      chatDownAt = null;

      // Router output is untrusted: anything but a string reply counts as unavailable.
      const data: unknown = await res.json().catch(() => undefined);
      const choice = (
        data as
          | { choices?: Array<{ finish_reason?: unknown; message?: { content?: unknown } }> }
          | undefined
      )?.choices?.[0];
      // OpenAI says "length"; 9router passes Gemini's "max_tokens" through as is.
      if (choice?.finish_reason === "length" || choice?.finish_reason === "max_tokens") {
        throw new AiTruncatedError(
          `9router reply truncated (finish_reason=${choice.finish_reason})`,
        );
      }
      const content = choice?.message?.content;
      if (typeof content !== "string") {
        chatDownAt = Date.now();
        throw new AiUnavailableError("9router returned no content");
      }
      return content;
    },
  };
}
