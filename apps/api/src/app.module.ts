import { Global, Module } from "@nestjs/common";
import { ApiKeyService } from "./auth/apikey.service.ts";
import { AuthService } from "./auth/auth.service.ts";
import { ApiKeyGuard, JwtGuard } from "./auth/guards.ts";
import { RbacService } from "./auth/rbac.service.ts";
import { CONFIG, loadConfig } from "./config.ts";
import { DatabaseModule } from "./db/database.module.ts";
import { ToolRegistryService } from "./gateway/registry.service.ts";
import { GatewayRouterService } from "./gateway/router.service.ts";
import { UpstreamManagerService } from "./gateway/upstream-manager.service.ts";
import { AuditService } from "./governance/audit.service.ts";
import { InMemoryGovernanceState } from "./governance/state.ts";
import { GOVERNANCE_STATE } from "./governance/tokens.ts";
import { AuditRepository } from "./repositories/audit-repository.ts";
import { HealthRepository } from "./repositories/health-repository.ts";
import { IdentityRepository } from "./repositories/identity-repository.ts";
import { RegistryRepository } from "./repositories/registry-repository.ts";
import { AdminController } from "./routes/admin.controller.ts";
import { AuthController } from "./routes/auth.controller.ts";
import { HealthController } from "./routes/health.controller.ts";
import { KeysController } from "./routes/keys.controller.ts";
import { McpController } from "./transport/mcp.controller.ts";

@Global()
@Module({
  providers: [{ provide: CONFIG, useValue: loadConfig() }],
  exports: [CONFIG],
})
class ConfigModule {}

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [HealthController, AuthController, KeysController, AdminController, McpController],
  providers: [
    IdentityRepository,
    RegistryRepository,
    AuditRepository,
    HealthRepository,
    AuthService,
    ApiKeyService,
    RbacService,
    ToolRegistryService,
    UpstreamManagerService,
    GatewayRouterService,
    AuditService,
    ApiKeyGuard,
    JwtGuard,
    { provide: GOVERNANCE_STATE, useClass: InMemoryGovernanceState },
  ],
  exports: [GOVERNANCE_STATE],
})
export class AppModule {}
