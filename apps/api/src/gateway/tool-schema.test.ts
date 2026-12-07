import { describe, expect, it } from "vitest";
import { normalizeToolInputSchema } from "./tool-schema.ts";

describe("normalizeToolInputSchema", () => {
  it("adds the MCP-required type to an empty snapshot schema", () => {
    expect(normalizeToolInputSchema({})).toEqual({ type: "object" });
  });

  it("keeps a valid object schema unchanged", () => {
    const schema = { type: "object", properties: { id: { type: "string" } } };
    expect(normalizeToolInputSchema(schema)).toEqual(schema);
  });
});
