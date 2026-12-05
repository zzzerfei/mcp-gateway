import { z } from "zod";

// MCP is a raw JSON-RPC stream (see transport/raw-body.ts); this schema only
// describes the framing, never mutates the body before dispatch.
export const JsonRpcRequestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

export type JsonRpcRequest = z.infer<typeof JsonRpcRequestSchema>;
