export class ApiError extends Error {
  readonly status: number;
  readonly error: string | undefined;

  constructor(status: number, error: string | undefined, message?: string) {
    super(message ?? error ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.error = error;
  }
}

const TIMEOUT_MS = 5000;

// Network failures and timeouts reject with the browser's own error (TypeError / TimeoutError),
// never ApiError, so callers can tell "server said no" from "server unreachable".
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const res = await fetch(path, {
    credentials: "include",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...init,
    headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new ApiError(res.status, body?.error, body?.message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const postJson = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body) });

export const putJson = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "PUT", body: JSON.stringify(body) });

/** The screening result for a minor; the API also answers 403 `blocked` for one. */
export const BLOCKED_TEXT = "Forge hiện chỉ dành cho người từ 18 tuổi.";

/**
 * Vietnamese copy for a failed request, opened by `failed` (e.g. "Không lưu được."). Only a
 * non-ApiError (TypeError when unreachable, TimeoutError after 5 s) blames the network.
 */
export function failureText(err: unknown, failed: string): string {
  if (!(err instanceof ApiError)) return `${failed} Kiểm tra kết nối mạng rồi thử lại.`;
  if (err.status === 403 && err.error === "blocked") return BLOCKED_TEXT;
  if (err.status === 400 || err.status === 422) {
    return `${failed} Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại.`;
  }
  return `${failed} Máy chủ đang lỗi, thử lại sau.`;
}
