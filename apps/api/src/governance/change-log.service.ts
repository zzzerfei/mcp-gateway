import { Injectable } from "@nestjs/common";
import type { ChangeRecord } from "../domain.ts";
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

  list(filter: { targetType?: string; limit?: number }) {
    return this.repo.listChanges(filter);
  }
}
