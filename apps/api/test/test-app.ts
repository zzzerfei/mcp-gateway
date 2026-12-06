import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import express from "express";
import { AppModule } from "../src/app.module.ts";
import { CONFIG, loadConfig, type AppConfig } from "../src/config.ts";
import { ZodValidationPipe } from "../src/schemas/zod-dto.ts";
import { configureSwagger } from "../src/swagger.ts";

export interface TestApp {
  app: INestApplication;
  close: () => Promise<void>;
}

// Same bootstrap as main.ts, minus Swagger UI and listening on a port. Using
// the real AppModule keeps guards, pipes and the registry cold-start in the
// path — only the HTTP transport is replaced by Supertest.
//
// `configOverrides` exists for settings that must not touch the checkout
// (`BACKUP_DIR`): the dump test writes to an OS temp directory instead.
export async function createTestApp(configOverrides: Partial<AppConfig> = {}): Promise<TestApp> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (Object.keys(configOverrides).length > 0) {
    builder.overrideProvider(CONFIG).useValue({ ...loadConfig(), ...configOverrides });
  }
  const module = await builder.compile();
  const app = module.createNestApplication({ bodyParser: false });
  app.getHttpAdapter().getInstance().use("/api", express.json());
  app.useGlobalPipes(new ZodValidationPipe());
  configureSwagger(app);
  await app.init();
  return { app, close: () => app.close() };
}

export function cookieHeader(response: { headers: Record<string, unknown> }): string[] {
  const raw = response.headers["set-cookie"];
  if (Array.isArray(raw)) return raw.map((value) => String(value).split(";")[0]);
  return raw ? [String(raw).split(";")[0]] : [];
}
