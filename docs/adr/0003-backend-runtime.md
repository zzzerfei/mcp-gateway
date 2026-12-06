# ADR 0003 · 后端运行时：NestJS + Postgres + 自有服务器

- 状态：已接受（2026-12-05 重写，取代早期 SQLite / Workers 版本）
- 日期：2026-11-30 初稿，2026-12-05 重写
- 决策者：项目 owner
- 相关：[重写 spec](../specs/2026-12-05-mcp-gateway-rebuild.md) · [课程大纲](../course/README.md) · [ADR 0004](./0004-no-cloudflare.md)

## 1. 背景

参照物是一个单机 MCP 工具治理网关：NestJS 10 + TypeORM + SQLite WAL，进程内 Map 存会话/限流/熔断/并发，手写 JSON-RPC 对上、MCP SDK 对下，前端 Vue3 + UnoCSS，部署 Docker Compose + Nginx。

当前仓库是 AI Native 模板骨架：pnpm monorepo（`apps/api`、`apps/web`、`packages/shared`），后端 Workers + Hono + Zod + Drizzle + D1（四层），前端 React 19 + TanStack + Storybook 10，业务几乎为空。

目标：把参照物的治理能力重新实现成自己的项目，满足三点——能讲清设计、能写进简历、能在面试里被深挖；且必须支持多用户登录（参照物的明确缺口）。

决策历经反复：最初选自有服务器 → 改选 Cloudflare + Hyperdrive → 最终因支付绑定硬约束彻底放弃 Cloudflare（见 ADR 0004）。本 ADR 记录最终形态。

## 2. 决策

**原位替换 `apps/api` 为 NestJS 后端，数据库用 Postgres（Drizzle 的 pg dialect），部署在自有服务器；保留 `apps/web` 的 React 前端。**

具体形态：

```
apps/api/                 NestJS + Drizzle + Postgres
  src/
    main.ts               bootstrap + 优雅退出
    app.module.ts         模块装配
    config.ts             env 配置（缺失值回退，production 强制 DATABASE_URL）
    common/               错误码 / 日志 / safeMessage / 事件循环监控
    db/schema.ts          Postgres 表定义（表结构唯一真源）
    repositories/         Drizzle 查询，返回领域对象
    services/             业务规则，ServiceResult，禁 import HTTP 类型
    routes/               Controller + Swagger 声明（唯一知道状态码）
    schemas/              Zod 契约（校验/类型/Swagger 同源）
    auth/                 登录 / JWT / API Key / RBAC / Crypto
    gateway/              registry / upstream-manager / router / ssrf
    governance/           限流 / 熔断 / 并发 / 审计 / 脱敏
    transport/            MCP Controller / SessionManager
  migrations/             由 db:generate 从 schema.ts 生成
apps/web/                 React 19 + TanStack Router/Query + Tailwind 4 + Storybook 10
  src/
    components/{basics,composites,business}/
    pages/<page>/<module>/ 展示 + 对接层（唯一取数）
    api/                  client.ts（唯一 fetch）+ query hooks
packages/shared/          跨端 DTO/类型（零运行时依赖）
Dockerfile                API 多阶段镜像（含 pg_dump）
Dockerfile.web            SPA 构建 + Nginx 镜像
docker-compose.yml        nginx / api / postgres 编排
nginx.conf                SPA history fallback + /api、/mcp 反代
docs/                     ADR / spec / course
```

集成方式：
- **开发**：Vite 代理 `/api`、`/mcp` 到 NestJS；测试用 `initdb`/`pg_ctl` 起一次性
  Postgres 集群（随机端口、临时目录，不复用开发库，也不需要 Docker）。
- **生产**：Nginx 托管 React `dist` 并反代 `/api` 与 `/mcp`；`/mcp` 关 buffering、长超时；TLS 用免费 Let's Encrypt。
- **API 路径**：`/mcp`（数据面，Bearer API Key）、`/api/*`（控制面，JWT Cookie）、`/api/health`。
- **共享契约**：`packages/shared` 只放类型；Zod schema 留在 `apps/api/src/schemas`，不把运行时依赖带进 shared。
- **测试**：Vitest（纯函数/服务）+ Storybook play（组件）+ Supertest（路由/契约）+ Playwright（e2e）；根 `test:all` 串起来。
- **Workers 资产**：`wrangler*.jsonc`、D1 migration、`@cloudflare/vitest-pool-workers` 相关脚本归档到 `docs/legacy/workers/`。

## 3. 备选方案

| 方案 | 优点 | 代价 | 结论 |
| --- | --- | --- | --- |
| A. Workers + D1（模板默认） | 复用脚手架；零运维 | stdio/进程内状态/事件循环监控都要换；支付绑定不可用 | 未选（ADR 0004） |
| B. Workers + Hyperdrive(Postgres) | 用上 Postgres；保留 Worker 部署 | 仍依赖 Cloudflare 账户与绑定；Hyperdrive 只连数据库不解决账号 | 未选（支付绑定） |
| C. Hono on Node + Postgres | 保留四层；轻量 | Hono 不是参照物框架，面试迁移价值低 | 未选 |
| **D. NestJS + Postgres（本决策）** | 后端与参照物一致，面试能讲深；Postgres 生产化友好 | 需改写后端规范/测试/部署；前端 10 页要重写 | **采用** |
| E. NestJS + SQLite | 最贴近参照物运行时 | 单文件库不适合多用户/多实例叙事 | 未选 |
| F. NestJS + Vue3 | 最大还原度 | 丢掉 React/AI Native 前端资产 | 未选 |

## 4. 后果

### 正面
1. **后端与参照物同源**：`auth/`、`governance/`、`gateway/`、`transport/`、`admin/` 的知识可直接迁移，面试讲治理链/并发/审计/失败模式有底气。
2. **多用户是真实增量**：邮箱验证码/密码登录、JWT、双通道隔离、双角色，都是参照物没有的，面试能讲「我补上了什么缺口」。
3. **Postgres 一步到位**：无需在重写后立刻迁库；多实例/状态外置的讨论有落点。
4. **前端保留最值钱的部分**：React/TanStack/Storybook/设计令牌/Playwright/AI Native 流程。

### 负面
1. **后端文档要重写**：`project-guide` 的 backend-architecture/testing/deployment/gotchas 与 `backend-slice` 原本是 Workers/Hono/Drizzle/D1 版。deployment/operations 已随 B5c 改写；architecture/backend-architecture/gotchas/SKILL/backend-slice 已随 2026-12-06 文档回写改为 NestJS + Postgres。`tdd`、`ai-native-workflow` 与 `.claude/agents/Engineer.md` 的 D1/wrangler 残留仍待回写。
2. **前端 10 页 + 登录从零写**：参照物是 Vue，只能参照功能不能搬代码。
3. **进程内状态无法多实例**：`GovernanceState` 接口是唯一扩展接缝，必须守住；多实例需换 Redis。
4. **Swagger 与 Zod 漂移风险**：文档即契约要靠契约测试守住，不是自动保证。

### 中性
- API 路径、字段、错误码、治理不变量以参照物为基础，但契约按新决策调整（双通道、双角色）。
- 原 shell smoke 不作为主验收，改写为 Vitest/Supertest/Playwright 可重复套件。
- `packages/shared` 仍是零运行时依赖。

## 5. 实施约束

1. **分层**：NestJS 模块内保持 `route → service → repository → db/schema`；service 不 import HTTP 类型；repository 不返回数据库行；Zod DTO 只做边界校验。
2. **API 契约**：数据面 Bearer API Key、控制面 httpOnly JWT；全仓只有 `api/client.ts` 一处 fetch。
3. **MCP 通道**：用 NestJS 原生 `@Req()/@Res()` 拿 Express req/res，手写 JSON-RPC + `Mcp-Session-Id` + SSE；不要用 Nest 默认 body parser 破坏原始流。
4. **数据**：`db/schema.ts` 是表结构唯一真源；`db:generate` 生成 migration、`db:migrate` 应用；时间统一 epoch ms。
5. **状态**：会话/令牌桶/熔断/并发槽收进 `GovernanceState` 接口，一期 Map 实现，后续可换 Redis。
6. **文档**：spec/course/ADR 已更新；project-guide/backend-slice 的 NestJS 改写已完成（2026-12-06）；tdd/workflow/Engineer agent 残留另列计划。

## 6. 复审条件

出现以下任一情况时重新评估：
- 需要多实例水平扩展（进程内状态必须外置为 Redis）；
- Cloudflare 的支付绑定问题解决且明确要求迁移；
- 前端必须使用 Vue 3；
- 全量 10 页的时间预算不足。

## 7. 参考

- 参照物：`/Users/zerfei/Documents/project/knowledge/mcp-gateway`
- 参考文档：https://aibook.mvtable.com/mcp-docs/
- 早期决策：[ADR 0004](./0004-no-cloudflare.md)（放弃 Cloudflare）
