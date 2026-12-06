import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  PreconditionFailedException,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import type { Caller } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { ApiKeyService } from "./apikey.service.ts";
import { AuthService, type TokenPayload } from "./auth.service.ts";

export const JWT_COOKIE = "mgw_jwt";
export const REFRESH_COOKIE = "mgw_refresh";

// Cross-channel use of credentials is specifically rejected: an API key can
// never reach /api/* and a JWT can never reach /mcp. The guards do not consult
// each other's storage, so there is no accidental fallback path.
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { caller?: Caller }>();
    const header = req.headers.authorization ?? "";
    if (!header.startsWith("Bearer ")) throw new UnauthorizedException("Unauthorized");
    const caller = await this.keys.verify(header.slice(7).trim());
    if (!caller) throw new UnauthorizedException("Unauthorized");
    req.caller = caller;
    return true;
  }
}

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly identity: IdentityRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: TokenPayload }>();
    const token = parseCookies(req.headers.cookie)[JWT_COOKIE];
    if (!token) throw new UnauthorizedException("未登录");
    const payload = await this.auth.verifyToken(token);
    if (!payload || payload.kind === "refresh") throw new UnauthorizedException("令牌无效");

    // Authorization never trusts the role baked into the JWT. Roles change and
    // users get disabled; the next request must see that immediately, so the
    // fresh user row is the only source of adminRole/toolRole/status.
    const user = await this.identity.findUserById(payload.sub);
    if (!user || user.status !== "active") throw new UnauthorizedException("令牌无效");

    const fresh: TokenPayload = {
      sub: user.id,
      email: user.email,
      adminRole: user.adminRole,
      toolRole: user.toolRole,
      mustChangePassword: user.mustChangePassword,
      accountKind: user.kind,
      isDemo: user.isDemo,
      kind: "access",
    };
    // The bootstrap owner must set a real password before using the console.
    if (fresh.mustChangePassword && !isPasswordChangePath(req.path)) {
      throw new PreconditionFailedException("首次登录请先修改密码");
    }
    req.user = fresh;
    return true;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key) out[key] = decodeURIComponent(rest.join("="));
  }
  return out;
}

function isPasswordChangePath(path: string): boolean {
  return (
    path === "/api/auth/change-password" || path === "/api/auth/logout" || path === "/api/auth/me"
  );
}
