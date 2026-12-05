import type { IncomingMessage } from "node:http";

// Nest's default Express body parser would consume the stream before the MCP
// controller sees it. The app disables it and /mcp reads the raw bytes here,
// with an explicit size cap so a client cannot exhaust memory.
export function readRawBody(req: IncomingMessage, maxBytes = 1_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
