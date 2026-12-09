# MCP 工具治理网关

> **个人实践项目**：对 Agent 暴露唯一 MCP Server，对下聚合 N 个上游 MCP Server，中间一条按固定顺序执行的治理链：鉴权 → RBAC → 限流 → 熔断 → 并发 → 超时转发 → 脱敏 / 审计。

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://mgw-stage.121-89-95-174.sslip.io)
[![CI](https://github.com/zzzerfei/mcp-gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/zzzerfei/mcp-gateway/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/tests-820%20passing-brightgreen)](#测试分层)
![Node](https://img.shields.io/badge/node-%3E%3D20-339933)
![MCP](https://img.shields.io/badge/MCP-2025--06--18-6f42c1)

**在线 Demo**：<https://mgw-stage.121-89-95-174.sslip.io>  
**只读账号**：`test@example.com` / `test123456`

> Demo 是只读 viewer：可以浏览仪表盘、上游服务、工具目录、审计、变更、报表、熔断与备份；不能签发 Key 或调用工具。数据为演示数据，无真实业务流量。

![上游服务](docs/assets/upstreams.png)

## 这个项目解决什么问题

Agent / LLM 直接对接企业内部工具时，普遍面临：工具散落无统一入口、权限粗放无法收敛、调用无审计不可追溯、凭据明文散落、敏感数据外泄、上游抖动拖垮全局。本网关把这些横切治理从各业务方下沉到统一中间层：

- **一个入口**：Agent 只需连网关一个 MCP Server，即可访问被授权的全部上游工具（命名空间 `upstream__tool`）。
- **可见即可调**：`tools/list` 返回的工具集与 RBAC 放行集同源。
- **全链路留痕**：谁、何时、用哪个 Key、调了哪个工具、参数摘要、耗时、结果、是否触敏脱敏，逐条可查。
- **纵深防御**：出站 SSRF 策略、凭据 AES-256-GCM 加密、PII 脱敏、令牌桶限流、三态熔断、上游并发信号量。

## 截图

| 工具调用（本地 e2e owner） | 只读 viewer 被拒绝（stage） |
|---|---|
| ![工具调用](docs/assets/tool-console.png) | ![只读 viewer 被拒绝](docs/assets/rbac-viewer.png) |

> stage 的 demo 账号是只读 viewer，不能调用工具；工具调用截图使用本地 e2e 的 owner 测试账号。

## 架构

```mermaid
flowchart LR
  A["Agent / MCP Client"] -->|"Bearer Key"| B["MCP Server /mcp"]
  B --> C["注册表"]
  C --> D["RBAC"]
  D --> E["限流"]
  E --> F["熔断"]
  F --> G["并发"]
  G --> H["超时转发"]
  H --> I["上游 MCP Server 1..N"]
  H --> J["脱敏 / 审计"]
  J --> K[("PostgreSQL")]
  B -.-> L["控制台 /api"]
```

顺序不可调换的理由：权限在限流前（无权限不该消耗令牌）、限流在熔断前（被限流不该污染熔断统计）、熔断在并发槽前（熔断态不该排队）。

数据面与控制面是两条通道：`/mcp` 只认 `Authorization: Bearer mgw_live_...`，`/api/*` 只认登录 JWT Cookie；API Key 进不了管理端，JWT 也进不了数据面。

## 工程亮点

### 1. 治理链按失败代价排序

治理链在 [router.service.ts](apps/api/src/gateway/router.service.ts) 里按固定顺序执行：RBAC → 令牌桶 → 熔断 → 并发槽 → 超时转发 → 审计。每一步失败都有独立错误码，并且短路位置经过测试：无权限不消耗令牌，被限流不污染熔断统计，熔断打开不占用并发槽。顺序断言见 [router-chain.test.ts](apps/api/test/router-chain.test.ts)。

### 2. RBAC 单一真源，`tools/list` 与 `tools/call` 同源

`buildAllowedSet` 是唯一的放行集实现，`tools/list` 和 `tools/call` 都调它；规则按 sort 升序首条命中，无命中默认拒绝；支持 `observe` 影子模式，越权调用照常放行但落 `rbac_would_forbid` 审计；规则或注册表版本变化时缓存整体失效。核心实现在 [rbac-core.ts](apps/api/src/auth/rbac-core.ts)，纯函数测试见 [rbac-core.test.ts](apps/api/src/auth/rbac-core.test.ts)。

### 3. 上游可靠性：限流、三态熔断、并发槽、SSRF

- 令牌桶而非固定窗口：Agent 调用有突发，桶允许短时 burst，同时约束平均速率。
- 熔断三态 `closed / half-open / open`，按上游统计连续失败；客户端错误不计入上游失败。
- 每上游并发信号量，默认 20、可按上游覆盖；并发槽在 `finally` 里无条件释放。
- 出站 URL 先查字面 IP，再查 DNS 解析结果，防止 DNS rebinding；云元数据网段无条件拒绝。
- 上游客户端使用官方 MCP SDK；网关侧自己实现 MCP Server 传输与会话管理。

实现见 [state.ts](apps/api/src/governance/state.ts)、[breaker.service.ts](apps/api/src/governance/breaker.service.ts)、[ssrf.ts](apps/api/src/gateway/ssrf.ts)、[upstream-client.service.ts](apps/api/src/gateway/upstream-client.service.ts)。

### 4. 审计先脱敏再落库

脱敏发生在审计落库之前，而不是查询时——否则审计库会变成系统里最大的 PII 泄漏点。邮箱、手机号、身份证、银行卡在写入前掩码；审计攒批写库，写盘失败降级 JSONL，重启后回放；成功、失败、快速失败三条路径都落审计。实现见 [audit.service.ts](apps/api/src/governance/audit.service.ts)、[redact.ts](apps/api/src/governance/redact.ts)。

### 5. 五层测试，真实 Postgres

| 层 | 覆盖 | 入口 |
|---|---|---|
| ① 纯函数 | RBAC、SSRF、脱敏、工具 schema | `pnpm test:unit` + `pnpm --filter @app/api test:unit` |
| ② 组件/页面行为 | Storybook `play()`，真实 Chromium | `pnpm test:stories` |
| ③ 服务层 | 治理状态机、审计、限流/熔断业务规则 | `pnpm test:service` |
| ④ 路由与契约 | 真实 `AppModule` + 一次性 Postgres + OpenAPI | `pnpm test:api` |
| ⑤ E2E | 真实全栈 + 浏览器，唯一覆盖对接层 | `pnpm e2e:regression` |

当前一次完整分层运行：**130 web unit + 229 API + 450 story play + 11 Playwright E2E = 820 条**。分层依据与边界见 [testing.md](.agents/skills/project-guide/testing.md)。

### 6. AI Native 交付：spec → TDD → stage

这次重写按 `grilling → spec → 设计 → TDD → stage` 跑：spec 里先定测试接缝和「涉及层与路径」，Engineer 在独立 worktree 里做红→绿循环；流程上 stage 只做预演，production 只收敛单个已验收 feature 分支。9 天完成从模板到可部署版本，过程沉淀在 [spec](docs/specs/2026-12-05-mcp-gateway-rebuild.md)、[ADR](docs/adr/0003-backend-runtime.md) 与 [ai-native-workflow.md](.agents/skills/project-guide/ai-native-workflow.md)。

## 数字

| 指标 | 数值 |
|---|---|
| 数据表 | 13 |
| HTTP 端点（含 `/mcp`） | 47 |
| 管理端 | 11 个入口 + 登录 + 工具控制台 |
| MCP 协议版本 | `2025-06-18` |
| 组件 story | 69 个文件 |
| Storybook play 断言 | 450 条 |
| 自动化用例/断言 | 820 条（130 unit + 229 API + 450 story play + 11 E2E） |
| stage 部署 | 8 次成功（另有 3 次失败后修复） |
| 代码规模 | 约 46k 行 TS/TSX/CSS，506 个 tracked 文件 |

## 技术栈

| 层 | 选型 |
|---|---|
| 包管理 | pnpm 10 workspace（monorepo） |
| 前端 | React 19 · TanStack Router + Query · Tailwind 4 · Vite · Storybook |
| 后端 | NestJS 11 · Drizzle ORM · PostgreSQL 16（四层分层） |
| API 文档 | NestJS Swagger（`/docs`，`/openapi.json`） |
| 测试 | Vitest 4 · Supertest（真实 Postgres）· Storybook play · Playwright |
| 部署 | Docker Compose：Nginx + NestJS API + Postgres（自有服务器，不用 Cloudflare） |

选型理由与边界见 [ADR 0003](docs/adr/0003-backend-runtime.md)、[ADR 0004](docs/adr/0004-no-cloudflare.md)。

## 快速开始

### 本地开发

前置：Node ≥ 20、pnpm 10、一个 PostgreSQL 16（本机或 Docker）、Playwright 用的 Chromium。后端测试与 E2E 需要宿主安装 PostgreSQL 客户端/服务端工具（`initdb`、`pg_ctl`；例如 `brew install postgresql@16`）——它们自起一次性集群，不连开发库，也不依赖 Docker。

```bash
pnpm install

# 1) 准备开发库（已有 Postgres 可跳过）
docker run -d --name mgw-postgres -p 5432:5432 \
  -e POSTGRES_USER=mgw -e POSTGRES_PASSWORD=mgw -e POSTGRES_DB=mcp_gateway \
  postgres:16-alpine
export DATABASE_URL=postgres://mgw:mgw@127.0.0.1:5432/mcp_gateway

# 2) 建表 + seed（bootstrap owner、内置角色、demo 上游与 Key）
pnpm db:migrate
# 带上 mock 地址，seed 才会放行回环上游的 SSRF 例外；demo Key 明文只打印这一次
MOCK_UPSTREAM_ORIGIN=http://127.0.0.1:8788 pnpm db:seed

# 3) 三个终端
pnpm --filter @app/api mock:upstream   # 终端 1：mock MCP 上游（:8788）
pnpm --filter @app/api build
PORT=8787 pnpm --filter @app/api start # 终端 2：NestJS（:8787，API 文档 /docs）
pnpm dev                               # 终端 3：Vite（:5173，/api 代理到 8787）
pnpm --filter @app/web storybook       # 可选：组件工作台（:6006）
```

- API 必须用 `tsc` 编译后运行：`tsx` / esbuild 不生成 decorator metadata，`pnpm dev:api`（`tsx watch`）会让 Nest DI 报 undefined dependency。改后端后重新 `build` 再启动，根因见 [gotchas.md](.agents/skills/project-guide/gotchas.md)。
- Vite 的 `/api` 代理默认指向 `127.0.0.1:8787`，所以 dev API 用 `PORT=8787` 启动。
- 本地想走邮箱验证码登录，设 `EMAIL_CODE_TEST_MODE=1`（验证码直接进响应，不发信）；否则需要配置 `SMTP_*`。
- 本地不设 `NODE_ENV=production`：登录 Cookie 不带 `Secure`，http://localhost 可正常登录。
- 首次跑浏览器测试：`pnpm exec playwright install chromium`。测试自己用 `initdb`/`pg_ctl` 起一次性 Postgres 集群，**不碰开发库**，也不依赖 Docker；缺了这套工具，③④⑤ 层会直接报 `initdb failed`。

### 第一次真实调用

从「进程在跑」到「真正调用成功」的完整步骤见 [docs/usage.md](docs/usage.md)：怎么拿 Key、用 curl 走完 `initialize → tools/list → tools/call`（允许与拒绝各一条）、用 MCP Inspector 或 Claude Code 接入，以及调用后去审计页看留痕。

最短路径：登录控制台 → Keys 签发一把 `restricted` Key → 带 `Authorization: Bearer` 调 `/mcp` → 在审计页看到 `tool_call`。

## 测试分层

| 命令 | 层 |
|---|---|
| `pnpm test:unit` | ① 前端纯函数（node） |
| `pnpm test:stories` | ② 组件/页面行为（Chromium） |
| `pnpm test:service` | ③ 业务规则（无 HTTP） |
| `pnpm test:api` | ④ 路由与 Swagger 契约（真实 Postgres） |
| `pnpm e2e:boot` | ⑤a 起真实本地栈（一次性 Postgres + API + Vite + mock 上游），供 e2e:bot 走查 |
| `pnpm e2e:regression` | ⑤b 主流程回归（Playwright，自己起停栈） |
| `pnpm test:all` | 以上自动化部分 + lint + tokens:check + typecheck |

> 后端纯函数、服务层与路由测试分别由 `pnpm --filter @app/api test:unit`、`test:service`、`test:api` 覆盖；root 的 `pnpm test` 会一次跑完后端全部 229 条。
>
> CI 在 push / PR 时跑同一套检查（lint、tokens、typecheck、test、stories、E2E）：[`.github/workflows/ci.yml`](.github/workflows/ci.yml)。

## Docker 部署

需要 Docker Engine + Compose v2。单机三容器：`nginx`（静态 SPA + 反代）、`api`（NestJS）、`postgres`（数据）。只有 `nginx` 发布宿主端口。

```bash
cp .env.example .env     # 替换所有占位符：数据库密码、两个 secret、PUBLIC_ORIGIN、SMTP 等
docker compose up -d --build
docker compose ps                                  # 等 api / nginx healthy
docker compose exec api node dist/seed.js          # bootstrap owner + 内置角色 + demo 数据
curl -fsS http://localhost/healthz                 # {"ok":true,"db":"ok"}
```

- `api` 容器的启动命令先跑 `node dist/db/migrate.js` 再 `exec node dist/main.js`，所以 `up` 不会在空库或旧表结构上启动 Nest（它启动时会读注册表快照）。migration 由 drizzle 记账，重复执行是幂等的。想在旧容器停止前先迁移（expand-only 发布时可用），手动跑 `docker compose run --rm api node dist/db/migrate.js`。
- `seed` 是幂等的；demo API Key 的明文只在首次执行时打印一次。
- `/healthz` 由 Nginx 反代到 API 的 `/api/health`，返回 200 表示「API + Postgres 都可查询」。
- `/api/*`、`/mcp`、`/docs` 走同一个 origin 反代；`/mcp` 的 SSE 已关 buffering。
- 手动备份由 Backups 页触发，`pg_dump` 写入挂载卷 `backups`（容器内 `/data/backups`）。**没有备份 cron**，这是明确的范围外项。
- 公网部署必须自己加 TLS（宿主 Caddy/nginx + Let's Encrypt，或给容器挂证书）：`NODE_ENV=production` 下登录 Cookie 带 `Secure`，纯 HTTP 除 localhost 外无法登录。
- 完整步骤、secret 清单、发布与回滚流程见 [deployment.md](.agents/skills/project-guide/deployment.md) 与 [operations.md](.agents/skills/project-guide/operations.md)。

## 项目边界

这是个人实践项目，单机部署、无生产流量。明确不做：多租户、SSO、计费、Redis/MQ 外部组件、备份 cron、Grafana/IM 告警、Cloudflare 任何形态；上游一期只支持 HTTP。进程内状态（会话/限流/熔断/并发）收在 `GovernanceState` 接口后面，多实例扩展时换 Redis 实现。

## 三根支柱

1. **让 AI 能安全改代码的分层约束**：只有对接层能接触数据，其余层可用纯 props 在 Storybook 渲染任意状态。
2. **从需求到上线的 skill 流水线**：审问需求 → 落 spec → 设计 → TDD → 分层测试 → 发布。
3. **文档即契约**：前端 Storybook 与后端 Swagger `/docs` 都由真源生成，并有测试守住。

## 相关文档

- [CONTEXT.md](CONTEXT.md) — 术语表
- [docs/usage.md](docs/usage.md) — 从启动到第一次真实调用：拿 Key、curl 握手、MCP 客户端接入与排障
- [.agents/skills/project-guide/](.agents/skills/project-guide/) — 技术栈、分层、测试、部署与运维规范
- [docs/specs/2026-12-05-mcp-gateway-rebuild.md](docs/specs/2026-12-05-mcp-gateway-rebuild.md) — 重写 spec（US/AC/BOT）
- [docs/course/README.md](docs/course/README.md) — 13 站重写讲义
- [docs/adr/](docs/adr/) — 架构决策记录
- [DESIGN.md](DESIGN.md) — 设计系统真源

---

**最后验证**：2026-12-09 · 本地分层测试 820 条通过 · stage `/api/health` 返回 `{"ok":true,"db":"ok"}`。
