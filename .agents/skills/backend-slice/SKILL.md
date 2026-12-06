---
name: backend-slice
description: 按后端四层做一个 NestJS 垂直切片 —— db/schema.ts 改表结构并生成/应用 migration、schemas 定 Zod 契约与 DTO、repositories 写 Drizzle 查询、业务服务返回 ServiceResult、routes/*.controller.ts 声明路由并映射状态码，然后补服务层与路由/契约测试。当用户说「加一个接口 / 改表结构 / 写后端逻辑 / 加 API / 改 schema」时使用。属于 ai-native-workflow 阶段 4 的后端那条链。
---

# Backend Slice

**Goal**：结合 spec（含验收标准）+ 全景线框图（如有，它告诉你页面需要哪些数据与操作）
+ 用户需求自然语言描述，按后端四层做出一个**可测的垂直切片**。

运行时是 **NestJS 11 + Express 5 + Drizzle + PostgreSQL**。分层原则不变，但命令、
文件后缀和测试接缝都换了 —— 按这一页做，不要照搬旧示例。

## Workflow

0. **调用 `project-guide` skill 熟读整体项目架构，尤其是后端架构。**
   至少读到 [backend-architecture.md](../project-guide/backend-architecture.md)
   （四层职责、每层的硬约束、加一个接口的顺序）和
   [code-standards.md](../project-guide/code-standards.md) 的各层准入检查表。
   改表结构前先读 [gotchas.md](../project-guide/gotchas.md)。

   **这一步不能跳。** 分层靠目录边界和文档强制，代码里没有护栏 —— 放错层的代码
   照样能跑、能过类型检查，但 review 时最难发现。

1. **按固定顺序做，不要跳步**（顺序本身就是依赖顺序）：

   1. `@app/shared` 加线上类型（**前后端都需要才加**；只有后端用的放
      `apps/api/src/domain.ts`）
   2. `db/schema.ts` 改表结构 → `pnpm --filter @app/api db:generate` 生成 migration
      → `pnpm db:migrate` 应用（Node + pg）
   3. `schemas/` 定 Zod schema，用 `createZodDto` 导出 DTO —— 它同时是校验、
      TS 类型和 Swagger 元数据的来源
   4. `repositories/` 用 Drizzle 写查询，**返回 `domain.ts` 的领域对象**，
      "没找到"返回 `null`
   5. 业务服务放到所属领域目录（`auth/` / `gateway/` / `governance/`，或新领域），
      标 `@Injectable()`，返回 `ServiceResult`
   6. `routes/*.controller.ts` 用 `@Controller` / `@Get` / `@UseGuards` 等声明，
      **只做参数装配、调用服务、状态码/响应体映射**
   7. 补测试（见下方 Acceptance Standards）

2. **每层的硬约束逐条对照**（违反任一条就是放错层了）：

   | 层 | 禁止 |
   | --- | --- |
   | `routes/*.controller.ts` | SQL、业务规则、手写校验 |
   | 业务服务（`auth/`、`gateway/`、`governance/` 的 `*.service.ts`） | `Request` / `Response` / 状态码 / Nest HTTP 异常 / Express 类型 |
   | `repositories/` | HTTP 概念；导出数据库行类型 |
   | `db/schema.ts` | HTTP、业务规则 |
   | `schemas/` | HTTP、SQL |

   **没有单独的 `services/` 目录**：业务服务按领域归档，约束不变。`GatewayToolError`
   是领域错误（携带 MCP 错误码），不是 HTTP 异常，可以出现在服务里。

3. **"没找到 / 无权限 / 冲突"用结果联合表达，不要抛 HTTP 异常**：

   ```ts
   type ServiceResult<T> = { ok: true; value: T } | { ok: false; reason: FailureReason };

   type FailureReason =
     | "not_found" | "invalid" | "forbidden" | "conflict"
     | "expired" | "rate_limited" | "unavailable";
   ```

   它是这个领域的**正常结果**。编码进返回类型，controller 就不可能忘记处理 ——
   编译器会查。状态码的映射只发生在 controller 层（可以映射成 401/503，也可以返回
   200 + `{ ok:false, reason }`，由接口语义决定）。

4. **`db/schema.ts` 是表结构的唯一真源。** 不要手写 migration SQL，
   不要在别处重复定义列 —— 改 schema 然后 `db:generate`。
   `migrations/meta/` 必须入库，否则下一次 diff 会变成全量建表。

## Acceptance Standards

1. **保证所有 types 检查、lint、测试都通过：**

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test:service     # 业务规则（无 HTTP），连一次性 Postgres 的 global setup
   pnpm test:api         # 路由与 Swagger 契约（真实 AppModule + 一次性 Postgres）
   ```

   新增测试文件时，同步把它加进 `apps/api/package.json` 的 `test:service` /
   `test:api` 显式文件列表（Vitest 4 的位置参数是子串，不是 glob）。

2. **有业务规则就必须有服务层测试**，用 Nest `TestingModule` 实例化该 provider，
   依赖用假对象注入。那个测试文件里**不能出现** Request、Response 或状态码 ——
   这是分层没有腐烂的证据。哪天 service 开始 import HTTP 类型，那个测试会直接编译不过。

3. **路由测试要带契约断言** —— 用 `createTestApp`（真实 `AppModule`）+ Supertest
   打真实路径；改了接口形状就请求 `/openapi.json` 并断言文档仍然可用。Swagger
   是由 Zod DTO 的字段元数据生成的，所以契约不会腐烂，但前提是你没绕过 schema。

4. **改了 migration 的话**，本地先 `pnpm db:migrate` 确认能应用；生产容器启动时
   会自动跑 `node dist/db/migrate.js`（见 `deployment.md`）。migration 只做加法
   （expand → migrate → contract，见 `project-guide/operations.md`）——
   删列、改名放到后续版本，否则生产代码回滚后会读到它不认识的表结构。

5. **spec 里「怎么验」写了后台测试的验收标准要全部落地**；e2e:bot 用例
   是唯一覆盖对接层的一层，它由 `page-integration` 那边跑，
   但后端要保证接口按契约可用。

## 边界

- 本 skill **不碰前端**。页面要哪些数据由线框图/spec 告诉你，
  但组件和页面是 `storybook-ui` 的活，接上 api 是 `page-integration` 的活。
- MCP 数据面（`transport/mcp.controller.ts`）是手写 JSON-RPC + 原始 body + SSE，
  不是普通 REST 接口。要在那上面加方法，先读
  [backend-architecture.md](../project-guide/backend-architecture.md) 的「MCP 传输」，
  不要套 `createZodDto` 那套 REST DTO 形状。
- 模板的 `routes/test-support.ts`（E2E 重置库）已经移除；现在每个测试 run 用
  一次性 Postgres，不要把它加回来。
