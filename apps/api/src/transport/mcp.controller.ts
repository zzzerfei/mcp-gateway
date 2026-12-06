import { Controller, Delete, Get, HttpStatus, Inject, Post, Req, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { ApiKeyService } from "../auth/apikey.service.ts";
import { RbacService } from "../auth/rbac.service.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type { Caller } from "../domain.ts";
import { ToolRegistryService } from "../gateway/registry.service.ts";
import { GatewayRouterService } from "../gateway/router.service.ts";
import { AuditService } from "../governance/audit.service.ts";
import type { GovernanceSession, GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import { type JsonRpcRequest, JsonRpcRequestSchema } from "../schemas/mcp.ts";
import { readRawBody } from "./raw-body.ts";

const PROTOCOL_VERSION = "2025-06-18";
const JSON_RPC_ERROR = {
  unauthorized: -32001,
  session: -32002,
  busy: -32000,
  method: -32601,
  parse: -32700,
};

@ApiExcludeController() // raw JSON-RPC stream is documented in the course, not as REST DTOs
@Controller("mcp")
export class McpController {
  constructor(
    private readonly keys: ApiKeyService,
    private readonly rbac: RbacService,
    private readonly registry: ToolRegistryService,
    private readonly router: GatewayRouterService,
    private readonly audit: AuditService,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  private bearer(req: Request): string {
    const header = req.headers.authorization ?? "";
    return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  }

  private validateRequest(req: Request): boolean {
    const allowedOrigins = [
      new URL(this.config.publicOrigin).origin,
      ...this.config.allowedOrigins,
    ];
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) return false;
    const host = (req.headers.host ?? "").split(":")[0].toLowerCase();
    const allowedHosts = new Set([
      "localhost",
      "127.0.0.1",
      "::1",
      new URL(this.config.publicOrigin).hostname,
      ...this.config.allowedOrigins.map((value) => new URL(value).hostname),
    ]);
    return allowedHosts.has(host);
  }

  private unauthorized(res: Response): void {
    res
      .status(HttpStatus.UNAUTHORIZED)
      .set(
        "WWW-Authenticate",
        `Bearer resource_metadata="${this.config.publicOrigin}/.well-known/oauth-protected-resource"`,
      )
      .json({
        jsonrpc: "2.0",
        error: { code: JSON_RPC_ERROR.unauthorized, message: "Unauthorized" },
        id: null,
      });
  }

  @Post()
  async handlePost(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (!this.validateRequest(req)) {
      res.status(HttpStatus.FORBIDDEN).json({
        jsonrpc: "2.0",
        error: { code: JSON_RPC_ERROR.unauthorized, message: "Origin or Host not allowed" },
        id: null,
      });
      return;
    }
    const caller = await this.keys.verify(this.bearer(req));
    if (!caller) {
      this.audit.log({
        ts: Date.now(),
        requestId: this.audit.newRequestId(),
        event: "auth_fail",
        channel: "mcp",
        keyId: null,
        userId: null,
        userName: null,
        role: null,
        sessionId: null,
        tool: null,
        upstream: null,
        argsFull: req.ip ?? null,
        resultOk: false,
        errorCode: "UNAUTHORIZED",
        errorMsg: null,
        durationMs: 0,
        sensitive: false,
        redacted: false,
        callerIp: req.ip ?? null,
      });
      this.unauthorized(res);
      return;
    }

    let body: unknown;
    try {
      body = JSON.parse(await readRawBody(req));
    } catch {
      res.status(HttpStatus.BAD_REQUEST).json({
        jsonrpc: "2.0",
        error: { code: JSON_RPC_ERROR.parse, message: "Parse error" },
        id: null,
      });
      return;
    }
    const requests = (Array.isArray(body) ? body : [body]) as unknown[];
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    let session = sessionId ? this.state.getSession(sessionId) : undefined;
    if (sessionId && !session) {
      res.status(HttpStatus.NOT_FOUND).json({
        jsonrpc: "2.0",
        error: { code: JSON_RPC_ERROR.session, message: "Session not found" },
        id: null,
      });
      return;
    }

    const responses: unknown[] = [];
    for (const item of requests) {
      const parsed = JsonRpcRequestSchema.safeParse(item);
      if (!parsed.success) {
        responses.push({
          jsonrpc: "2.0",
          id: null,
          error: { code: JSON_RPC_ERROR.parse, message: "Invalid JSON-RPC request" },
        });
        continue;
      }
      const output = await this.dispatch(parsed.data, caller, session, req);
      if (output === null) continue; // notifications have no response
      responses.push(output.response);
      if (output.session) session = output.session;
    }

    if (session) res.set("Mcp-Session-Id", session.id);
    res.set("MCP-Protocol-Version", PROTOCOL_VERSION);
    if (Array.isArray(body)) {
      res.status(HttpStatus.OK).type("application/json").send(JSON.stringify(responses));
    } else if (responses.length === 0) {
      res.status(HttpStatus.ACCEPTED).end();
    } else {
      res.status(HttpStatus.OK).type("application/json").send(JSON.stringify(responses[0]));
    }
  }

  private async dispatch(
    request: JsonRpcRequest,
    caller: Caller,
    session: GovernanceSession | undefined,
    httpReq: Request,
  ): Promise<{ response: unknown; session?: GovernanceSession } | null> {
    const id = request.id ?? null;
    switch (request.method) {
      case "initialize": {
        // Warm the caller's rules before the session exists. MCP clients are
        // allowed to send tools/call before their first tools/list, and the
        // RBAC cache is deliberately default-deny until rules are loaded — so
        // without this a fresh process rejects every early call as FORBIDDEN.
        await this.rbac.loadRules(caller.toolRole);
        const created = this.state.createSession(
          caller,
          PROTOCOL_VERSION,
          JSON.stringify(request.params?.clientInfo ?? {}),
        );
        if (!created) {
          return {
            response: {
              jsonrpc: "2.0",
              id,
              error: { code: JSON_RPC_ERROR.busy, message: "会话数达上限" },
            },
          };
        }
        return {
          session: created,
          response: {
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: { tools: { listChanged: true } },
              serverInfo: { name: "mcp-gateway", version: "2.0.0" },
            },
          },
        };
      }
      case "notifications/initialized":
      case "initialized":
        return null;
      case "ping":
        return { response: { jsonrpc: "2.0", id, result: {} } };
      case "tools/list": {
        if (!session) return { response: this.sessionError(id) };
        await this.rbac.loadRules(session.caller.toolRole);
        const allowed = this.rbac.buildAllowedSet(
          session.caller.toolRole,
          this.registry.allToolNames(),
          this.registry.currentVersion,
        );
        return {
          response: { jsonrpc: "2.0", id, result: { tools: this.registry.listFor(allowed) } },
        };
      }
      case "tools/call": {
        if (!session) return { response: this.sessionError(id) };
        const name = String(request.params?.name ?? "");
        const args = (request.params?.arguments ?? {}) as Record<string, unknown>;
        // The caller is fixed at initialize time: a later request with a
        // different (valid) key still uses the session's original identity.
        const result = await this.router.routeCall(name, args, session.caller, {
          sessionId: session.id,
          callerIp: httpReq.ip ?? undefined,
          clientInfo: session.clientInfo,
        });
        return {
          response: {
            jsonrpc: "2.0",
            id,
            result: { content: result.content ?? [], isError: result.isError ?? false },
          },
        };
      }
      default:
        return {
          response: {
            jsonrpc: "2.0",
            id,
            error: { code: JSON_RPC_ERROR.method, message: `Method not found: ${request.method}` },
          },
        };
    }
  }

  private sessionError(id: string | number | null): unknown {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: JSON_RPC_ERROR.session, message: "Session required" },
    };
  }

  @Get()
  handleGet(@Req() req: Request, @Res() res: Response): void {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    const session = sessionId ? this.state.getSession(sessionId) : undefined;
    if (!session) {
      res.status(HttpStatus.NOT_FOUND).end();
      return;
    }
    res.writeHead(HttpStatus.OK, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Mcp-Session-Id": session.id,
    });
    res.flushHeaders?.();
    const write = (event: string, data: unknown): boolean => {
      try {
        res.write(`event: ${event}\n`);
        res.write(`data: ${JSON.stringify(data)}\n\n`);
        return true;
      } catch {
        return false;
      }
    };
    session.sse = { write, close: () => res.end() };
    const heartbeat = setInterval(() => write("ping", {}), 25_000);
    req.on("close", () => {
      clearInterval(heartbeat);
      session.sse = null;
    });
  }

  @Delete()
  handleDelete(@Req() req: Request, @Res() res: Response): void {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (sessionId && this.state.getSession(sessionId)) {
      this.state.deleteSession(sessionId);
      res.status(HttpStatus.OK).end();
    } else {
      res.status(HttpStatus.NOT_FOUND).end();
    }
  }
}
