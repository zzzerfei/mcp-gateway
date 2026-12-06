import { describe, expect, it } from "vitest";
import { filterUsers, type UserDirectoryFilters, type UserDirectoryUser } from "./filter.ts";

const OWNER: UserDirectoryUser = {
  id: 1,
  email: "owner@example.com",
  adminRole: "owner",
  toolRole: "admin",
  kind: "human",
  isDemo: false,
  status: "active",
};

const ADMIN: UserDirectoryUser = {
  id: 2,
  email: "admin@example.com",
  adminRole: "admin",
  toolRole: "restricted",
  kind: "human",
  isDemo: false,
  status: "active",
};

const LONG: UserDirectoryUser = {
  id: 3,
  email: "a-very-long-email-address@subdomain.example.com",
  adminRole: "viewer",
  toolRole: "restricted",
  kind: "human",
  isDemo: false,
  status: "disabled",
};

const SERVICE: UserDirectoryUser = {
  id: 4,
  email: "agent-support@service",
  adminRole: "viewer",
  toolRole: "support",
  kind: "service",
  isDemo: false,
  status: "active",
};

const USERS = [OWNER, ADMIN, LONG, SERVICE];

const ALL: UserDirectoryFilters = { query: "", adminRole: "all", status: "all" };

describe("UserDirectory filters", () => {
  it("empty filters return every user in the backend order", () => {
    expect(filterUsers(USERS, ALL).map((user) => user.id)).toEqual([1, 2, 3, 4]);
  });

  it("query matches email case-insensitively and trims whitespace", () => {
    expect(filterUsers(USERS, { ...ALL, query: "  ADMIN@ " }).map((user) => user.id)).toEqual([2]);
    expect(filterUsers(USERS, { ...ALL, query: "service" }).map((user) => user.id)).toEqual([4]);
  });

  it("role and status filters combine with the query", () => {
    expect(filterUsers(USERS, { ...ALL, adminRole: "viewer" }).map((user) => user.id)).toEqual([
      3, 4,
    ]);
    expect(
      filterUsers(USERS, { ...ALL, adminRole: "viewer", status: "active" }).map((user) => user.id),
    ).toEqual([4]);
    expect(
      filterUsers(USERS, { ...ALL, query: "example", adminRole: "admin" }).map((user) => user.id),
    ).toEqual([2]);
  });

  it("no match returns an empty list, never a fallback row", () => {
    expect(filterUsers(USERS, { ...ALL, query: "nobody" })).toEqual([]);
  });
});
