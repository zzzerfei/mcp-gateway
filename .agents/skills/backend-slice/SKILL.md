---
name: backend-slice
description: 按后端四层做一个垂直切片 —— db/schema.ts 改表结构并生成 migration、schemas 定 Zod 契约、repositories 写查询、services 写业务规则返回 ServiceResult、routes 声明 createRoute 并映射状态码，然后补服务层与路由/契约测试。当用户说「加一个接口 / 改表结构 / 写后端逻辑 / 加 API / 改 schema」时使用。属于 ai-native-workflow 阶段 4 的后端那条链。
---

# Backend Slice

**Goal**：结合 spec（含验收标准）+ 全景线框图（如有，它告诉你页面需要哪些数据与操作）
+ 用户需求自然语言描述，按后端四层做出一个**可测的垂直切片**。

## Workflow

0. **调用 `project-guide` skill 熟读整体项目架构，尤其是后端架构。**
   至少读到 [backend-architecture.md](../project-guide/backend-architecture.md)
   （四层职责、每层的硬约束、加一个接口的顺序）和
   [code-standards.md](../project-guide/code-standards.md) 的各层准入检查表。
   改表结构前先读 [gotchas.md](../project-guide/gotchas.md)。

   **这一步不能跳。** 分层靠目录边界和文档强制，代码里没有护栏 —— 放错层的代码
   照样能跑、能过类型检查，但 review 时最难发现。

1. **按固定顺序做，不要跳步**（顺序本身就是依赖顺序）：

   1. `@app/shared` 加线上类型（**前后端都需要才加**，只有后端用的别放这里）
   2. `db/schema.ts` 改表结构 → `pnpm --filter @app/api db:generate` 生成 migration
      → `pnpm --filter @app/api db:migrate:local` 建本地表
   3. `schemas/` 定 Zod 契约（它同时是校验和 OpenAPI 文档的来源）
   4. `repositories/` 用 Drizzle 写查询，**返回领域对象**，"没找到"返回 `null`
   5. `services/` 写业务规则，返回 `ServiceResult`
   6. `routes/` 用 `createRoute` 声明，**只做状态码映射**
   7. 补测试（见下方 Acceptance Standards）

2. **每层的硬约束逐条对照**（违反任一条就是放错层了）：

   | 层 | 禁止 |
   | --- | --- |
   | `routes/` | SQL、业务规则、手写校验 |
   | `services/` | `Response` / 状态码 / Hono context |
   | `repositories/` | HTTP 概念；导出数据库行类型 |
   | `db/schema.ts` | HTTP、业务规则 |
   | `schemas/` | HTTP、SQL |

3. **"没找到"用结果联合表达，不要抛异常**：

   ```ts
   type ServiceResult<T> = { ok: true; value: T } | { ok: false; reason: "not_found" }
   ```

   它是这个领域的**正常结果**。编码进返回类型，routes 就不可能忘记处理 —— 编译器会查。
   状态码的映射只发生在 routes 层，这是它唯一的职责。

4. **`db/schema.ts` 是表结构的唯一真源。** 不要手写 migration SQL，
   不要在别处重复定义列 —— 改 schema 然后 `db:generate`。

## Acceptance Standards

1. **保证所有 types 检查、lint、测试都通过：**

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test:service     # 业务规则（无 HTTP），~2s
   pnpm test:api         # 路由与 OpenAPI 契约（真实 D1），~2s
   ```

2. **有业务规则就必须有服务层测试**，且那个测试文件里**不能出现** Request、Response
   或状态码 —— 这是分层没有腐烂的证据。哪天 service 开始 import HTTP 类型，
   那个测试会直接编译不过。

3. **路由测试要带契约断言** —— 验证 OpenAPI 文档与实际响应一致（Scalar `/docs` 是
   由做校验的那份 Zod schema 生成的，所以契约不会腐烂，但前提是你没绕过 schema）。

4. **改了 migration 的话**，确认本地已 `db:migrate:local`；上线前提醒用户
   `db:migrate:staging` / `db:migrate:production`（这一步在 `ai-native-workflow` 阶段 5、6 的发布核实里）。
   migration 只做加法（expand → migrate → contract，见 `project-guide/operations.md`）——
   删列、改名放到后续版本，否则生产代码回滚后会读到它不认识的表结构。

5. **spec 里「怎么验」写了后台测试的验收标准要全部落地**；e2e:bot 用例
   是唯一覆盖对接层的一层，它由 `page-integration` 那边跑，
   但后端要保证接口按契约可用。

## 边界

- 本 skill **不碰前端**。页面要哪些数据由线框图/spec 告诉你，
  但组件和页面是 `storybook-ui` 的活，接上 api 是 `page-integration` 的活。
- 测试专用路由（`routes/test-support.ts`）有它自己的约定，见
  [backend-architecture.md](../project-guide/backend-architecture.md) 的「测试专用路由」一节 ——
  不要把它当成普通接口来扩展。
