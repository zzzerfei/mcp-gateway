import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

// The same document generator runs in production and in the contract test, so
// /openapi.json cannot drift away from what the app actually serves.
export function configureSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("MCP 工具治理网关 API")
      .setDescription("数据面 Bearer API Key / 控制面 httpOnly JWT，Schema 即契约")
      .setVersion("1.0.0")
      .addTag("Health")
      .addTag("Auth")
      .addTag("Keys")
      .addTag("Admin")
      .build(),
  );
  SwaggerModule.setup("docs", app, document, { jsonDocumentUrl: "/openapi.json" });
}
