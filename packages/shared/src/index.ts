// The API contract, and nothing else.
//
// This package is the single source of truth for the shapes that cross the
// wire. It is imported by BOTH apps/web and apps/api, which is the whole
// reason it exists: when the contract changes, both sides fail to typecheck
// together instead of drifting apart silently.
//
// Admission rule — a type belongs here only if BOTH tiers need it.
// Web-only view models stay in apps/web; D1 row types stay in apps/api.
// Keeping this package free of runtime dependencies is deliberate: anything
// that pulls in React or node: builtins makes it unusable from the other side.

/**
 * Uniform error body for every non-2xx API response.
 *
 * Two shapes reach the browser: the app's own `{ error, reason?, fields? }`
 * responses, and NestJS's default `{ message, error, statusCode }` for guards
 * and the validation pipe. Both are declared here because the API client is
 * the single place that normalises them.
 */
export interface ApiError {
  error?: string;
  /** NestJS exception text; may be an array for multi-field validation. */
  message?: string | string[];
  /** ServiceResult failure reason on auth endpoints (invalid, expired, ...). */
  reason?: string;
  /** Present only for validation failures, keyed by field name. */
  fields?: Record<string, string>;
}

// Control-plane policy is part of the cross-tier contract: the API enforces it
// and the web gates navigation/actions with the same functions.
export * from "./authz.ts";
export * from "./upstream-headers.ts";
