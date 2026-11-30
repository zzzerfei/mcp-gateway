# 架构

入口文档见 [SKILL.md](./SKILL.md)。**本文是总览**：技术栈约束与文件结构，
其余各篇在下方按主题索引。

## 一、核心技术栈

选型的共同标准是**单一真源**：一份定义派生出多个产物，就不会有两份手写的东西互相
漂移。前端是 Zod 与 Storybook，数据层是 Drizzle —— 同一个原则在不同位置的应用。

### 工程底座

| 用途 | 选型 | 版本 | 为什么是它 |
| --- | --- | --- | --- |
| 包管理 | pnpm workspace | 10.x | monorepo 里各包可用不同版本的同一依赖（前端吃 Vite 8，后端按 Cloudflare 的兼容矩阵走），互不绑架 |
| 语言 | TypeScript | 5.9 | 刻意没上 7.x：那是有破坏性变更的大版本，生态尚未沉淀 |
| 测试运行器 | Vitest | 4.1 | 一个运行器覆盖 node、浏览器、workerd 三种环境，配置与心智只有一套 |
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
| 运行时 | Cloudflare Workers | — | 边缘部署；一个 origin 同时提供 SPA 与 API，因此两端都不需要 CORS 代码 |
| Web 框架 | Hono | 4.13 | Workers 生态的事实标准，极轻量；app 本身就是 fetch handler，能直接丢进测试 |
| 契约与校验 | Zod + `@hono/zod-openapi` | 4.4 / 1.5 | 一份 schema 同时产出**校验、TS 类型、OpenAPI spec、交互式文档**，四者不可能不一致 |
| API 文档 | Scalar | 0.11 | `/docs` 交互式控制台，是后端版的 Storybook |
| 数据库 | Cloudflare D1 | — | SQLite 语义，与 Workers 同源 |
| ORM | Drizzle | 0.45 | `db/schema.ts` 一份定义生成 migration **并**推导行类型；改列名是编译错，不是线上事故 |
| 后端测试 | vitest-pool-workers | 0.21 | 测试跑在真实 workerd + 真实 D1 上，不是 mock |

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
│   │   │   ├── api/              client.ts（唯一 fetch）+ query hooks
│   │   │   ├── routes/           文件式路由
│   │   │   ├── mocks/            story 固定数据
│   │   │   └── styles.css        Tailwind @theme 设计令牌
│   │   └── .storybook/
│   └── api/
│       ├── src/
│       │   ├── index.ts          app 装配 + /openapi.json + /docs
│       │   ├── routes/           HTTP + OpenAPI 声明
│       │   ├── services/         业务规则（不含 HTTP）
│       │   ├── repositories/     唯一访问数据库的地方
│       │   ├── db/schema.ts      Drizzle 表定义（表结构的真源）
│       │   └── schemas/          Zod 契约（校验+类型+文档同源）
│       ├── migrations/           由 db:generate 从 schema.ts 生成
│       ├── test/                 真实 D1 测试 + 契约测试
│       └── wrangler{,.staging,.production}.jsonc   本地/测试 · staging · production
├── packages/shared/src/index.ts  跨端契约
└── tests/e2e/                    boot.ts 起真实栈（一次性 D1）+ ⑤b 主流程回归用例
```

## 三、前端架构

见 [frontend-architecture.md](./frontend-architecture.md)。核心一句：
**数据从上往下流，只在对接层进来**，箭头只有一个方向。

## 四、后端架构

见 [backend-architecture.md](./backend-architecture.md)。核心一句：
**四层，依赖只指向内部** —— routes 只管 HTTP，services 不许 import HTTP 类型，
repositories 是唯一访问数据库的地方，`db/schema.ts` 是表结构的真源、
`schemas/` 是校验/类型/文档的单一真源。

## 五、代码规范

见 [code-standards.md](./code-standards.md) —— 注释准则、每层的准入检查表、
命名与无障碍约定。

## 六、测试方案

见 [testing.md](./testing.md) —— 五层测试的职责与命令、与传统三分法的对应、
各层的密度与分界。

## 七、部署方案

见 [deployment.md](./deployment.md) —— 单 origin 架构、三份 wrangler 配置、首次部署步骤、构建顺序；
上线后的观察与回滚见 [operations.md](./operations.md)。
