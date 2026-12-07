/**
 * MCP clients validate tools/list against JSON Schema; the official SDK
 * requires inputSchema.type === "object". Snapshots written before this was
 * enforced contain "{}", so normalize at the response boundary instead of
 * relying on a data migration for every existing install.
 */
export function normalizeToolInputSchema(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    return { type: "object", properties: {} };
  }
  const record = schema as Record<string, unknown>;
  if (record.type === "object") return record;
  if (record.type === undefined) return { type: "object", ...record };
  return { type: "object", properties: {} };
}
