import { type ArgumentMetadata, BadRequestException, type PipeTransform } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import type { z } from "zod";

// One Zod definition produces validation, the TS type and the Swagger DTO.
// Swagger metadata is derived from the schema, so adding a field cannot leave
// the documented contract behind the validated one.
type ZodSchema = z.ZodType;

interface SchemaDef {
  type: string;
  innerType?: ZodSchema;
  element?: ZodSchema;
  value?: unknown;
}

function defOf(schema: ZodSchema): SchemaDef {
  return (schema as unknown as { def: SchemaDef }).def;
}

function unwrap(schema: ZodSchema): { inner: ZodSchema; optional: boolean; nullable: boolean } {
  let current = schema;
  let optional = false;
  let nullable = false;
  while (["optional", "nullable", "default", "nonoptional"].includes(defOf(current).type)) {
    const def = defOf(current);
    if (def.type === "nullable") nullable = true;
    else optional = true;
    if (!def.innerType) break;
    current = def.innerType;
  }
  return { inner: current, optional, nullable };
}

function swaggerType(schema: ZodSchema): Record<string, unknown> {
  const type = defOf(schema).type;
  if (type === "string") return { type: "string" };
  if (type === "number") return { type: "number" };
  if (type === "boolean") return { type: "boolean" };
  if (type === "enum")
    return { type: "string", enum: (schema as unknown as { options: string[] }).options };
  if (type === "literal") return { enum: [defOf(schema).value] };
  if (type === "array")
    return { type: "array", items: swaggerType(defOf(schema).element as ZodSchema) };
  if (type === "object") return { type: "object" };
  return { type: "string" };
}

export function createZodDto<T extends z.ZodType>(schema: T): new () => z.output<T> {
  class Dto {
    static readonly schema = schema;
  }
  if (defOf(schema).type === "object") {
    const shape = (schema as unknown as { shape: Record<string, ZodSchema> }).shape;
    for (const [key, field] of Object.entries(shape)) {
      const { inner, optional, nullable } = unwrap(field);
      ApiProperty({
        ...swaggerType(inner),
        required: !optional,
        nullable,
        description: field.description,
      })(Dto.prototype, key);
    }
  }
  return Dto as unknown as new () => z.output<T>;
}

/** Global validation pipe: schemas are the boundary, controllers see clean data. */
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const metatype = metadata.metatype as
      | ((new () => unknown) & { schema?: z.ZodType })
      | undefined;
    const schema = metatype?.schema;
    if (!schema) return value;
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] ??= issue.message;
    }
    throw new BadRequestException({ error: "请求参数校验失败", fields });
  }
}
