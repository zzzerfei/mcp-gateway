import { Injectable, type OnModuleInit } from "@nestjs/common";
import { logger } from "../common/logger.ts";
import type { ToolOverrideRecord, ToolSnapshotRecord } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { normalizeToolInputSchema } from "./tool-schema.ts";

export interface ToolDef {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: unknown;
}

export interface RegistryEntry {
  fullName: string;
  upstream: string;
  originalName: string;
  def: ToolDef;
  rawDescription: string;
  enabled: boolean;
  sensitivity: "normal" | "high";
}

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly entries = new Map<string, RegistryEntry>();
  private overrides = new Map<string, ToolOverrideRecord>();
  private readonly sensitivityByUpstream = new Map<string, "normal" | "high">();
  private version = 0;

  constructor(private readonly repo: RegistryRepository) {}

  async onModuleInit(): Promise<void> {
    await this.loadFromSnapshot();
  }

  private bump(): void {
    this.version++;
  }

  get currentVersion(): number {
    return this.version;
  }

  async loadFromSnapshot(): Promise<void> {
    const [snapshots, overrides, upstreams] = await Promise.all([
      this.repo.snapshots(),
      this.repo.overrides(),
      this.repo.listUpstreams(),
    ]);
    this.overrides = overrides;
    this.sensitivityByUpstream.clear();
    for (const upstream of upstreams)
      this.sensitivityByUpstream.set(upstream.name, upstream.sensitivity);

    this.entries.clear();
    for (const snapshot of snapshots) this.addFromSnapshot(snapshot);
    this.bump();
    logger.info("registry loaded from snapshot", { tools: this.entries.size });
  }

  private addFromSnapshot(snapshot: ToolSnapshotRecord): void {
    const override = this.overrides.get(snapshot.fullName);
    this.entries.set(snapshot.fullName, {
      fullName: snapshot.fullName,
      upstream: snapshot.upstream,
      originalName: snapshot.originalName,
      def: {
        name: snapshot.originalName,
        title: snapshot.title,
        description: override?.description ?? snapshot.description,
        inputSchema: snapshot.inputSchema,
      },
      rawDescription: snapshot.description,
      enabled: override ? override.enabled : true,
      sensitivity: this.sensitivityByUpstream.get(snapshot.upstream) ?? "normal",
    });
  }

  async refreshUpstream(
    upstream: string,
    tools: ToolDef[],
    sensitivity: "normal" | "high",
  ): Promise<void> {
    this.sensitivityByUpstream.set(upstream, sensitivity);
    for (const [fullName, entry] of this.entries) {
      if (entry.upstream === upstream) this.entries.delete(fullName);
    }
    const now = Date.now();
    for (const tool of tools) {
      const fullName = `${upstream}__${tool.name}`;
      const override = this.overrides.get(fullName);
      this.entries.set(fullName, {
        fullName,
        upstream,
        originalName: tool.name,
        def: {
          name: tool.name,
          title: tool.title ?? "",
          description: override?.description ?? tool.description ?? "",
          inputSchema: normalizeToolInputSchema(tool.inputSchema),
        },
        rawDescription: tool.description ?? "",
        enabled: override ? override.enabled : true,
        sensitivity,
      });
    }
    await this.repo.replaceSnapshots(
      upstream,
      tools.map((tool) => ({
        name: tool.name,
        description: tool.description ?? "",
        inputSchema: JSON.stringify(normalizeToolInputSchema(tool.inputSchema)),
      })),
      now,
    );
    this.bump();
  }

  async removeUpstream(upstream: string): Promise<void> {
    for (const [fullName, entry] of this.entries) {
      if (entry.upstream === upstream) this.entries.delete(fullName);
    }
    await this.repo.removeSnapshots(upstream);
    this.bump();
  }

  allToolNames(includeDisabled = false): string[] {
    const names: string[] = [];
    for (const [fullName, entry] of this.entries) {
      if (includeDisabled || entry.enabled) names.push(fullName);
    }
    return names.sort();
  }

  get(fullName: string): RegistryEntry | undefined {
    return this.entries.get(fullName);
  }

  /** The same filtered list powers `tools/list`; `tools/call` checks the same set. */
  listFor(
    allowed: Set<string>,
  ): Array<{ name: string; description: string; inputSchema: unknown }> {
    const out: Array<{ name: string; description: string; inputSchema: unknown }> = [];
    for (const fullName of allowed) {
      const entry = this.entries.get(fullName);
      if (!entry || !entry.enabled) continue;
      out.push({
        name: entry.fullName,
        description: entry.def.description ?? "",
        inputSchema: normalizeToolInputSchema(entry.def.inputSchema),
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  getOverride(fullName: string): ToolOverrideRecord | undefined {
    return this.overrides.get(fullName);
  }

  async applyOverride(fullName: string, patch: Partial<ToolOverrideRecord>): Promise<boolean> {
    const entry = this.entries.get(fullName);
    if (!entry) return false;
    if (patch.description !== undefined)
      entry.def.description = patch.description ?? entry.rawDescription;
    if (patch.enabled !== undefined) entry.enabled = patch.enabled;
    const current = this.overrides.get(fullName) ?? {
      fullName,
      description: null,
      enabled: true,
      rateQpm: null,
    };
    this.overrides.set(fullName, { ...current, ...patch });
    await this.repo.saveOverride(fullName, { ...current, ...patch });
    this.bump();
    return true;
  }
}
