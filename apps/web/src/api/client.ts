// The single place `fetch` is called.
//
// One entry point for every request, so cookies, error normalisation and the
// base URL exist once. Components never import this — only the query hooks and
// the 对接层 below them do.
//
// Auth: the API stores the JWT in an httpOnly cookie, so the client sends
// `credentials: "include"` and never reads or writes a token. A 401 means the
// session is gone; the handler registered in main.tsx clears the cache and
// navigates to the login page. Auth endpoints are excluded because a 401 from
// a failed login is a form error, not an expired session.

import type { ApiError } from "@app/shared";

/** Thrown for every non-2xx response, carrying the server's message. */
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: Record<string, string>,
    readonly reason?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

let onUnauthorized: (() => void) | null = null;
let onForbidden: (() => void) | null = null;

/** Registered once by the app shell; tests can leave it unset. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/**
 * A 403 can mean the actor's role changed under them (the server re-reads it on
 * every request). The shell registers a handler that refetches /auth/me, so the
 * next render gates navigation and actions on the new role instead of leaving
 * stale buttons that only fail again.
 */
export function setForbiddenHandler(handler: (() => void) | null): void {
  onForbidden = handler;
}

function errorMessage(body: ApiError | null, status: number): string {
  // NestJS exceptions carry a human `message` plus `error: "Precondition
  // Failed"`. Our own responses carry only `error`. Prefer `message` when it
  // exists, otherwise the short `error` name would win over the explanation.
  if (Array.isArray(body?.message)) return body.message.join("；");
  if (typeof body?.message === "string" && body.message) return body.message;
  if (typeof body?.error === "string" && body.error) return body.error;
  return `请求失败（${status}）`;
}

async function requestRaw(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`/api${path}`, {
    ...init,
    // Same-origin cookies are the whole session; without this a cross-origin
    // deployment would silently send every request unauthenticated.
    credentials: "include",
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

    // Login failures are 401 too, but they are a form-level error. Redirecting
    // here would reload the page the user is typing into.
    if (res.status === 401 && !path.startsWith("/auth/")) onUnauthorized?.();
    // A 403 may be a role change; refresh the session so the UI stops offering
    // an action the server has already refused twice.
    if (res.status === 403 && !path.startsWith("/auth/")) onForbidden?.();

    throw new ApiRequestError(
      errorMessage(body, res.status),
      res.status,
      body?.fields,
      body?.reason,
    );
  }

  return res;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await requestRaw(path, init);
  // 204 has no body; returning undefined as T is correct for those callers.
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function requestText(path: string, init?: RequestInit): Promise<string> {
  return (await requestRaw(path, init)).text();
}

export const api = {
  get: <T>(path: string, init?: RequestInit) => request<T>(path, init),
  /** For endpoints that answer with text/csv rather than JSON. */
  text: (path: string, init?: RequestInit) => requestText(path, init),
  post: <T>(path: string, body: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "PATCH", body: JSON.stringify(body) }),
  del: (path: string, init?: RequestInit) => request<void>(path, { ...init, method: "DELETE" }),
};
