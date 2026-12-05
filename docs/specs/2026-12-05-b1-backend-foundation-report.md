# B1 完成报告 · 后端地基

- 日期：2026-12-05
- Feature 分支：`feature/mcp-gateway-rebuild`（worktree：`worktree/feature-mcp-gateway-rebuild`）
- 范围：spec「工单」批次 1（S1–S5），纯后端，无线框图/高保真图
- 状态：后端地基完成，后端测试全绿；`pnpm test:all` 在**未改动的 `apps/web`** 上失败（详见 §6）

## 1. 结果摘要

| 检查项 | 结果 |
| --- | --- |
| `pnpm --filter @app/api typecheck` | 通过 |
| `pnpm --filter @app/api build` | 通过 |
| `pnpm --filter @app/api test`（56 断言） | **14 文件 / 56 用例全绿** |
| `pnpm --filter @app/api test:unit` | 5 文件 / 23 用例全绿 |
| `pnpm --filter @app/api test:service` | 6 文件 / 22 用例全绿 |
| `pnpm --filter @app/api test:api` | 3 文件 / 11 用例全绿 |
| `pnpm lint` | 退出码 0（22 条 warning，均为测试里的 non-null assertion，不阻断） |
| `pnpm test:all` | **失败**：卡在 `apps/web` typecheck（预存问题，与本批无关） |
| Docker daemon | **不可用**（socket 不存在）；改用一次性本地 Postgres 集群，真实独立库 |

## 2. 跑过的 skill

1. `project-guide`（含 `backend-architecture.md`、`testing.md`、`code-standards.md`）
2. `tdd` —— 全程红→绿：先写失败断言，再实现；内循环跑单文件
3. `backend-slice` —— 采用其「四层顺序 + ServiceResult + Zod 同源 + 分层准入检查」纪律；
   Workers/D1 专属步骤（`db:migrate:local`、`createRoute`、真实 D1 测试）按 ADR 0003/0004 与 spec 跳过

`backend-slice` 与 spec 冲突的部分，以 spec/ADR 为准：

| skill 步骤 | 本批做法 | 依据 |
| --- | --- | --- |
| `db:migrate:local`（wrangler D1） | `drizzle-kit generate` + `db:migrate`（Node + pg migrator） | spec 实现决策 3 / ADR 0003 §5.4 |
| `createRoute` + Hono | NestJS Controller + Swagger 装饰器 | ADR 0003 §2 |
| 路由测试跑真实 D1 | Supertest + 一次性独立 Postgres（非开发库） | spec 测试决策 / grilling 后范围决策 |
| `@app/shared` 先加线上类型 | 本批无跨端共享类型，未新增 | `packages/shared` 准入规则 |

## 3. 动了哪些层

```
apps/api/
  src/
    main.ts / app.module.ts / swagger.ts        装配 + 全局管道 + OpenAPI
    config.ts                                  env 配置与校验
    common/{errors,safe-message,event-loop,logger}.ts
    db/{schema.ts,database.module.ts,migrate.ts}  Postgres 表定义（唯一真源）/ 连接池 / migrator
    domain.ts                                  领域对象与 Caller（不返回 DB 行）
    repositories/{identity,registry,audit,health}-repository.ts   唯一访问 DB 的层
    schemas/{zod-dto,auth,keys,admin,mcp}.ts    Zod 契约 → 校验 / 类型 / Swagger DTO
    services → auth/{rbac-core,rbac.service,apikey.service,auth.service,crypto,guards,decorators,mailer}.ts
    gateway/{registry,router,upstream-manager,ssrf}.ts
    governance/{state,tokens,audit.service,redact}.ts
    transport/{mcp.controller,raw-body}.ts
    routes/{health,auth,keys,admin}.controller.ts
    seed.ts                                    bootstrap owner + 角色/规则/设置 + mock 上游
  migrations/0000_fast_randall.sql              drizzle-kit 从 schema.ts 生成
  scripts/mock-mcp-server.ts                    mock HTTP MCP 上游（BOT-1～4 前置）
  test/                                         14 个测试文件 + 一次性 Postgres setup
docs/legacy/workers/                           wrangler 配置 / D1 migration / Workers 入口归档
biome.json                                     NestJS 参数装饰器解析配置（见 §5）
package.json / apps/api/package.json / pnpm-lock.yaml   依赖与命令切换
```

分层约束已守住：
- `services/`（`auth/`、`gateway/`、`governance/` 的业务类）不 import `Response` / 状态码 / Express 类型；
- `repositories/` 只做查询与领域对象映射，"没找到"返回 `null`；
- `schemas/` 不碰 HTTP/SQL；
- `db/schema.ts` 不碰 HTTP/业务规则，migration 由它生成；
- 所有进程内状态（会话/令牌桶/熔断/并发槽）只经 `GovernanceState` 接口访问。

## 4. 验收标准覆盖（B1 应验的 AC）

| AC | 覆盖位置 | 断言要点 |
| --- | --- | --- |
| AC-1 | `test/mcp-api.test.ts` | initialize 返回 `Mcp-Session-Id` + `MCP-Protocol-Version: 2025-06-18`；非法 Origin 403 |
| AC-2 | `test/mcp-api.test.ts` | admin 建会话后 restricted Key 复用同一 session，`tools/list` 仍按原 caller |
| AC-6 | `src/auth/rbac-core.test.ts`、`test/rbac-service.test.ts` | 通配符/首条命中/默认拒绝/deny 前置 |
| AC-7 | `test/router-service.test.ts` | observe 下越权调用照常到上游且产生 `rbac_would_forbid` 审计；enforce 下 FORBIDDEN 且不调用上游/不消耗令牌 |
| AC-8 | `test/rbac-service.test.ts` | 规则版本 bump 与 registryVersion 变化均使 allowedSet 缓存失效 |
| AC-9 | `src/auth/rbac-core.test.ts` | 长度 >200 / 嵌套量词在编译前抛错 |
| AC-10 | `test/auth-service.test.ts`、`test/auth-api.test.ts` | 错误码/正确码/过期/复用；httpOnly Cookie |
| AC-11 | `test/apikey-service.test.ts` | 明文只签发一次、list 无哈希、吊销即时、宽限期轮换 |
| AC-12 | `src/auth/rbac-core.test.ts`、`test/mcp-api.test.ts` | list/call 共用 `buildAllowedSet`，预览不污染线上 |
| AC-14 | `src/gateway/ssrf.test.ts` | 私网/回环/元数据/IPv4-mapped/IPv6 拒绝；DNS 后按 IP 校验；allowlist |
| AC-15 | `test/audit-service.test.ts` | 单事务攒批；写盘失败落 JSONL；重启回放并删文件 |
| AC-16 | `src/governance/redact.test.ts`、`test/audit-service.test.ts` | 手机号/邮箱/身份证/银行卡掩码 + `redacted` 标记 |
| AC-18 | `test/auth-api.test.ts`、`test/mcp-api.test.ts` | API Key 进不了 `/api/*`，JWT 进不了 `/mcp` |
| AC-19 | `test/auth-api.test.ts`、`test/health-503.test.ts` | 库可查 200 / 不可查 503；`/api/metrics` 含事件循环 p99 |

BOT-1～BOT-4 的前置数据与 seed 已提供（bootstrap owner、restricted 用户、4 角色规则、7 项设置、
3 个 mock 上游与 6 个工具快照、2 个 demo Key）；BOT 本体验证属 B4。

## 5. 偏离 spec / 环境适配及原因

1. **时间列用 `BIGINT` 而非 `INTEGER`**（重要）。spec 写「时间统一 epoch ms INTEGER」；
   Postgres `INTEGER` 是 32 位（上限 2147483647），装不下毫秒时间戳（当前约 1.79e12）。
   改为 `bigint(name, { mode: "number" })`，**保留 epoch-ms 语义**，migration 已重新生成
   （`0000_fast_randall.sql`）。属运行时适配，非接缝变更。
2. **测试库不是 Docker Postgres**。Docker daemon 不可用：`failed to connect to the docker API at
   unix:///Users/zerfei/.docker/run/docker.sock ... no such file or directory`。
   用 `initdb`/`pg_ctl`（本机 Homebrew Postgres 16.13）在 `os.tmpdir()` 起**一次性独立集群**：
   随机端口、独立 socket 目录、每次 `vitest run` 新建并在 teardown 删除，**不碰开发库**。
   测试跑的是真实 Postgres，不是 mock；与「独立、不复用开发库」的纪律一致。
3. **`backend-slice` 的 Workers/D1 步骤按 spec/ADR 跳过**（见 §2 表格）。
4. **根 `package.json` 命令调整**：`deploy:*` / `db:migrate:staging|production` / `logs:*` / `versions:*` /
   `rollback:*` 等 wrangler 命令移除，改为 `db:generate` / `db:migrate` / `db:seed`；
   `test:all` 暂时不含 `e2e:regression`（其 globalSetup 仍启动 wrangler 栈，待 B4 改造成新栈后恢复）。
5. **`biome.json` 三处调整**：`javascript.parser.unsafeParameterDecoratorsEnabled = true`（NestJS 参数装饰器）；
   `organizeImports = "off"` 与 `style.useImportType = "off"`（否则 `pnpm lint:fix` 会把 DI 类的
   `import` 改成 `import type`，NestJS 运行时解析依赖失败——本批踩到并已修复）。
6. **测试专用路由未保留**：模板 `routes/test-support.ts` 服务于 wrangler/D1 的 E2E 重置，
   本批用一次性 Postgres + seed 取代，相关文件已归档到 `docs/legacy/workers/test/`。

## 6. `pnpm test:all` 失败输出（原文）

`lint` / `tokens:check` 通过后，在 `apps/web` typecheck 失败；`apps/api` 自身 typecheck 显示 Done：

```
> mcp-gateway@ typecheck /.../worktree/feature-mcp-gateway-rebuild
> tsc --noEmit && pnpm -r typecheck

Scope: 3 of 4 workspace projects
packages/shared typecheck$ tsc --noEmit
packages/shared typecheck: Done
apps/web typecheck$ tsc --noEmit
apps/api typecheck$ tsc --noEmit
apps/api typecheck: Done
apps/web typecheck: src/main.tsx(6,27): error TS2307: Cannot find module './routeTree.gen.ts' or its corresponding type declarations.
apps/web typecheck: src/routes/index.tsx(7,38): error TS2345: Argument of type '"/"' is not assignable to parameter of type 'undefined'.
apps/web typecheck: Failed
/.../apps/web:
 ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL  @app/web@0.0.0 typecheck: `tsc --noEmit`
Exit status 2
 ELIFECYCLE  Command failed with exit code 2.
```

`routeTree.gen.ts` 由 TanStack Router 插件在 dev/build 时生成，当前检出未生成；`apps/web` 在本批
**一行未改**。这是模板预存状态，留给 B3/B4 前端切片处理。

## 7. 后端全量测试输出（原文）

```
> @app/api@0.0.0 test /.../apps/api
> vitest run

 RUN  v4.1.10 /.../apps/api

 ✓ test/apikey-service.test.ts (4 tests) 21ms
 ✓ test/rbac-service.test.ts (6 tests) 19ms
 ✓ test/router-service.test.ts (2 tests) 8ms
 ✓ src/gateway/ssrf.test.ts (6 tests) 14ms
 ✓ test/auth-service.test.ts (3 tests) 117ms
 ✓ test/health-503.test.ts (1 test) 107ms
 ✓ test/governance-state.test.ts (4 tests) 7ms
 ✓ src/auth/rbac-core.test.ts (7 tests) 3ms
 ✓ src/auth/crypto.test.ts (6 tests) 6ms
 ✓ src/governance/redact.test.ts (3 tests) 2ms
 ✓ src/common/safe-message.test.ts (1 test) 2ms
stdout | test/auth-api.test.ts
[seed] owner=owner@example.com; roles=4; upstreams=3
stdout | test/mcp-api.test.ts
[seed] demo API keys (plaintext shown once):
  owner@example.com: mgw_live_JBkiVKav2pad5-h_ht6FUFWiMJzbF8HZ
  restricted@example.com: mgw_live_AwOomjOkgGWvv4tgFyCv_Dl9MFtw3wyg
[seed] owner=owner@example.com; roles=4; upstreams=3
 ✓ test/mcp-api.test.ts (5 tests) 130ms
stderr | test/audit-service.test.ts > ... > 写盘失败时 append 到 JSONL，不丢失条目
{"ts":1796443744006,"level":"error","message":"audit flush failed, appended to JSONL","count":2,"error":"Error: db down"}
stdout | test/audit-service.test.ts > ... > 重启后回放 JSONL 条目并删除文件
{"ts":1796443744007,"level":"info","message":"audit JSONL replayed","count":2}
 ✓ test/audit-service.test.ts (3 tests) 5ms
 ✓ test/auth-api.test.ts (5 tests) 191ms

 Test Files  14 passed (14)
      Tests  56 passed (56)
   Start at  12:09:01
   Duration  2.42s (transform 758ms, setup 0ms, import 7.60s, tests 631ms, environment 1ms)
```

（seed 打印的 demo Key 为一次性本地测试库中的临时明文，用完即随集群销毁。）

## 8. 交接物清单

1. 可运行 NestJS API：`main.ts` / `app.module.ts` / `swagger.ts`，`/docs` 与 `/openapi.json`，
   `/api/health`、`/api/metrics`、`/api/auth/*`、`/api/keys`、`/api/tools`、`/api/rbac/preview`、
   `/api/upstreams`、`POST|GET|DELETE /mcp`。
2. Postgres schema（13 张表）+ `migrations/0000_fast_randall.sql` + `db:generate`/`db:migrate`。
3. seed：`db:seed`（bootstrap owner、内置角色/规则/设置、mock 上游与工具快照、2 个 demo Key）；
   `mock:upstream` 启动 mock HTTP MCP Server。
4. `GovernanceState` 接口 + 进程内 Map 实现（会话/令牌桶/三态熔断/并发槽，含 `GOVERNANCE_STATE` 注入令牌）。
5. 双通道鉴权：邮箱验证码/密码登录、JWT httpOnly Cookie、刷新令牌与登出 denylist、
   首次登录强制改密、`ApiKeyGuard` / `JwtGuard` 交叉凭据 401。
6. RBAC（通配符预编译、首条命中、默认拒绝、deny 前置、ReDoS 防护、双版本缓存、observe、预览）与
   API Key（签发/verify/吊销/轮换，60s 双缓存，明文只返回一次）。
7. 注册表与上游（命名空间聚合、快照/覆写、版本 bump、`listFor`）、SSRF、HTTP 上游池探活/退避/自动下线。
8. MCP 传输（手写 JSON-RPC、会话固定 caller、SSE 心跳、list_changed 广播、Origin/Host 校验、原始 body 流）。
9. 后端测试套件 14 文件 / 56 用例，含一次性独立 Postgres setup。
10. Workers 资产归档在 `docs/legacy/workers/`（未删除）。

未做（按 spec 不在 B1 范围）：治理链深化的令牌桶覆写/熔断事件落库/并发覆写（B2）、
管理面完整 REST（B2）、前端与设计系统（B3 之后）、Docker Compose 部署（B5）、e2e:bot 实跑（B4）。
