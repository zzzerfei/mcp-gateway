import { Global, Module } from "@nestjs/common";
import { ApiKeyService } from "./auth/apikey.service.ts";
import { AuthService } from "./auth/auth.service.ts";
import { RolesGuard } from "./auth/authorization.ts";
import { ApiKeyGuard, JwtGuard } from "./auth/guards.ts";
import { RbacService } from "./auth/rbac.service.ts";
import { RoleService } from "./auth/role.service.ts";
import { UserService } from "./auth/user.service.ts";
import { CONFIG, loadConfig } from "./config.ts";
import { DatabaseModule } from "./db/database.module.ts";
import { ToolRegistryService } from "./gateway/registry.service.ts";
import { GatewayRouterService } from "./gateway/router.service.ts";
import { UpstreamAdminService } from "./gateway/upstream-admin.service.ts";
import { UpstreamClientService } from "./gateway/upstream-client.service.ts";
import { UpstreamManagerService } from "./gateway/upstream-manager.service.ts";
import { AuditQueryService } from "./governance/audit-query.service.ts";
import { AuditService } from "./governance/audit.service.ts";
import { AuditController } from "./routes/audit.controller.ts";
import { BackupService } from "./governance/backup.service.ts";
import { BackupsController } from "./routes/backups.controller.ts";
import { BreakerController } from "./routes/breaker.controller.ts";
import { ChangeLogService } from "./governance/change-log.service.ts";
import { PermissionController } from "./routes/permission.controller.ts";
import { PermissionService } from "./governance/permission.service.ts";
import { SettingsController } from "./routes/settings.controller.ts";
import { SettingsService } from "./governance/settings.service.ts";
import { StatsController } from "./routes/stats.controller.ts";
import { StatisticsService } from "./governance/statistics.service.ts";
import { BreakerEventsService } from "./governance/breaker-events.service.ts";
import { BreakerService } from "./governance/breaker.service.ts";
import { MetricsService } from "./governance/metrics.service.ts";
import { RateLimitService } from "./governance/ratelimit.service.ts";
import { InMemoryGovernanceState } from "./governance/state.ts";
import { GOVERNANCE_STATE } from "./governance/tokens.ts";
import { AuditRepository } from "./repositories/audit-repository.ts";
import { BackupRepository } from "./repositories/backup-repository.ts";
import { GovernanceRepository } from "./repositories/governance-repository.ts";
import { HealthRepository } from "./repositories/health-repository.ts";
import { IdentityRepository } from "./repositories/identity-repository.ts";
import { RegistryRepository } from "./repositories/registry-repository.ts";
import { AdminController } from "./routes/admin.controller.ts";
import { AuthController } from "./routes/auth.controller.ts";
import { HealthController } from "./routes/health.controller.ts";
import { KeysController } from "./routes/keys.controller.ts";
import { UsersController } from "./routes/users.controller.ts";
import { McpController } from "./transport/mcp.controller.ts";

@Global()
@Module({
  providers: [{ provide: CONFIG, useValue: loadConfig() }],
  exports: [CONFIG],
})
class ConfigModule {}

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [
    HealthController,
    AuthController,
    KeysController,
    UsersController,
    AdminController,
    PermissionController,
    AuditController,
    BreakerController,
    BackupsController,
    StatsController,
    SettingsController,
    McpController,
  ],
  providers: [
    IdentityRepository,
    RegistryRepository,
    AuditRepository,
    GovernanceRepository,
    BackupRepository,
    HealthRepository,
    AuthService,
    ApiKeyService,
    RbacService,
    UserService,
    RoleService,
    ToolRegistryService,
    UpstreamClientService,
    UpstreamManagerService,
    UpstreamAdminService,
    GatewayRouterService,
    AuditService,
    AuditQueryService,
    ChangeLogService,
    PermissionService,
    StatisticsService,
    SettingsService,
    RateLimitService,
    BreakerService,
    BreakerEventsService,
    BackupService,
    MetricsService,
    ApiKeyGuard,
    JwtGuard,
    RolesGuard,
    { provide: GOVERNANCE_STATE, useClass: InMemoryGovernanceState },
  ],
  exports: [GOVERNANCE_STATE],
})
export class AppModule {}
