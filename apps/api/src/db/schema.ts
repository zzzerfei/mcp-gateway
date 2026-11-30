// The database schema — the single source of truth.
//
// Drizzle derives SQL migrations from this file and $inferSelect derives row
// types, so the two can never disagree. The Todo example tables were removed
// during instantiation; domain tables will be added here as features land.
//
// This file must stay: test-support-repository.ts resets every table declared
// here, so an empty schema means "nothing to reset" until the first table.

export {};
