import type { AdminRole } from "@app/shared";
import { can, isAdminRole } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { RoleRecord } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { TokenPayload } from "./auth.service.ts";

// Role names are referenced by Key.toolRole and by RBAC patterns, so keep them
// boring: lowercase, digits, dash/underscore, starting with a letter.
const ROLE_NAME = /^[a-z][a-z0-9_-]{1,31}$/;

export interface CreateRoleInput {
  name: string;
  description?: string;
}

/** Owner-only custom-role lifecycle. Built-in roles stay undeletable. */
@Injectable()
export class RoleService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly identity: IdentityRepository,
  ) {}

  async create(actor: TokenPayload, input: CreateRoleInput): Promise<ServiceResult<RoleRecord>> {
    const role = actorRole(actor);
    if (!role || !can(role, "roles:write")) return fail("forbidden");
    if (!ROLE_NAME.test(input.name)) return fail("invalid");
    if (await this.registry.roleExists(input.name)) return fail("conflict");
    return ok(await this.registry.createRole(input.name, input.description ?? ""));
  }

  async remove(actor: TokenPayload, name: string): Promise<ServiceResult<boolean>> {
    const role = actorRole(actor);
    if (!role || !can(role, "roles:write")) return fail("forbidden");
    const existing = await this.registry.roleByName(name);
    if (!existing) return fail("not_found");
    if (existing.isBuiltin) return fail("conflict");
    if ((await this.identity.countActiveKeysByToolRole(name)) > 0) return fail("conflict");
    await this.registry.deleteRole(name);
    return ok(true);
  }
}

function actorRole(actor: TokenPayload): AdminRole | null {
  return isAdminRole(actor.adminRole) ? actor.adminRole : null;
}
