import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type { Caller } from "../domain.ts";
import type { TokenPayload } from "./auth.service.ts";

export const CurrentCaller = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Caller | undefined =>
    context.switchToHttp().getRequest<Request & { caller?: Caller }>().caller,
);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TokenPayload | undefined =>
    context.switchToHttp().getRequest<Request & { user?: TokenPayload }>().user,
);
