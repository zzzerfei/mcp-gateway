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
| 后端 | Cloudflare Workers + Hono + Zod + Drizzle ORM + D1（四层分层） |
| API 文档 | OpenAPI 3.1 自动生成 + Scalar 控制台（`/docs`） |
| 测试 | Vitest 4 · `@cloudflare/vitest-pool-workers`（真实 D1） |

## 快速开始

```bash
pnpm install
pnpm dev:api      # 终端 1：Worker（:8787，API 文档 /docs）
pnpm dev          # 终端 2：前端（:5173，/api 代理到 8787）
pnpm storybook    # 终端 3：Storybook（:6006）
```

首次跑 E2E 时：`pnpm exec playwright install chromium`。

## 测试分层

| 命令 | 层 |
|---|---|
| `pnpm test:unit` | ① 纯函数（node） |
| `pnpm test:stories` | ② 组件/页面行为（Chromium） |
| `pnpm test:service` | ③ 业务规则（无 HTTP） |
| `pnpm test:api` | ④ 路由与 OpenAPI 契约 |
| `pnpm e2e:regression` | ⑤b 主流程回归 |
| `pnpm test:all` | 以上全部 + lint + typecheck + tokens:check |

## 三根支柱

1. **让 AI 能安全改代码的分层约束**：只有对接层能接触数据，其余层可用纯 props 在 Storybook 渲染任意状态。
2. **从需求到上线的 skill 流水线**：审问需求 → 落 spec → 设计 → TDD → 分层测试 → 发布。
3. **文档即契约**：前端 Storybook 与后端 Scalar `/docs` 都由真源生成，不会腐烂。

## 项目边界

这是个人实践项目，**没有生产流量、没有多租户账号体系、没有上线部署**。当前仓库是实例化后的骨架：示例 Todo 代码已清除，领域表与治理能力随需求切片逐步落地。生产化缺口（状态外置、多管理员与 SSO、租户隔离、受控 migration）会在对应需求里记录。

## 相关文档

- `CONTEXT.md` — 术语表
- `.agents/skills/project-guide/` — 技术栈、分层、测试、部署规范
- `docs/adr/` — 架构决策记录
