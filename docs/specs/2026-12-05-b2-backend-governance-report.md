# B2 完成报告 · 后端治理与管理面

- 日期：2026-12-05
- Feature 分支：`feature/mcp-gateway-rebuild`（worktree：`worktree/feature-mcp-gateway-rebuild`）
- 基线：B1 提交 `32149b4`（56 测试）
- 范围：spec「工单」批次 2（S6–S8），纯后端；无线框图/高保真图

## 1. 结果摘要

| 检查项 | 结果 |
| --- | --- |
| `pnpm --filter @app/api test` | **18 文件 / 80 用例全绿**（B1 的 56 + 本批 24） |
| `pnpm --filter @app/api test:service` | 9 文件 / 41 用例全绿 |
| `pnpm --filter @app/api test:api` | 4 文件 / 16 用例全绿 |
| `pnpm --filter @app/api typecheck` | 通过 |
| `pnpm --filter @app/api build` | 通过 |
| `pnpm lint` | 退出码 0（26 条 warning，均为测试里的 non-null assertion，不阻断） |
| `pnpm test:all` | **失败**：仍卡在未改动的 `apps/web` typecheck（与 B1 相同，见 §6） |
| Docker daemon | 仍不可用；沿用 B1 的一次性本地 Postgres 集群（真实独立库） |

本批新增 4 个测试文件 / 24 个用例：
`governance-deep.test.ts`(6)、`governance-services.test.ts`(7)、`router-chain.test.ts`(6)、`admin-api.test.ts`(5)。

## 2. 跑过的 skill

1. `project-guide`（含 `backend-architecture.md`、`testing.md`、`code-standards.md`）
2. `tdd` —— 新增切片先写失败断言再实现（state 深化 / 治理服务 / 管理 REST 均走过红→绿）
3. `backend-slice` —— 沿用「四层顺序 + ServiceResult + Zod 同源 + 分层准入检查」纪律；
   Workers/D1 专属步骤仍按 spec/ADR 跳过（同 B1 报告 §2）

## 3. 动了哪些层

```
apps/api/src/
  governance/
    state.ts              仅改内部实现：桶 sweep、熔断窗口/单探针/客户端错误跳过、并发队列上限
    ratelimit.service.ts      新增：工具级 rateQpm 覆写、retryAfterMs
    breaker.service.ts        新增：三态封装 + 迁移事件
    breaker-events.service.ts 新增：迁移事件落库
    metrics.service.ts        新增：有界样本 + 真 p95（非 AVG）
    audit.service.ts          （B1，接线到治理链）
    change-log.service.ts     新增：before/after/diff 留痕
    permission.service.ts     新增：矩阵 / dryRun 预览 / 影响面量化 / 回滚
    statistics.service.ts     新增：overview + timeseries（补零桶）
    settings.service.ts       新增：白名单 + 热生效
  repositories/
    governance-repository.ts  新增：breaker_events / change_logs 读写
    registry-repository.ts    增：listRoles / roleRulesWithMeta / 规则事务保存
    audit-repository.ts       增：recent / toolCallsSince（只取聚合列，不取 argsFull）
    identity-repository.ts    增：countActiveKeysByToolRole
  gateway/router.service.ts   六步治理链深化：覆写限流、熔断事件、UPSTREAM_BUSY 审计、统一 metrics
  routes/
    permission.controller.ts  新增：矩阵 / 角色 / 规则 / preview / rollback
    audit.controller.ts       新增：audit / changes / breaker-events
    stats.controller.ts       新增：overview / timeseries
    settings.controller.ts    新增：settings 白名单写入
    admin.controller.ts       增：上游下线 + list_changed 广播 + 变更留痕
    keys.controller.ts        增：签发/吊销/轮换留痕
  schemas/admin.ts            新增 SaveRules / RolePreview / Rollback / SettingsUpdate 的 Zod DTO
  app.module.ts               装配新 provider / controller
  test/                       新增 4 个测试文件；seed 移到 global-setup（消除并发竞态）
```

分层约束守住：`services/` 无 HTTP 类型；`repositories/` 只返回领域对象；`schemas/` 不碰 HTTP/SQL；
`db/schema.ts` 未改表结构（本批无 migration）。

## 4. 验收标准覆盖

| AC | 覆盖位置 | 断言要点 |
| --- | --- | --- |
| AC-3 | `test/router-chain.test.ts`、`test/admin-api.test.ts` | 可见即可调同一 `allowedSet`；mock 上游注册后 `tools/list` 出现 `mock__*`，下线后 `tools/call` 返回 `TOOL_NOT_FOUND` |
| AC-4 | `test/router-chain.test.ts`、`test/governance-services.test.ts`、`test/governance-deep.test.ts` | 六步固定顺序；RBAC 拒绝不消耗令牌、限流不增熔断失败数、熔断不占并发槽；每步独立错误码；单探针 + 窗口计数 + 客户端错误不计入 |
| AC-5 | `test/router-chain.test.ts` | 成功/失败/快速失败三路径各落一条审计；异常路径 `finally` 释放并发槽；`UPSTREAM_BUSY` 也落审计（参照物的静默黑洞） |
| AC-13 | `test/admin-api.test.ts` | 注册 mock → 命名空间工具出现；下线 → `TOOL_NOT_FOUND` |
| AC-17 | `test/admin-api.test.ts`、`test/auth-api.test.ts` | 无 JWT 访问管理 API 401；API Key 进不了 `/api/*`；JWT 进不了 `/mcp`；登出后旧 JWT 失效 |

BOT-2 / BOT-4 的治理行为已由上述后台断言覆盖；浏览器侧逐条走查仍属 B4。

## 5. 偏离 / 环境适配及原因

1. **`GovernanceState` 接口未改动**（重要）。本批需要的桶 sweep、熔断单探针/窗口/错误分类、
   并发队列上限，全部实现为 `InMemoryGovernanceState` 的**内部语义**；业务层仍只依赖接口与注入令牌，
   没有绕开接口直接访问 Map。若后续要暴露 `fails`/`waiting` 给前端，才需要回 review 扩接口——
   本批未擅自扩。
2. **测试 seed 从各测试文件移到 `test/global-setup.ts`**：三个 API 测试文件并发调用 `seed()`
   时，`role_rules` 的 delete+insert 交错，产生重复规则，导致 `test:api` 单独跑时回滚断言失败。
   seed 本就是环境准备，改为每次 `vitest run` 只执行一次，竞态消失。
3. **`test:api` / `test:service` 脚本改为显式文件列表**：Vitest 4 的位置参数是文件名子串，
   `test/**/*-service.test.ts` 这类 glob 作为 filter 匹配不到文件。
4. Docker daemon 仍不可用（socket 不存在），沿用 B1 的一次性本地 Postgres（initdb/pg_ctl，
   随机端口、临时目录、跑完即删），测试跑真实 Postgres，不碰开发库。
5. `pnpm test:all` 仍在 `apps/web` typecheck 失败（模板预存的 `routeTree.gen.ts` 未生成），
   `apps/api` 自身全绿；本批未改前端。

## 6. `pnpm test:all` 失败输出（原文）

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

## 7. 后端全量测试输出（原文）

```
> @app/api@0.0.0 test /.../apps/api
> vitest run

 RUN  v4.1.10 /.../apps/api

[seed] demo API keys (plaintext shown once):
  owner@example.com: mgw_live_4-I6qOMbGP9690ALCPWMfEjECevoRvOR
  restricted@example.com: mgw_live_2s73QGom3r7_qOF2sZ827gAbxifsbn-h
[seed] owner=owner@example.com; roles=4; upstreams=3
 ✓ test/router-service.test.ts (2 tests) 10ms
 ✓ test/router-chain.test.ts (6 tests) 25ms
 ✓ test/auth-service.test.ts (3 tests) 90ms
 ✓ test/health-503.test.ts (1 test) 133ms
 ✓ test/mcp-api.test.ts (5 tests) 157ms
 ✓ test/auth-api.test.ts (5 tests) 264ms
 ✓ src/gateway/ssrf.test.ts (6 tests) 12ms
 ✓ test/admin-api.test.ts (5 tests) 314ms
 ✓ test/rbac-service.test.ts (6 tests) 14ms
 ✓ src/auth/crypto.test.ts (6 tests) 10ms
 ✓ test/governance-services.test.ts (7 tests) 37ms
 ✓ test/governance-deep.test.ts (6 tests) 5ms
 ✓ src/governance/redact.test.ts (3 tests) 4ms
 ✓ test/apikey-service.test.ts (4 tests) 42ms
stderr | test/audit-service.test.ts > ... > 写盘失败时 append 到 JSONL，不丢失条目
{"ts":1796444609275,"level":"error","message":"audit flush failed, appended to JSONL","count":2,"error":"Error: db down"}
stdout | test/audit-service.test.ts > ... > 重启后回放 JSONL 条目并删除文件
{"ts":1796444609276,"level":"info","message":"audit JSONL replayed","count":2}
 ✓ test/audit-service.test.ts (3 tests) 7ms
 ✓ src/auth/rbac-core.test.ts (7 tests) 3ms
 ✓ test/governance-state.test.ts (4 tests) 4ms
 ✓ src/common/safe-message.test.ts (1 test) 2ms

 Test Files  18 passed (18)
      Tests  80 passed (80)
   Start at  12:23:26
   Duration  3.01s (transform 934ms, setup 0ms, import 9.92s, tests 1.13s, environment 3ms)
```

（seed 打印的 demo Key 属一次性测试库，随集群销毁。）

## 8. 交接物清单

1. 完整六步治理链：`Router.routeCall` 固定顺序、独立错误码、统一 `fail()` 审计 + metrics；
   `UPSTREAM_BUSY` 不再静默。
2. 治理服务：`RateLimitService`（key×tool、rateQpm 覆写、retryAfterMs、内部 sweep）、
   `BreakerService`（三态、单探针、窗口失败计数、客户端错误不计入）、
   `MetricsService`（有界样本 + 真 p95）、`BreakerEventsService`（迁移落库）。
3. `GovernanceState` 接口不变；实现内部具备桶 sweep、单探针、窗口计数、并发队列上限（50）。
4. 变更留痕：`change_logs` 的 before/after/diff；规则保存、回滚、上游注册/下线、工具覆写、
   Key 签发/吊销/轮换、设置修改均留痕。
5. 管理面 REST：`/api/permissions/matrix`、`/api/roles`、`/api/roles/:name/rules`、
   `/api/permissions/preview`、`/api/roles/:name/rules/rollback`、`/api/audit`、`/api/changes`、
   `/api/breaker-events`、`/api/stats/overview`、`/api/stats/timeseries`、`/api/settings`，
   以及原有的 upstreams/tools/keys（均含 Swagger 声明与 Zod 校验）。
6. 权限预览 `dryRun` 与矩阵同源 `buildAllowedSet`；影响面量化（近 7 日命中次数）；一键回滚。
7. 报表 p95 用排序分位而非 AVG；timeseries 按完整区间补零桶。
8. 后端测试套件 18 文件 / 80 用例（B1 的 56 + 本批 24）。

未做（按 spec 留在后续批次）：浏览器 BOT-2/BOT-4 逐条走查（B4）、前端 10 页（B3–B5）、
Docker Compose 部署（B5）、`apps/web` 预存 typecheck 问题（B3/B4）、多实例状态外置 Redis（二期）。
