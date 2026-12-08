import { createServer, type Server } from "node:http";

export interface StrictUpstreamTool {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

export interface StrictUpstreamOptions {
  token?: string;
  tools: StrictUpstreamTool[];
  /** Fixed port for the E2E stack; 0 (the default) asks the OS for a free one. */
  port?: number;
}

export interface StrictUpstream {
  url: string;
  readonly initializations: number;
  readonly authorizations: string[];
  readonly calls: Array<{ name: string; args: Record<string, unknown> }>;
  close: () => Promise<void>;
}

/**
 * A deliberately strict MCP upstream for tests: it requires auth (when a token
 * is configured), enforces initialize/session, and answers with SSE. The
 * official SDK client must do all three, which is exactly what the previous
 * raw-fetch client never exercised.
 */
export async function startStrictUpstream(options: StrictUpstreamOptions): Promise<StrictUpstream> {
  let initializations = 0;
  const sessions = new Set<string>();
  const authorizations: string[] = [];
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];

  const server: Server = createServer((req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405, { allow: "POST" }).end();
      return;
    }
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const authorization = req.headers.authorization ?? "";
      authorizations.push(authorization);
      if (options.token && authorization !== `Bearer ${options.token}`) {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }

      let body: {
        id?: string | number | null;
        method?: string;
        params?: { name?: string; arguments?: Record<string, unknown> };
      };
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as typeof body;
      } catch {
        res.writeHead(400).end();
        return;
      }

      const session = req.headers["mcp-session-id"];
      const reply = (result: unknown, headers: Record<string, string> = {}): void => {
        res.writeHead(200, { "content-type": "text/event-stream", ...headers });
        res.end(
          `event: message\ndata: ${JSON.stringify({
            jsonrpc: "2.0",
            id: body.id ?? null,
            result,
          })}\n\n`,
        );
      };
      const requireSession = (): boolean => {
        if (typeof session !== "string" || !sessions.has(session)) {
          res.writeHead(404).end();
          return false;
        }
        return true;
      };

      switch (body.method) {
        case "initialize": {
          const id = `sess-${++initializations}`;
          sessions.add(id);
          reply(
            {
              protocolVersion: "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: "strict-upstream", version: "1.0.0" },
            },
            { "mcp-session-id": id },
          );
          return;
        }
        case "notifications/initialized":
          res.writeHead(202).end();
          return;
        case "ping":
          reply({});
          return;
        case "tools/list":
          if (!requireSession()) return;
          reply({ tools: options.tools });
          return;
        case "tools/call": {
          if (!requireSession()) return;
          const name = String(body.params?.name ?? "");
          const args = body.params?.arguments ?? {};
          calls.push({ name, args });
          reply({
            content: [{ type: "text", text: `strict ok: ${String(args.text ?? name)}` }],
            isError: false,
          });
          return;
        }
        default:
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: body.id ?? null,
              error: { code: -32601, message: "Method not found" },
            }),
          );
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("strict upstream did not bind");

  return {
    url: `http://127.0.0.1:${address.port}/mcp`,
    get initializations() {
      return initializations;
    },
    get authorizations() {
      return authorizations;
    },
    get calls() {
      return calls;
    },
    close: () =>
      new Promise<void>((resolve) => {
        (server as Server & { closeAllConnections?: () => void }).closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
