import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";

@Injectable()
export class HealthRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async ping(): Promise<boolean> {
    try {
      const result = await this.db.execute(sql`select 1 as ok`);
      return result.rows.length > 0;
    } catch {
      return false;
    }
  }
}
