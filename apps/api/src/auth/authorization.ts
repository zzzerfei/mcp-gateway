import type { AdminAction, AdminRole } from "@app/shared";
import { can, isAdminRole } from "@app/shared";
import {
  type CanActivate,
  type CustomDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { TokenPayload } from "./auth.service.ts";

export const REQUIRED_CAPABILITIES = "required_capabilities";

/**
 * Declares the capability (or any one of several) that a control-plane route
 * requires. The route still runs JwtGuard first: this decorator describes
 * authorization, never authentication.
 */
export const RequireCapability = (...actions: AdminAction[]): CustomDecorator<string> =>
  SetMetadata(REQUIRED_CAPABILITIES, actions);

/**
 * Reads the capability metadata and decides against the FRESH user attached by
 * JwtGuard (loaded from the database on every request). A route without
 * metadata is available to any authenticated user.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AdminAction[] | undefined>(
      REQUIRED_CAPABILITIES,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: TokenPayload }>();
    const user = req.user;
    // JwtGuard normally guarantees this; refusing here keeps the guard safe if
    // it is ever wired without its authentication partner.
    if (!user) throw new UnauthorizedException("未登录");
    const role: AdminRole | null = isAdminRole(user.adminRole) ? user.adminRole : null;
    if (!role) throw new ForbiddenException("无权限");
    if (required.some((action) => can(role, action))) return true;
    throw new ForbiddenException("无权限");
  }
}
