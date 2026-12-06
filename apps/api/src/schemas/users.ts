import { z } from "zod";
import { createZodDto } from "./zod-dto.ts";

export const CreateUserSchema = z.object({
  email: z.email().describe("登录邮箱"),
  adminRole: z.enum(["owner", "admin", "viewer"]).describe("控制面角色"),
  toolRole: z.string().min(1).describe("数据面默认角色"),
  kind: z.enum(["human", "service"]).optional().describe("human 可登录；service 只能持 Key"),
});

export const UpdateUserSchema = z.object({
  adminRole: z.enum(["owner", "admin", "viewer"]).optional(),
  toolRole: z.string().min(1).optional(),
  status: z.enum(["active", "disabled"]).optional(),
});

export class CreateUserDto extends createZodDto(CreateUserSchema) {}
export class UpdateUserDto extends createZodDto(UpdateUserSchema) {}
