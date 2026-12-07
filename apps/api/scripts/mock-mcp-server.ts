import { createServer } from "node:http";

// A tiny HTTP MCP upstream used by seed data and BOT-1..4. It answers the
// subset of JSON-RPC the gateway forwards; it is NOT part of the gateway app.
const TOOLS = [
  { name: "customer.get", description: "get a customer", inputSchema: { type: "object" } },
  { name: "customer.list", description: "list customers", inputSchema: { type: "object" } },
  { name: "secret.token", description: "issue a secret", inputSchema: { type: "object" } },
  { name: "delete_record", description: "delete a record", inputSchema: { type: "object" } },
  { name: "search", description: "search the wiki", inputSchema: { type: "object" } },
  { name: "refund", description: "refund an order", inputSchema: { type: "object" } },
];

createServer((req, res) => {
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
      id?: string | number;
      method: string;
    };
    const reply = (result: unknown) => ({
      jsonrpc: "2.0",
      id: body.id ?? null,
      result,
    });
    let response: unknown;
    switch (body.method) {
      case "initialize":
        response = reply({
          protocolVersion: "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "mock-mcp-server", version: "1.0.0" },
        });
        break;
      case "ping":
        response = reply({});
        break;
      case "tools/list":
        response = reply({ tools: TOOLS });
        break;
      case "tools/call":
        response = reply({ content: [{ type: "text", text: "mock ok" }], isError: false });
        break;
      case "notifications/initialized":
        // The SDK client sends this notification after initialize; it has no
        // JSON-RPC response.
        res.writeHead(202).end();
        return;
      default:
        response = {
          jsonrpc: "2.0",
          id: body.id ?? null,
          error: { code: -32601, message: "Method not found" },
        };
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(response));
  });
}).listen(Number(process.env.MOCK_PORT ?? 8788), "127.0.0.1", () => {
  console.log(`[mock-mcp] listening on ${process.env.MOCK_PORT ?? 8788}`);
});
