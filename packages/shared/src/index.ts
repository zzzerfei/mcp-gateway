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

/** Uniform error body for every non-2xx API response. */
export interface ApiError {
  error: string;
  /** Present only for validation failures, keyed by field name. */
  fields?: Record<string, string>;
}
