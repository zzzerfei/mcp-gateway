import { Injectable } from "@nestjs/common";
import type { ChangePage, ChangeQuery, ChangeRecord } from "../domain.ts";
import { GovernanceRepository } from "../repositories/governance-repository.ts";

// Every admin write leaves a before/after snapshot. This is the trust floor of
// a governance system: without it, a mistaken rule change is unrecoverable.
@Injectable()
export class ChangeLogService {
  constructor(private readonly repo: GovernanceRepository) {}

  record(record: ChangeRecord): Promise<number> {
    return this.repo.insertChange(record);
  }

  getById(id: number) {
    return this.repo.changeById(id);
  }

  async list(query: ChangeQuery): Promise<ChangePage> {
    // List and count share the same filter object, so the pager's total can
    // never describe a different set than the rows on screen.
    const [items, total] = await Promise.all([
      this.repo.listChanges(query),
      this.repo.countChanges(query.filters),
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }
}
