---
name: project-guide
description: 本项目的入口文档 —— 它是什么、技术栈、目录结构、AI Native 研发流程怎么跑。第一次接触这个仓库时先读它；需要架构细节转 architecture.md，需要流程细节转 ai-native-workflow.md。
---

# MCP 工具治理网关

MCP 工具治理网关：对上唯一 MCP Server，对下聚合 N 个上游，中间一条治理链
（鉴权 / RBAC / 限流 / 熔断 / 并发 / 审计 / 脱敏）。本文件定义代码怎么组织，
也定义**人和 AI 协作的研发流程**怎么跑。

## 这个项目解决什么问题

常见的脚手架只给你技术栈。本项目多给两样东西，而它们才是"AI Native"的实质：

1. **一套让 AI 能安全改代码的分层约束。** 每一层的职责用**目录边界**强制，而不是靠
   文档提醒。最关键的一条：**只有对接层能接触数据**，所以其余每一层都能用纯 props
   在 Storybook 里渲染出任意状态 —— 这既是给人的可预览性，也是给 AI 的可验证性。
2. **一套从需求到上线的 skill 流水线。** 审问需求 → 落 spec → 设计（线框图 + 设计系统）
   → TDD 开发 → 分层测试 → 发布，每一步都有对应的 skill，且明确了在哪一步该停下来等人确认。

前后端各有一个"文档即契约"的门面（Storybook 与 Swagger `/docs`），
两者都由真源（`DESIGN.md` 与 `db/schema.ts`）生成，所以不会腐烂。

## 技术栈

| 层面 | 选型 |
| --- | --- |
| 包管理 | pnpm 10 workspace（monorepo） |
| 前端 | React 19 · TanStack Router + Query · Tailwind 4 · react-icons · Vite 8 |
| 组件开发 | Storybook 10.5 + `@storybook/tanstack-react` |
| 组件测试 | `play()` + `@storybook/addon-vitest`（真实浏览器）+ `addon-a11y` |
| AI 接入 | `@storybook/addon-mcp`（preview 状态，取舍见 ADR 0001） |
| 后端 | NestJS 11 + Express 5 + Zod + Drizzle ORM + PostgreSQL 16（四层分层） |
| API 文档 | `@nestjs/swagger` 自动生成 + Swagger UI（`/docs`、`/openapi.json`） |
| 测试 | Vitest 4 · Supertest（真实 Postgres）· Storybook play · Playwright |

选型理由与已核实的版本约束（例如 TanStack 适配器要求 Vite ≥ 7、`@storybook/test`
已废弃需改用 `storybook/test`）写在 [architecture.md](./architecture.md)。

## 仓库结构

```
├── apps/
│   ├── web/          前端 SPA（组件三层 + 页面/模块 + 对接层）
│   └── api/          NestJS + Postgres（后端四层；Nginx 同 origin 提供 SPA 与 API）
├── packages/
│   └── shared/       跨端契约（前后端都需要才能进）
├── .agents/skills/   研发流程 skill（见下）—— 真身在这里
├── .claude/
│   ├── skills        → ../.agents/skills 的相对软链（Claude Code 从这里找 skill）
│   └── agents/       Engineer agent
├── AGENTS.md         给 Codex 等 agent 的入口规则（与 CLAUDE.md 逐字相同）
├── CLAUDE.md         给 Claude Code 的入口规则
├── docs/adr/         架构决策记录
├── docs/specs/       to-spec 产出的 spec
├── CONTEXT.md        术语表（分层定义的权威来源）
└── DESIGN.md         设计系统真源（token + 组件清单，由 design-system 生成）
```

## 三分钟跑起来

前置：一个可连的 PostgreSQL 16（本机安装或 Docker），以及 `DATABASE_URL`。

```bash
pnpm install
pnpm db:migrate                          # 建表（默认 postgres://localhost/mcp_gateway）
pnpm db:seed                             # 可选：bootstrap owner + 角色/设置 + mock 上游 + demo Key

pnpm --filter @app/api build
PORT=8787 pnpm --filter @app/api start   # 终端 1：API（:8787，文档在 /docs）
pnpm dev                                 # 终端 2：前端（:5173，/api、/docs 代理到 8787）
pnpm --filter @app/web storybook         # 终端 3：Storybook（:6006，MCP 在 /mcp）
```

`pnpm --filter @app/api mock:upstream` 起 mock 上游（:8788），seed 的 demo 上游指向它。
API **不能**走 `pnpm dev:api`：`tsx` 不生成 decorator metadata，Nest DI 会报
undefined dependency；先 `build` 再 `start`，根因见 [gotchas.md](./gotchas.md)。

两套"文档即契约"的门面，前后端各一个，且各自都有上游的真源：

| | 前端 | 后端 |
| --- | --- | --- |
| 门面 | Storybook `:6006` | Swagger UI `/docs` |
| 真源 | `DESIGN.md`（token + 组件清单） | `db/schema.ts` + Zod schema |
| 为什么不腐烂 | story 就是测试；token 与组件清单都来自 `DESIGN.md` | 文档由做校验的那份 schema 生成 |

`DESIGN.md` 由 `design-system` skill 产出与维护，是**视觉与组件清单的唯一真源** ——
Tailwind 的 `@theme` 由它生成，不要两头各写一份。

> 本项目**自带一份示例 `DESIGN.md`**（Phosphor：终端原生的暗色语言，等宽字体承载数据）。
> 它的每个颜色槽有亮/暗两份取值，`pnpm tokens` 生成 `@theme` 与 `:root` / `:root.dark`
> 两段，`pnpm tokens:check` 查漂移（已挂进 `test:all`）。起新项目时跑一次
> `design-system` 重新定稿，再 `pnpm tokens` 同步。没有该文件时这两条命令会跳过。

验证一切正常：

```bash
pnpm test:all     # lint + tokens + typecheck + 单元/API + story + 主流程回归（约 1-2 分钟）
```

五个测试层各有独立入口，按需单跑：

| 命令 | 层 | 耗时 |
| --- | --- | --- |
| `pnpm test:unit` | ① 纯函数（node） | ~10ms |
| `pnpm test:stories` | ② 组件/页面行为（Chromium） | ~30s |
| `pnpm test:service` | ③ 业务规则（无 HTTP；global setup 起一次性 Postgres） | ~2s |
| `pnpm test:api` | ④ 路由与 OpenAPI 契约（真实 AppModule + 一次性 Postgres） | ~2s |
| `pnpm e2e:boot` + chrome-devtools | ⑤a e2e:bot（spec 的 BOT 用例，agent 逐条跑） | 按用例数 |
| `pnpm e2e:regression` | ⑤b 主流程回归（Playwright） | ~40s |

`pnpm test` = ①③④（所有非浏览器测试）；`pnpm test:all` 含 ⑤b、不含 ⑤a。分层依据见
[testing.md](./testing.md)。

设计令牌：`pnpm tokens` 从 `DESIGN.md` 生成 `@theme`、`pnpm tokens:check` 查漂移
（已挂进 `test:all`；没有 `DESIGN.md` 时两条都跳过）。

代码质量：`pnpm lint` 检查、`pnpm lint:fix` 自动修、`pnpm format` 只格式化。
提交时 pre-commit 会自动对暂存文件跑一遍，push 前跑 typecheck。
**单文件超过 500 行会直接报错** —— 这条硬约束由 Biome 强制，见
[code-standards.md](./code-standards.md)。
`pnpm e2e:boot` 起真实本地栈并停在前台（一次性 Postgres，停栈即停；临时目录交给
操作系统回收），供人或 agent 用 chrome-devtools 探查；多个栈并行用
`E2E_SLOT=<n>` 错开端口。

部署与上线后运维：在常驻 worktree 里 `docker compose build && docker compose up -d`
（API 容器启动先跑 `node dist/db/migrate.js`），日志、回滚与数据恢复见
[deployment.md](./deployment.md) 与 [operations.md](./operations.md)。compose 固定
单副本：进程内状态不跨实例（见 [architecture.md](./architecture.md) 的「单实例前提」）。

## AI Native 研发流程

完整说明见 [ai-native-workflow.md](./ai-native-workflow.md)。一句话版本：

```
审问需求 → 落 spec → 全景线框图 → 设计系统 → 开发 → 测试 → 发布
```

编排者是 `ai-native-workflow` skill。**设计与开发不是每个需求都跑全** —— 跑哪些由
spec 里定下的「涉及层与路径」决定（纯后端需求整段跳过设计）。

**先按需求大小选流程**：大需求走 `ai-native-workflow`；小功能（现有组件能拼、无设计选择）
走 `feature-loop`；修 bug 走 `bugfix-loop`。三条共用分支流
（feature worktree → develop → stage；production 只收单个已验收分支）和发布后 runbook。

配套 skill：

| 阶段 | Skill |
| --- | --- |
| 审问 | `grilling` / `grill-me` / `grill-with-docs` |
| 落 spec | `to-spec` |
| 设计 | `product-wireframe`（信息结构）→ `design-system`（视觉 + `DESIGN.md`） |
| 开发 | `Engineer` agent，按需调 `storybook-ui` / `backend-slice` / `page-integration` |
| 小功能 / bug | `feature-loop` / `bugfix-loop`（两道人工闸门的精简闭环） |
| 贯穿 | `tdd`（五层接缝的跑法）、`worktree-manager`（worktree 与分支命名）、`codebase-design`（模块设计词汇）、`domain-modeling`（术语表与 ADR） |

**画布是这套流程的必选项**，不是可选装饰 —— spec review、开发报告、stage 测试报告
都画在画布上：

- `excalidraw-diagram` —— 在实时画布上画架构图、流程图、报告
- `product-wireframe` —— 信息结构线框设计（先出 3 个结构性分歧方案供选择）
- `design-system` —— 视觉设计系统（画布上排 3 版方案，定稿写入根 `DESIGN.md`）

三者都需要 `canvas-agents` CLI 在 PATH 上（从 CanvasAgents 仓库跑
`npm run install:agent-tools` 安装）。`excalidraw-diagram` 的渲染器依赖用
`uv sync` 从 `references/uv.lock` 重建，venv 不入库。

## 相关文档

- [architecture.md](./architecture.md) —— **总览**：技术栈约束、文件结构，并索引下面各篇
- [frontend-architecture.md](./frontend-architecture.md) —— 前端分层：组件三层 + 模块 + 对接层
- [backend-architecture.md](./backend-architecture.md) —— 后端四层与可执行契约
- [code-standards.md](./code-standards.md) —— 注释准则、各层准入检查表、命名与无障碍约定
- [testing.md](./testing.md) —— 五层测试的职责、命令与分界
- [deployment.md](./deployment.md) —— Docker Compose 三容器、单 origin、常驻 worktree、首次部署与 secret
- [operations.md](./operations.md) —— 上线后：观察清单、让 AI 查日志、修复还是回滚、三根恢复杠杆
- [gotchas.md](./gotchas.md) —— 踩坑日志：上游文档和实际不一致的地方，升级依赖前必读
- [ai-native-workflow.md](./ai-native-workflow.md) —— skill 流水线的完整说明与使用方式
- [../../../CONTEXT.md](../../../CONTEXT.md) —— 术语表
- [../../../docs/adr/](../../../docs/adr/) —— 架构决策记录
