# MCP 工具治理网关

> **个人实践项目**：面向多上游 MCP 工具统一治理场景的实现。对上是唯一 MCP Server，对下以 MCP Client 聚合 N 个上游 MCP Server，在中间层完成鉴权、RBAC、限流、熔断、并发控制、审计、脱敏、凭据加密与报表的治理闭环。

## 解决什么问题

Agent / LLM 直接对接企业内部工具时，普遍面临：工具散落无统一入口、权限粗放无法收敛、调用无审计不可追溯、凭据明文散落、敏感数据外泄、上游抖动拖垮全局。本网关把这些横切治理从各业务方下沉到统一中间层：

- **一个入口**：Agent 只需连网关一个 MCP Server，即可访问被授权的全部上游工具（命名空间 `upstream__tool`）。
- **可见即可调**：`tools/list` 返回的工具集与 RBAC 放行集同源。
- **全链路留痕**：谁、何时、用哪个 Key、调了哪个工具、参数摘要、耗时、结果、是否触敏脱敏，逐条可查。
- **纵深防御**：出站 SSRF 策略、凭据 AES-256-GCM 加密、PII 脱敏、令牌桶限流、三态熔断、上游并发信号量。

## 架构一句话

对上装成唯一 MCP Server，对下聚合 N 个上游 MCP Server，中间插一条按固定顺序执行的治理链：
注册表 → RBAC → 限流 → 熔断 → 并发 → 转发 → 脱敏/审计。

顺序不可调换的理由：权限在限流前（无权限不该消耗令牌）、限流在熔断前（被限流不该污染熔断统计）、熔断在并发槽前（熔断态不该排队）。

## 技术栈

| 层 | 选型 |
|---|---|
| 包管理 | pnpm 10 workspace（monorepo） |
| 前端 | React 19 · TanStack Router + Query · Tailwind 4 · Vite · Storybook |
| 后端 | NestJS 11 · Drizzle ORM · PostgreSQL 16（四层分层） |
| API 文档 | NestJS Swagger（`/docs`，`/openapi.json`） |
| 测试 | Vitest 4 · Supertest（真实 Postgres）· Storybook play · Playwright |
| 部署 | Docker Compose：Nginx + NestJS API + Postgres（自有服务器，不用 Cloudflare） |

选型理由与边界见 `docs/adr/0003-backend-runtime.md`、`docs/adr/0004-no-cloudflare.md`。

## 本地开发

前置：Node ≥ 20、pnpm 10、一个 PostgreSQL 16（本机或 Docker），Playwright 用的 Chromium。
后端测试与 E2E 需要宿主安装 PostgreSQL 客户端/服务端工具（`initdb`、`pg_ctl`；
例如 `brew install postgresql@16`）——它们自起一次性集群，不连开发库，也不依赖 Docker。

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
pnpm --filter @app/api mock:upstream   # 终端 1：mock MCP 上游（:8788，seed 的 demo 上游指向这里）
pnpm --filter @app/api build
PORT=8787 pnpm --filter @app/api start # 终端 2：NestJS（:8787，API 文档 /docs）
pnpm dev                               # 终端 3：Vite（:5173，/api 代理到 8787）
pnpm --filter @app/web storybook       # 可选：组件工作台（:6006）
```

- API 必须用 `tsc` 编译后运行：`tsx` / esbuild 不生成 decorator metadata，
  `pnpm dev:api`（`tsx watch`）会让 Nest DI 报 undefined dependency。改后端后重新
  `build` 再启动，根因见 `.agents/skills/project-guide/gotchas.md`。
- Vite 的 `/api` 代理默认指向 `127.0.0.1:8787`，所以 dev API 用 `PORT=8787` 启动。
- 本地想走邮箱验证码登录，设 `EMAIL_CODE_TEST_MODE=1`（验证码直接进响应，不发信）；
  否则需要配置 `SMTP_*`。
- 本地不设 `NODE_ENV=production`：登录 Cookie 不带 `Secure`，http://localhost 可正常登录。

首次跑浏览器测试时：`pnpm exec playwright install chromium`。测试自己用
`initdb`/`pg_ctl` 起一次性 Postgres 集群，**不碰开发库**，也不依赖 Docker；
缺了这套工具，③④⑤ 层会直接报 `initdb failed`。

## 第一次真实调用

栈起来之后，从「进程在跑」到「真正调用成功」的完整步骤见
[docs/usage.md](docs/usage.md)：怎么拿 Key、用 curl 走完
`initialize → tools/list → tools/call`（允许与拒绝各一条）、用 MCP Inspector
或 Claude Code 接入，以及调用后去审计页看留痕。

最短路径：登录控制台 → Keys 签发一把 `restricted` Key → 带
`Authorization: Bearer` 调 `/mcp` → 在审计页看到 `tool_call`。

## 测试分层

| 命令 | 层 |
|---|---|
| `pnpm test:unit` | ① 纯函数（node） |
| `pnpm test:stories` | ② 组件/页面行为（Chromium） |
| `pnpm test:service` | ③ 业务规则（无 HTTP） |
| `pnpm test:api` | ④ 路由与 Swagger 契约（真实 Postgres） |
| `pnpm e2e:boot` | ⑤a 起真实本地栈（一次性 Postgres + API + Vite + mock 上游），供 e2e:bot 走查 |
| `pnpm e2e:regression` | ⑤b 主流程回归（Playwright，自己起停栈） |
| `pnpm test:all` | 以上自动化部分 + lint + tokens:check + typecheck |

## Docker 部署（自有服务器）

需要 Docker Engine + Compose v2。单机三容器：`nginx`（静态 SPA + 反代）、`api`（NestJS）、
`postgres`（数据）。只有 `nginx` 发布宿主端口。

```bash
cp .env.example .env     # 替换所有占位符：数据库密码、两个 secret、PUBLIC_ORIGIN、SMTP 等
docker compose up -d --build
docker compose ps                                  # 等 api / nginx healthy
docker compose exec api node dist/seed.js          # bootstrap owner + 内置角色 + demo 数据
curl -fsS http://localhost/healthz                 # {"ok":true,"db":"ok"}
```

- `api` 容器的启动命令先跑 `node dist/db/migrate.js` 再 `exec node dist/main.js`，
  所以 `up` 不会在空库或旧表结构上启动 Nest（它启动时会读注册表快照）。
  migration 由 drizzle 记账，重复执行是幂等的。
- 想在**旧容器停止前**先迁移（expand-only 发布时可用），手动跑：
  `docker compose run --rm api node dist/db/migrate.js`。
- `seed` 是幂等的；demo API Key 的明文只在首次执行时打印一次。

- `/healthz` 由 Nginx 反代到 API 的 `/api/health`，返回 200 表示「API + Postgres 都可查询」。
- `/api/*`、`/mcp`、`/docs` 走同一个 origin 反代；`/mcp` 的 SSE 已关 buffering。
- 手动备份由 Backups 页触发，`pg_dump` 写入挂载卷 `backups`（容器内 `/data/backups`）。
  **没有备份 cron**，这是明确的范围外项。
- 公网部署必须自己加 TLS（宿主 Caddy/nginx + Let's Encrypt，或给容器挂证书）：
  `NODE_ENV=production` 下登录 Cookie 带 `Secure`，纯 HTTP 除 localhost 外无法登录。
- 完整步骤、secret 清单、发布与回滚流程见
  `.agents/skills/project-guide/deployment.md` 与 `operations.md`。

## 项目边界

这是个人实践项目，单机部署、无生产流量。明确不做：多租户、SSO、计费、stdio 上游、
Redis/MQ 外部组件、备份 cron、Grafana/IM 告警、Cloudflare 任何形态。进程内状态
（会话/限流/熔断/并发）收在 `GovernanceState` 接口后面，多实例扩展时换 Redis 实现。

## 三根支柱

1. **让 AI 能安全改代码的分层约束**：只有对接层能接触数据，其余层可用纯 props 在 Storybook 渲染任意状态。
2. **从需求到上线的 skill 流水线**：审问需求 → 落 spec → 设计 → TDD → 分层测试 → 发布。
3. **文档即契约**：前端 Storybook 与后端 Swagger `/docs` 都由真源生成，并有测试守住。

## 相关文档

- `CONTEXT.md` — 术语表
- `docs/usage.md` — 从启动到第一次真实调用：拿 Key、curl 握手、MCP 客户端接入与排障
- `.agents/skills/project-guide/` — 技术栈、分层、测试、部署与运维规范
- `docs/specs/2026-12-05-mcp-gateway-rebuild.md` — 重写 spec（US/AC/BOT）
- `docs/course/README.md` — 13 站重写讲义
- `docs/adr/` — 架构决策记录
