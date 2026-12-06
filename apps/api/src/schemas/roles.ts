import { z } from "zod";
import { createZodDto } from "./zod-dto.ts";

export const CreateRoleSchema = z.object({
  name: z.string().min(2).max(32).describe("角色名，小写字母开头"),
  description: z.string().max(200).optional(),
});

export class CreateRoleDto extends createZodDto(CreateRoleSchema) {}
