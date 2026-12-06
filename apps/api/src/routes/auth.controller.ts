import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AuthService, type TokenPayload } from "../auth/auth.service.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JWT_COOKIE, JwtGuard, REFRESH_COOKIE } from "../auth/guards.ts";
import type { ServiceResult } from "../common/errors.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type {
  ChangePasswordDto,
  CodeLoginDto,
  PasswordLoginDto,
  SendCodeDto,
} from "../schemas/auth.ts";

@ApiTags("Auth")
@Controller("api/auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  // Public by design: the demo credentials are meant to be shown on the login
  // page. DEMO_MODE=false makes this endpoint return only { enabled: false }.
  @Get("demo")
  demo(): { enabled: boolean; email?: string; password?: string } {
    if (!this.config.demoMode) return { enabled: false };
    return { enabled: true, email: "test@example.com", password: "test123456" };
  }

  @Post("send-code")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: "验证码已发送（测试模式下带 devCode）" })
  async sendCode(@Body() dto: SendCodeDto): Promise<unknown> {
    return this.auth.sendCode(dto.email);
  }

  @Post("login/code")
  @HttpCode(HttpStatus.OK)
  @ApiUnauthorizedResponse({ description: "验证码错误 / 过期 / 已使用" })
  async loginWithCode(@Body() dto: CodeLoginDto, @Res() res: Response): Promise<void> {
    await this.replyLogin(res, this.auth.loginWithCode(dto.email, dto.code));
  }

  @Post("login/password")
  @HttpCode(HttpStatus.OK)
  async loginWithPassword(@Body() dto: PasswordLoginDto, @Res() res: Response): Promise<void> {
    await this.replyLogin(res, this.auth.loginWithPassword(dto.email, dto.password));
  }

  private async replyLogin(
    res: Response,
    pending: Promise<
      ServiceResult<{
        user: {
          email: string;
          adminRole: string;
          toolRole: string;
          mustChangePassword: boolean;
          kind: "human" | "service";
          isDemo: boolean;
        };
        token: string;
        refreshToken: string;
      }>
    >,
  ): Promise<void> {
    const result = await pending;
    if (!result.ok) {
      res.status(HttpStatus.UNAUTHORIZED).json({ error: "登录失败", reason: result.reason });
      return;
    }
    this.setCookies(res, result.value.token, result.value.refreshToken);
    res.status(HttpStatus.OK).json({
      email: result.value.user.email,
      adminRole: result.value.user.adminRole,
      toolRole: result.value.user.toolRole,
      mustChangePassword: result.value.user.mustChangePassword,
      kind: result.value.user.kind,
      isDemo: result.value.user.isDemo,
    });
  }

  private setCookies(res: Response, token: string, refreshToken: string): void {
    const common = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
    };
    res.cookie(JWT_COOKIE, token, { ...common, maxAge: 2 * 60 * 60 * 1000 });
    res.cookie(REFRESH_COOKIE, refreshToken, { ...common, maxAge: 7 * 24 * 60 * 60 * 1000 });
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res() res: Response): Promise<void> {
    const token = parseCookie(req.headers.cookie)[REFRESH_COOKIE];
    const result = await this.auth.refresh(token ?? "");
    if (!result.ok) {
      res.status(HttpStatus.UNAUTHORIZED).json({ error: "刷新令牌无效" });
      return;
    }
    res.cookie(JWT_COOKIE, result.value.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 2 * 60 * 60 * 1000,
    });
    res.status(HttpStatus.OK).json({ ok: true });
  }

  @Post("change-password")
  @UseGuards(JwtGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: TokenPayload,
    @Body() dto: ChangePasswordDto,
    @Res() res: Response,
  ): Promise<void> {
    const changed = await this.auth.changePassword(user.sub, dto.currentPassword, dto.newPassword);
    if (!changed.ok) {
      const status = changed.reason === "forbidden" ? HttpStatus.FORBIDDEN : HttpStatus.BAD_REQUEST;
      res.status(status).json({ error: "修改密码失败", reason: changed.reason });
      return;
    }
    // The old token still carries mustChangePassword=true. Re-login with the
    // new password so the refreshed cookie reflects the cleared flag.
    const refreshed = await this.auth.loginWithPassword(user.email, dto.newPassword);
    if (!refreshed.ok) {
      res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: "重新签发令牌失败" });
      return;
    }
    this.setCookies(res, refreshed.value.token, refreshed.value.refreshToken);
    res.status(HttpStatus.OK).json({ ok: true });
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res() res: Response): Promise<void> {
    const cookies = parseCookie(req.headers.cookie);
    for (const name of [JWT_COOKIE, REFRESH_COOKIE]) {
      if (cookies[name]) await this.auth.revokeToken(cookies[name]);
    }
    res.clearCookie(JWT_COOKIE);
    res.clearCookie(REFRESH_COOKIE);
    res.status(HttpStatus.OK).json({ ok: true });
  }

  @Get("me")
  @UseGuards(JwtGuard)
  me(@CurrentUser() user: TokenPayload): TokenPayload {
    return user;
  }
}

function parseCookie(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key) out[key] = decodeURIComponent(rest.join("="));
  }
  return out;
}
