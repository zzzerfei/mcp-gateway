import type { AdminRole } from "@app/shared";
import { can, isAdminRole } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { DomainUser, UserKind, UserListItem } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { TokenPayload } from "./auth.service.ts";
import { ApiKeyService } from "./apikey.service.ts";

export interface InviteUserInput {
  email: string;
  adminRole: string;
  toolRole: string;
  kind?: UserKind;
}

export interface UpdateUserInput {
  adminRole?: string;
  toolRole?: string;
  status?: "active" | "disabled";
}

/**
 * Control-plane user management. Authorization decisions are capability-based
 * and live here; the controller only maps ServiceResult to HTTP status.
 */
@Injectable()
export class UserService {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly registry: RegistryRepository,
    private readonly apiKeys: ApiKeyService,
  ) {}

  async list(actor: TokenPayload): Promise<ServiceResult<UserListItem[]>> {
    const role = actorRole(actor);
    if (!role || !can(role, "users:read")) return fail("forbidden");
    return ok(await this.repo.listUsers());
  }

  async invite(actor: TokenPayload, input: InviteUserInput): Promise<ServiceResult<UserListItem>> {
    const role = actorRole(actor);
    if (!role || !can(role, "users:write")) return fail("forbidden");

    if (!isAdminRole(input.adminRole)) return fail("invalid");
    if (!(await this.registry.roleExists(input.toolRole))) return fail("invalid");
    if (input.kind !== undefined && input.kind !== "human" && input.kind !== "service") {
      return fail("invalid");
    }
    if (await this.repo.findUserByEmail(input.email)) return fail("conflict");

    // Invited human users log in with an email code; they do not get a password
    // here. Service accounts never log in and exist only to own API keys.
    const created = await this.repo.createUser({
      email: input.email,
      passwordHash: null,
      adminRole: input.adminRole,
      toolRole: input.toolRole,
      kind: input.kind ?? "human",
      mustChangePassword: false,
    });
    return ok(toListItem(created));
  }

  async update(
    actor: TokenPayload,
    id: number,
    input: UpdateUserInput,
  ): Promise<ServiceResult<UserListItem>> {
    const role = actorRole(actor);
    if (!role || !can(role, "users:write")) return fail("forbidden");

    const target = await this.repo.findUserById(id);
    if (!target) return fail("not_found");

    if (input.adminRole !== undefined && !isAdminRole(input.adminRole)) return fail("invalid");
    if (input.toolRole !== undefined && !(await this.registry.roleExists(input.toolRole))) {
      return fail("invalid");
    }
    if (input.status !== undefined && input.status !== "active" && input.status !== "disabled") {
      return fail("invalid");
    }

    // Never strand the console without an owner. The check runs before the
    // write, and only when this change would actually remove the last one.
    const losesOwner =
      target.adminRole === "owner" &&
      target.status === "active" &&
      ((input.adminRole !== undefined && input.adminRole !== "owner") ||
        input.status === "disabled");
    if (losesOwner && (await this.repo.countActiveOwners()) <= 1) return fail("conflict");

    const updated = await this.repo.updateUser(id, input);
    if (!updated) return fail("not_found");
    if (input.status === "disabled") await this.apiKeys.invalidateForUser(id);
    return ok(toListItem(updated));
  }
}

function actorRole(actor: TokenPayload): AdminRole | null {
  return isAdminRole(actor.adminRole) ? actor.adminRole : null;
}

function toListItem(user: DomainUser): UserListItem {
  return {
    id: user.id,
    email: user.email,
    adminRole: user.adminRole,
    toolRole: user.toolRole,
    kind: user.kind,
    isDemo: user.isDemo,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
