import { Inject, Injectable } from "@nestjs/common";
import { jwtVerify, SignJWT } from "jose";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type { DomainUser } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import {
  generateEmailCode,
  hashEmailCode,
  hashPassword,
  newSalt,
  safeEqual,
  sha256,
  verifyPassword,
} from "./crypto.ts";
import { sendEmailCode } from "./mailer.ts";

const CODE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const TOKEN_TTL = "2h";
const REFRESH_TTL = "7d";

export interface TokenPayload {
  sub: number;
  email: string;
  adminRole: string;
  toolRole: string;
  mustChangePassword: boolean;
  /** human accounts can log in; service accounts only hold API keys. */
  accountKind?: "human" | "service";
  /** The public demo account cannot change its password or mint credentials. */
  isDemo?: boolean;
  kind?: "access" | "refresh";
}

@Injectable()
export class AuthService {
  // A stateless JWT cannot be invalidated by clearing a cookie alone. The
  // denylist is process-local (same caveat as all phase-1 state) and entries
  // are swept lazily on verification.
  private readonly revokedTokens = new Map<string, number>();

  constructor(
    private readonly repo: IdentityRepository,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  private get secret(): Uint8Array {
    return new TextEncoder().encode(this.config.jwtSecret);
  }

  async signToken(user: DomainUser, kind: "access" | "refresh" = "access"): Promise<string> {
    return new SignJWT({
      email: user.email,
      adminRole: user.adminRole,
      toolRole: user.toolRole,
      mustChangePassword: user.mustChangePassword,
      accountKind: user.kind,
      isDemo: user.isDemo,
      kind,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(String(user.id))
      .setIssuedAt()
      .setExpirationTime(kind === "access" ? TOKEN_TTL : REFRESH_TTL)
      .sign(this.secret);
  }

  /** Called on logout: the token stays cryptographically valid but is refused. */
  async revokeToken(token: string): Promise<void> {
    const payload = await this.verifyToken(token, true);
    if (!payload) return;
    const now = Date.now();
    for (const [hash, expiresAt] of this.revokedTokens)
      if (expiresAt <= now) this.revokedTokens.delete(hash);
    this.revokedTokens.set(sha256(token), now + 8 * 24 * 60 * 60 * 1000);
  }

  async verifyToken(token: string, includeRefresh = false): Promise<TokenPayload | null> {
    if (this.revokedTokens.has(sha256(token))) return null;
    try {
      const { payload } = await jwtVerify(token, this.secret);
      if (typeof payload.sub !== "string") return null;
      if (payload.kind === "refresh" && !includeRefresh) return null;
      return {
        sub: Number(payload.sub),
        email: String(payload.email),
        adminRole: String(payload.adminRole),
        toolRole: String(payload.toolRole),
        mustChangePassword: payload.mustChangePassword === true,
        accountKind: payload.accountKind === "service" ? "service" : "human",
        isDemo: payload.isDemo === true,
        kind: payload.kind === "refresh" ? "refresh" : "access",
      };
    } catch {
      return null;
    }
  }

  async sendCode(email: string): Promise<ServiceResult<{ devCode?: string }>> {
    const code = generateEmailCode();
    await this.repo.insertEmailCode(email, hashEmailCode(code), Date.now() + CODE_TTL_MS);
    if (this.config.testModeEmailCode) return ok({ devCode: code });
    // No distinction in the response whether the mailbox exists; only a known
    // human address receives a message. Service accounts cannot log in.
    const user = await this.repo.findUserByEmail(email);
    if (user && user.kind !== "service") await sendEmailCode(this.config, email, code);
    return ok({});
  }

  async loginWithCode(
    email: string,
    code: string,
  ): Promise<ServiceResult<{ user: DomainUser; token: string; refreshToken: string }>> {
    const stored = await this.repo.latestEmailCode(email);
    if (!stored || stored.used) return fail("invalid");
    if (stored.expiresAt <= Date.now()) return fail("expired");
    if (stored.attempts >= MAX_ATTEMPTS) return fail("rate_limited");
    if (!safeEqual(hashEmailCode(code), stored.codeHash)) {
      await this.repo.incEmailCodeAttempts(stored.id);
      return fail("invalid");
    }
    await this.repo.markEmailCodeUsed(stored.id);
    const user = await this.repo.findUserByEmail(email);
    if (!user || user.status !== "active" || user.kind === "service") return fail("not_found");
    return ok({
      user,
      token: await this.signToken(user),
      refreshToken: await this.signToken(user, "refresh"),
    });
  }

  async loginWithPassword(
    email: string,
    password: string,
  ): Promise<ServiceResult<{ user: DomainUser; token: string; refreshToken: string }>> {
    const user = await this.repo.findUserByEmail(email);
    if (!user || user.kind === "service" || !user.passwordHash || user.status !== "active") {
      return fail("not_found");
    }
    const stored = user.passwordHash.split(":");
    if (stored.length !== 3) return fail("invalid");
    const [iterations, salt, hash] = stored;
    if (!verifyPassword(password, salt, hash, Number(iterations))) return fail("invalid");
    return ok({
      user,
      token: await this.signToken(user),
      refreshToken: await this.signToken(user, "refresh"),
    });
  }

  async changePassword(
    userId: number,
    current: string,
    next: string,
  ): Promise<ServiceResult<boolean>> {
    const user = await this.repo.findUserById(userId);
    if (!user || !user.passwordHash) return fail("not_found");
    // The shared demo account is intentionally read-only; a visitor changing
    // its password would lock everyone else out.
    if (user.isDemo) return fail("forbidden");
    const [iterations, salt, hash] = user.passwordHash.split(":");
    if (!verifyPassword(current, salt, hash, Number(iterations))) return fail("invalid");
    if (next.length < 10) return fail("invalid");
    const newSalt = freshSalt();
    await this.repo.updatePassword(
      userId,
      `${120000}:${newSalt}:${hashPassword(next, newSalt)}`,
      false,
    );
    return ok(true);
  }

  async refresh(refreshToken: string): Promise<ServiceResult<{ token: string }>> {
    const payload = await this.verifyToken(refreshToken);
    if (!payload || payload.kind !== "refresh") return fail("invalid");
    const user = await this.repo.findUserById(payload.sub);
    if (!user || user.status !== "active" || user.kind === "service") return fail("not_found");
    return ok({ token: await this.signToken(user) });
  }
}

function freshSalt(): string {
  return newSalt();
}
