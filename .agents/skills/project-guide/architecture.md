# 架构

入口文档见 [SKILL.md](./SKILL.md)。**本文是总览**：技术栈约束与文件结构，
其余各篇在下方按主题索引。

## 一、核心技术栈

选型的共同标准是**单一真源**：一份定义派生出多个产物，就不会有两份手写的东西互相
漂移。前端是 Zod 与 Storybook，数据层是 Drizzle —— 同一个原则在不同位置的应用。

### 工程底座

| 用途 | 选型 | 版本 | 为什么是它 |
| --- | --- | --- | --- |
| 包管理 | pnpm workspace | 10.33 | monorepo 里各包可用不同版本的同一依赖（前端吃 Vite 8，后端吃 NestJS 11），互不绑架 |
| 语言 | TypeScript | 5.9 | 刻意没上 7.x：那是有破坏性变更的大版本，生态尚未沉淀 |
| 测试运行器 | Vitest | 4.1 | 一个运行器覆盖 node 与真实 Chromium 两种环境；后端测试连一次性真实 Postgres |
| Lint + 格式化 | Biome | 2.5 | 一个工具做完 eslint + prettier 两件事，没有两套配置要互相迁就；Rust 实现，全仓扫一遍 ~200ms，所以能放进 pre-commit 而不惹人烦 |
| Git 钩子 | husky + lint-staged | 9 / 17 | pre-commit 只处理暂存文件，pre-push 跑 typecheck |

### 前端 `apps/web`

| 用途 | 选型 | 版本 | 为什么是它 |
| --- | --- | --- | --- |
| UI | React | 19.2 | — |
| 构建 | Vite | 8.2 | Storybook 的 TanStack 适配器要求 ≥ 7 |
| 路由 | TanStack Router | 1.170 | 文件式路由 + **类型化的 search 参数**：筛选状态放进 URL 后，`Link` 会强制你传参，漏传是编译错而不是运行时空白页 |
| 数据获取 | TanStack Query | 5.101 | 缓存、失效、loading/error 三态，都是对接层真正需要的东西 |
| 样式 | Tailwind | 4.3 | v4 是 Vite 插件，无 `postcss.config`／`tailwind.config`；设计令牌写在 `@theme`，改一个令牌上面所有层跟着变 |
| 图标 | react-icons | 5.7 | — |
| 复杂交互原语 | Radix UI（单包 `radix-ui`） | 1.6 | 只在 Select/Modal/Popover 这类"自己写必然写出无障碍缺陷"的组件上用，样式仍是自己的 Tailwind。判定规则见 [frontend-architecture.md](./frontend-architecture.md) |
| 动画 | Motion | 13.1 | ~6000 万周下载（含 `framer-motion` 别名）；有官方 **llms.txt + 托管 MCP + agent skill**，是这一类里 AI 工具链最完整的 |
| CSS 关键帧 | tw-animate-css | 1.4 | Tailwind 4 自己不带 enter/exit 工具类，而旧的 `tailwindcss-animate` 是给 Tailwind 3 的 JS 插件写的（已停更） |
| 组件开发与文档 | Storybook | 10.5 | story 同时是**文档、测试、以及 MCP 能读到的上下文** —— 一份东西三个用途 |
| 组件测试 | `play()` + addon-vitest | 10.5 | 交互测试跑在真实 Chromium 里，而不是 jsdom 的近似环境 |
| 无障碍检查 | addon-a11y | 10.5 | 违规项直接出现在测试结果里，不需要人另外去点 |
| AI 接入 | addon-mcp | 0.7（preview） | 让 agent 能读 story 索引、读文档、触发测试。**处于 preview**，取舍见 [ADR 0001](../../../docs/adr/0001-storybook-mcp-in-preview.md) |

### 后端 `apps/api`

| 用途 | 选型 | 版本 | 为什么是它 |
| --- | --- | --- | --- |
| 运行时 | Node.js | 22（容器；本机 ≥ 20） | 常驻进程：需要进程内治理状态、原始 HTTP 流与 `pg_dump` 子进程。放弃 Cloudflare 的理由见 [ADR 0004](../../../docs/adr/0004-no-cloudflare.md) |
| Web 框架 | NestJS + Express | 11 / 5 | Controller、Guard、Pipe、生命周期都是显式的一层；`@Req()/@Res()` 拿得到 Express 原始 req/res，MCP 的 SSE 与裸 body 才做得了 |
| 契约与校验 | Zod + 自研 `createZodDto` / `ZodValidationPipe` | 4.4 | 一份 schema 同时产出**运行时校验、TS 类型、Swagger DTO 元数据**，三者不可能不一致 |
| API 文档 | `@nestjs/swagger`（Swagger UI） | 11 | `/docs` 交互式控制台 + `/openapi.json` 机器契约，与运行时共用同一份 decorator 元数据 |
| 数据库 | PostgreSQL | 16 | 多用户、事务、备份/恢复都成熟；Docker Compose 单机即可生产化 |
| ORM | Drizzle | 0.45 | `db/schema.ts` 一份定义生成 migration **并**推导行类型；改列名是编译错，不是线上事故 |
| 数据库驱动 | node-postgres（`pg`） | 8 | Drizzle 的 node-postgres adapter；连接池建在 `db/database.module.ts` |
| 鉴权 | jose + `node:crypto` | 6.1 | JWT 控制面 Cookie、API Key 哈希、凭据 AES-256-GCM 加密 |
| 邮件 | nodemailer | 7 | 验证码邮件；QQ/163 SMTP 授权码即可，无付费服务 |
| 后端测试 | Vitest + Supertest | 4.1 / 7.1 | 服务层用 Nest `TestingModule`；路由层直接打真实 `AppModule`，库是一次性真实 Postgres |

### 端到端

| 用途 | 选型 | 版本 | 为什么是它 |
| --- | --- | --- | --- |
| E2E | Playwright | 1.62 | 组件测试已经在用它的浏览器，E2E 复用同一套，没有第二个浏览器栈 |

### 刻意没有引入的

- **状态管理库**（Redux/Zustand 等）—— 服务端状态归 TanStack Query，UI 状态用
  `useState` 足够。真需要跨模块共享时再引，不预先付这个复杂度。
- **组件库**（MUI/antd 等）—— 模板要示范的正是**如何自建分层组件**；引一套现成的，
  Basics 层就没有存在意义了。
- **DDD 那一整套形式**（实体／值对象／聚合根）—— 只借了依赖倒置这条约束，
  理由见 [backend-architecture.md](./backend-architecture.md)。

### 单实例前提

会话、令牌桶、三态熔断、并发槽在 `GovernanceState` 接口后面
（`governance/state.ts` 与 `InMemoryGovernanceState`）；上游探活的失败计数在
`gateway/upstream-manager.service.ts` 的进程内 Map 里。因此：

- compose **固定一个 `api` 副本**。不要把 `/mcp` 或 `/api` 轮询到多个 API 容器 ——
  会话查不到、限流计数分裂、熔断各自为政。
- 水平扩展前先实现 `GovernanceState` 的 Redis 版本（业务代码只依赖接口与
  `GOVERNANCE_STATE` 注入令牌），并把上游探活计数一并外置。这就是
  [ADR 0003](../../../docs/adr/0003-backend-runtime.md) 的复审条件。

### 升级依赖之前

**先读 [gotchas.md](./gotchas.md)。** 那里记着这套组合里所有"上游文档和实际不一致"
的地方 —— 每一条都是实际踩过、并且**只看官方文档不会知道**的。

## 二、文件结构

```
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── components/{basics,composites,business}/<组件>/
│   │   │   ├── pages/<页面>/     index.tsx 布局 + <模块>/ 切片
│   │   │   │                     模块的 index.tsx 是唯一取数层
│   │   │   ├── api/              client.ts（唯一 fetch）+ 各域的 query hooks 与缓存键
│   │   │   ├── routes/           文件式路由
│   │   │   ├── mocks/            story 固定数据
│   │   │   └── styles.css        Tailwind @theme 设计令牌（由 DESIGN.md 生成）
│   │   └── .storybook/
│   └── api/
│       ├── src/
│       │   ├── main.ts           bootstrap：关默认 body parser，/api 挂 JSON，全局 Zod 管道
│       │   ├── app.module.ts     Nest 模块装配（controllers + providers）
│       │   ├── config.ts         env 读取；production 缺 DATABASE_URL 直接拒绝启动
│       │   ├── common/           ServiceResult / 错误码 / 日志 / 安全文案 / 事件循环
│       │   ├── db/
│       │   │   ├── schema.ts     Postgres 表定义（**表结构的真源**）
│       │   │   ├── database.module.ts  连接池 + Drizzle 实例（DATABASE 注入令牌）
│       │   │   └── migrate.ts    drizzle migrator；db:migrate 与容器启动共用
│       │   ├── domain.ts         领域对象（数据库行不越出 repository）
│       │   ├── repositories/     唯一访问数据库的地方
│       │   ├── schemas/          Zod 契约 + createZodDto（校验 / 类型 / Swagger 同源）
│       │   ├── auth/             登录 / JWT / API Key / RBAC / 守卫 / 邮件
│       │   ├── gateway/          注册表 / 上游管理 / 治理路由 / SSRF
│       │   ├── governance/       限流 / 熔断 / 并发 / 审计 / 脱敏 / 报表 / 设置 / 备份
│       │   ├── transport/        MCP Controller（手写 JSON-RPC + SSE + 原始 body）
│       │   ├── routes/           REST Controller + Swagger 声明（*.controller.ts）
│       │   └── seed.ts           幂等 seed（bootstrap owner、角色、设置、mock 上游、demo Key）
│       ├── migrations/           由 db:generate 从 schema.ts 生成
│       ├── scripts/              mock-mcp-server.ts（开发与 E2E 用）
│       └── test/                 Nest TestingModule 服务测试 + Supertest 路由测试
├── packages/shared/src/index.ts  跨端契约（前后端都需要才进）
├── tests/e2e/                    boot.ts 起真实栈（一次性 Postgres）+ Playwright 回归
├── Dockerfile                    API 多阶段镜像（Node 22 + pg_dump）
├── Dockerfile.web                SPA 构建 + Nginx 镜像
├── docker-compose.yml            postgres / api / nginx
├── nginx.conf                    单 origin 静态托管与反代
└── .env.example                  部署变量占位符（不含真实 secret）
```

`auth/`、`gateway/`、`governance/` 里被 `@Injectable()` 标注的 `*.service.ts`
就是后端架构里的 **services 层** —— 按领域归目录，而不是再套一个 `services/`。
约束不变：不 import HTTP 类型，业务失败用 `ServiceResult` 表达。

### 常用命令

| 目的 | 命令 |
| --- | --- |
| 建表 / seed | `pnpm db:migrate` · `pnpm db:seed`（默认连 `DATABASE_URL`） |
| API（本地） | `pnpm --filter @app/api build` → `PORT=8787 pnpm --filter @app/api start` |
| 前端 | `pnpm dev`（Vite `:5173`，代理 `/api`、`/docs`、`/openapi.json` 到 `:8787`） |
| Storybook | `pnpm --filter @app/web storybook`（`:6006`） |
| 全量验证 | `pnpm test:all` |
| 单层测试 | `pnpm test:unit` · `pnpm test:stories` · `pnpm test:service` · `pnpm test:api` |
| 真实栈 | `pnpm e2e:boot`（⑤a 用）· `pnpm e2e:regression`（⑤b） |

API 不能用 `pnpm dev:api`（`tsx` 不生成 decorator metadata，Nest DI 会失败）；
先 `build` 再 `start`，原因见 [gotchas.md](./gotchas.md)。

## 三、前端架构

见 [frontend-architecture.md](./frontend-architecture.md)。核心一句：
**数据从上往下流，只在对接层进来**，箭头只有一个方向。

## 四、后端架构

见 [backend-architecture.md](./backend-architecture.md)。核心一句：
**四层，依赖只指向内部** —— controllers 只管 HTTP，业务服务不许 import HTTP 类型，
repositories 是唯一访问数据库的地方，`db/schema.ts` 是表结构的真源、
`schemas/` 是校验/类型/文档的单一真源。

## 五、代码规范

见 [code-standards.md](./code-standards.md) —— 注释准则、每层的准入检查表、
命名与无障碍约定。

## 六、测试方案

见 [testing.md](./testing.md) —— 五层测试的职责与命令、与传统三分法的对应、
各层的密度与分界。

## 七、部署方案

见 [deployment.md](./deployment.md) —— Docker Compose 三容器（Nginx / NestJS / Postgres）、
单 origin、首次部署与 secret、日常发布；上线后的观察与回滚见
[operations.md](./operations.md)。
