import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { isReservedUpstreamHeader } from "@app/shared";
import { decryptJson } from "../auth/crypto.ts";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type { UpstreamRecord } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { ToolDef } from "./registry.service.ts";
import { checkUpstreamUrlResolved, type OutboundPolicy } from "./ssrf.ts";

const CLIENT_NAME = "mcp-gateway";
const CLIENT_VERSION = "2.0.0";
const CONNECT_TIMEOUT_MS = 15_000;

// Legacy rows may still carry transport-owned headers from before they were
// rejected at the schema. The list itself lives in @app/shared (AC-21), so a
// new transport header is added in exactly one place.
function sanitizeHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).filter(([key]) => !isReservedUpstreamHeader(key)),
  );
}

/** The MCP JSON-RPC "method not found" code, used for the ping→tools/list probe fallback. */
export function isMethodNotFound(error: unknown): boolean {
  if ((error as { code?: unknown })?.code === -32601) return true;
  return error instanceof Error && /method not found/i.test(error.message);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("上游响应超时");
      error.name = "TimeoutError";
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<T>;
}

/**
 * The gateway's MCP client for upstreams. Official SDK transports handle the
 * handshake, session header, content negotiation and SSE framing; this service
 * adds the gateway-specific pieces: encrypted credentials, SSRF checks,
 * per-upstream client reuse and a single session-expiry reconnect.
 */
@Injectable()
export class UpstreamClientService implements OnModuleDestroy {
  private readonly clients = new Map<string, Client>();
  private readonly creating = new Map<string, Promise<Client>>();

  constructor(
    private readonly repo: RegistryRepository,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  async onModuleDestroy(): Promise<void> {
    for (const name of [...this.clients.keys()]) await this.closeUpstream(name);
  }

  private async policy(): Promise<OutboundPolicy> {
    const [mode, allowed, allowPrivate] = await Promise.all([
      this.repo.getSetting("outbound.mode"),
      this.repo.getSetting("outbound.allowedCidrs"),
      this.repo.getSetting("outbound.allowPrivateCidrs"),
    ]);
    return {
      mode: mode === "allowlist" ? "allowlist" : "blocklist",
      allowedCidrs: parseCidrs(allowed),
      allowPrivateCidrs: parseCidrs(allowPrivate),
    };
  }

  private async assertSafe(url: string): Promise<void> {
    const result = await checkUpstreamUrlResolved(url, await this.policy());
    if (!result.ok) {
      throw new GatewayToolError(ErrorCode.FORBIDDEN, result.reason ?? "出站地址被拒绝");
    }
  }

  private async headersFor(name: string): Promise<Record<string, string>> {
    const encrypted = await this.repo.headersEncFor(name);
    if (!encrypted) return {};
    return sanitizeHeaders(
      decryptJson<Record<string, string>>(this.config.encryptionSecret, encrypted),
    );
  }

  private async createClient(url: string, headers: Record<string, string>): Promise<Client> {
    const transport = new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers },
      fetch: async (input, init) => {
        const target =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : (input as { url: string }).url;
        // Re-check every request: redirects and re-resolution are how SSRF
        // bypasses usually get in.
        await this.assertSafe(target);
        return fetch(input, { ...init, redirect: "manual" });
      },
    });
    const client = new Client({ name: CLIENT_NAME, version: CLIENT_VERSION });
    await client.connect(transport);
    return client;
  }

  private async collectTools(client: Client): Promise<ToolDef[]> {
    const tools: ToolDef[] = [];
    let cursor: string | undefined;
    do {
      const page = await withTimeout(
        client.listTools(cursor ? { cursor } : undefined),
        CONNECT_TIMEOUT_MS,
      );
      tools.push(
        ...page.tools.map((tool) => ({
          name: tool.name,
          title: tool.title ?? "",
          description: tool.description ?? "",
          inputSchema: tool.inputSchema,
        })),
      );
      cursor = page.nextCursor;
    } while (cursor);
    return tools;
  }

  /** Registration/refresh path: a transient client, closed after listing. */
  async listTools(url: string, headers: Record<string, string> = {}): Promise<ToolDef[]> {
    const client = await withTimeout(
      this.createClient(url, sanitizeHeaders(headers)),
      CONNECT_TIMEOUT_MS,
    );
    try {
      return await this.collectTools(client);
    } finally {
      await client.close().catch(() => {});
    }
  }

  /**
   * Probe fallback: list through the reusable per-upstream client so a stored
   * auth token is injected the same way tool calls get it.
   */
  async listToolsFor(record: UpstreamRecord): Promise<ToolDef[]> {
    return this.collectTools(await this.ensureClient(record));
  }

  /** Decrypted, transport-sanitized stored headers; used when editing keeps them. */
  async storedHeaders(name: string): Promise<Record<string, string>> {
    return this.headersFor(name);
  }

  private async ensureClient(record: UpstreamRecord): Promise<Client> {
    const existing = this.clients.get(record.name);
    if (existing) return existing;
    const pending = this.creating.get(record.name);
    if (pending) return pending;
    if (!record.url) throw new GatewayToolError(ErrorCode.TOOL_NOT_FOUND, "上游缺少 URL");

    const promise = this.createClient(record.url, await this.headersFor(record.name));
    this.creating.set(record.name, promise);
    try {
      const client = await promise;
      this.clients.set(record.name, client);
      return client;
    } finally {
      this.creating.delete(record.name);
    }
  }

  async callTool(
    record: UpstreamRecord,
    originalName: string,
    args: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<{ content?: unknown; isError?: boolean }> {
    const client = await this.ensureClient(record);
    try {
      return (await withTimeout(
        client.callTool({ name: originalName, arguments: args }),
        timeoutMs,
      )) as unknown as { content?: unknown; isError?: boolean };
    } catch (error) {
      // A restarted upstream invalidates its session. Re-initialize once;
      // tool-level failures come back as isError instead of throwing.
      if (error instanceof StreamableHTTPError && (error.code === 400 || error.code === 404)) {
        await this.closeUpstream(record.name);
        const retried = await this.ensureClient(record);
        return (await withTimeout(
          retried.callTool({ name: originalName, arguments: args }),
          timeoutMs,
        )) as unknown as { content?: unknown; isError?: boolean };
      }
      throw error;
    }
  }

  async ping(record: UpstreamRecord): Promise<void> {
    const client = await this.ensureClient(record);
    await withTimeout(client.ping(), 5_000);
  }

  async closeUpstream(name: string): Promise<void> {
    const client = this.clients.get(name);
    this.clients.delete(name);
    this.creating.delete(name);
    if (client) await client.close().catch(() => {});
  }
}

function parseCidrs(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}
