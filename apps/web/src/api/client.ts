// The single place `fetch` is called.
//
// One entry point for every request, so auth headers, error normalisation and
// the base URL exist once. Components never import this — only the 对接层 and
// the query hooks below it do.

import type { ApiError } from "@app/shared";

/** Thrown for every non-2xx response, carrying the server's message. */
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    // Normalise every failure into one error type. Without this, each caller
    // would have to reinvent "is this JSON or an HTML error page?".
    let body: ApiError | null = null;
    try {
      body = (await res.json()) as ApiError;
    } catch {
      // Non-JSON error (proxy failure, HTML page) — fall through to a generic message.
    }
    throw new ApiRequestError(body?.error ?? `请求失败（${res.status}）`, res.status, body?.fields);
  }

  // 204 has no body; returning undefined as T is correct for those callers.
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  del: (path: string) => request<void>(path, { method: "DELETE" }),
};
