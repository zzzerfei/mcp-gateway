import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import express from "express";
import { AppModule } from "./app.module.ts";
import { loadConfig } from "./config.ts";
import { ZodValidationPipe } from "./schemas/zod-dto.ts";
import { configureSwagger } from "./swagger.ts";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  // bodyParser is disabled globally so /mcp receives the raw stream. Only the
  // REST control plane gets JSON parsing; a parser on /mcp would consume the
  // bytes before the JSON-RPC dispatcher sees them.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.getHttpAdapter().getInstance().use("/api", express.json());
  app.useGlobalPipes(new ZodValidationPipe());
  app.enableShutdownHooks();

  configureSwagger(app);

  await app.listen(config.port);
  console.log(`[api] listening on :${config.port} (docs at /docs)`);
}

void bootstrap();
