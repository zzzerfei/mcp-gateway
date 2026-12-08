# 术语表

本文件只定义词汇，不含实现细节。改动架构时先在这里对齐术语，再写代码。

## 组件分层

- **Basics（基础组件）** —— 不含任何领域知识的最小可交互单元（Button、TextInput、
  Checkbox、IconButton）。判定标准：换一个完全不同的产品，能否原样复用。
  文件里出现网关领域字样（如 upstream / audit / tool）即违反本层定义。

- **Composites（复合组件）** —— 由多个 Basics 组合成的可复用模式，**仍然不含领域知识**
  （EmptyState、ErrorBanner、InlineCreateForm）。领域规则通过 props 注入而非内建。
  判定标准：一个记账应用能否原样复用。

- **Business（业务组件）** —— **可以**理解领域概念（可以 import `@app/shared` 的类型、
  可以知道什么叫"上游熔断"），但**不可以取数**。ToolEntry、UpstreamCard、AuditRow。
  这是最容易被破坏的一层：一旦它自己发起请求，就无法在 Storybook 里用纯 props 渲染。

- **Pages（页面）** —— 由上述三层拼装出的完整屏幕。**所有数据、状态、回调都从 props 进来**，
  包含 loading / error / empty 等每一种状态。因此在 Storybook 里可以复现任意状态。

- **模块（Module）** —— 页面的一个切片，**一个模块 = 一个独立数据源 + 一个对接层**。
  拆成两半：展示（`X.tsx`，全靠 props）与对接层（`index.tsx`，唯一取数处）。
  判定是否该拆模块目录：看页面有几个独立数据源；只有一个就不拆。
  三个模块各自 loading／error／retry，所以一个模块挂了不会拖垮整页。

- **对接层（Connector / 集成层）** —— **唯一允许接触数据的一层**，即模块的
  `index.tsx`。职责只有四件事：读路由状态、调用 query hooks、把服务端状态映射成
  展示组件的 props、把回调传下去。除了渲染一个展示组件不写任何 JSX ——
  出现条件渲染就说明逻辑放错了层。它没有自己的单测，由 **E2E** 覆盖。

## 后端分层

- **routes（路由层）** —— `routes/*.controller.ts`，只管 HTTP：方法分派、Guard 装配、
  状态码/响应体映射、Swagger 声明。不碰数据库、不写业务规则、不手写校验
  （Zod 管道已在 handler 之前挡掉非法输入）。**它是唯一知道状态码的一层。**

- **services（服务层）** —— 业务规则。代码里没有单独的 `services/` 目录：服务类按领域
  放在 `auth/`、`gateway/`、`governance/`，用 `@Injectable()` 注册。
  **禁止 import 任何 HTTP 类型**（`Request` / `Response` / 状态码 / Nest HTTP 异常 /
  Express 类型）。失败以类型化结果返回（`ServiceResult`），由 controller 决定映射成
  哪个状态码或响应体。收益：同一个 service 能被 MCP 传输、定时任务或一次性脚本复用。

- **repositories（仓储层）** —— **唯一访问数据库的地方**，查询走 Drizzle 而非
  SQL 字符串。返回**领域对象**（`apps/api/src/domain.ts` 的类型），不返回数据库行。
  "没找到"用 `null` 表达，不是 404。

- **schemas（契约层）** —— Zod schema，是 API 形状的**单一真源**：一份定义经
  `createZodDto` 同时产出运行时校验、TS 类型、Swagger DTO 元数据与交互式文档。
  只描述数据，不碰 HTTP 和数据库。

- **db/schema.ts（表定义）** —— Drizzle 的 Postgres 表定义，是**表结构的单一真源**：
  `db:generate` 由它生成 migration，`$inferSelect` 由它推导行类型，
  所以两者不可能互相漂移。只描述表结构，不碰 HTTP 和业务规则。

## 其他术语

- **协议包（`@app/shared`）** —— 跨端契约的单一真源。准入规则：**前后端都需要**才能进。
  只有前端要的视图模型留在 `apps/web`；只有后端要的数据库行类型留在 `apps/api`。
  必须保持零运行时依赖 —— 一旦引入 React 或 node 内置模块，另一端就用不了。

- **可执行契约** —— 后端没有 Storybook 那样的视觉画廊（接口不是视觉的），
  它的对应物是可执行契约：`/openapi.json`（机器可读）+ `/docs`（Swagger UI 交互式
  控制台）。两者都由做校验的那份 Zod schema 派生，所以**不会腐烂** —— 文档描述的
  行为必然就是真实行为。

- **Story 交互测试** —— 写在 story 的 `play()` 函数里的用户行为测试，由 `addon-vitest`
  在真实浏览器中执行。Storybook MCP 的 `run-story-tests` 只是**触发器和结果读取器**，
  它本身不能点击或输入（详见 [ADR 0001](docs/adr/0001-storybook-mcp-in-preview.md)）。

- **E2E** —— 起真实本地栈（一次性 Postgres + 编译后的 NestJS API + mock 上游 +
  Vite preview）后用真实浏览器驱动的测试。
  它是**唯一**覆盖对接层的一层：其他每层都 stub 掉一边（story 用 mock props，
  API 测试没有浏览器），中间的接线只有 E2E 会跑到。分两半：
  - **e2e:bot（⑤a）** —— spec 里的 BOT-n 用例，agent 用 chrome-devtools 在 `pnpm e2e:boot`
    的栈上逐条操作、截图。验证「这次的需求做对了吗」，跟着需求走，不进自动化套件。
  - **主流程回归（⑤b）** —— `tests/e2e/*.spec.ts`，Playwright 自动跑（`pnpm e2e:regression`）。
    验证「原来能用的还能用吗」。

- **上游健康度（三轴 + 复合状态）** —— 三个正交事实：`enabled`（管理员是否启用）、
  `lastStatus`（最近一次探活：`up` / `down` / `unknown`）、breaker（调用失败的运行态：
  `closed` / `half-open` / `open`）。列表展示的复合状态按优先级判定：
  `offline → breaker(open) → degraded(half-open 或 down) → unknown → healthy`。
  已下线的上游**不算降级**，熔断是运行态，探活结果**不是**熔断。判定规则实现在
  前端 Business 层的 `compute.ts`，因为它是领域知识而非取数：这正是本层"可以懂
  领域概念、但不可以取数"的实例。

- **测试密度分层** —— 各层写多少 `play()`：Basics 写全（含 a11y 断言）；
  Composites / Business 只写**组合特有**的行为，不重复测下层已覆盖的；
  Pages 写**用户旅程**；对接层不写。
