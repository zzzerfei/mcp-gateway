# 代码规范

总览见 [architecture.md](./architecture.md)。分层的完整规范见
[frontend-architecture.md](./frontend-architecture.md) 与
[backend-architecture.md](./backend-architecture.md)。

**注释写"为什么"，不写"是什么"。** 代码本身说明它在做什么；注释解释为什么这样做、
以及不这样做会怎样。本仓库的注释密度就是范例，照它写。

## 哪些由工具拦，哪些靠 review

**先分清这个**，否则你会以为 lint 过了就没问题：

| | 谁来管 | 违反时 |
| --- | --- | --- |
| 单文件 ≤ 500 行 | Biome `noExcessiveLinesPerFile` | **报错**，commit 前就被拦 |
| 格式（缩进、引号、换行、行宽 100） | Biome formatter | pre-commit 自动改掉 |
| import 顺序 | Biome assist | pre-commit 自动改掉 |
| `any`、非空断言 `!`、未用变量等 | Biome recommended 规则 | 报错或警告 |
| a11y 的部分规则 | Biome a11y 规则 | 警告 |
| **分层准入（下面那张表）** | **人 / AI review** | 没有工具会拦 —— 这正是它危险的地方 |
| 注释写"为什么"而不是"是什么" | 人 / AI review | 同上 |

**工具拦不住分层错误。** 把 `useQuery` 写进 Business 组件，Biome 一句话都不会说 ——
它能跑、能过类型检查、格式也漂亮。所以下面这张表是 review 时必须逐条对照的，
它覆盖的正是自动化查不到的那一类问题。

命令：`pnpm lint`（检查）、`pnpm lint:fix`（能自动修的都修掉）、
`pnpm format`（只格式化）。`pnpm test:all` 的第一步就是 lint。

## 每层的准入检查

review 时逐条对照：

| 层 | 禁止出现 |
| --- | --- |
| `basics/` `composites/` | 领域词汇、`@app/shared` 导入、任何取数 |
| `business/` | 任何取数（`useQuery` / `fetch` / `api/` 导入） |
| `pages/<页面>/index.tsx` | 任何取数（它只做布局，取数在模块里） |
| `pages/<页面>/<模块>/<展示>.tsx` | 任何取数 |
| `pages/<页面>/<模块>/index.tsx`（对接层） | 除渲染一个展示组件之外的 JSX |
| `api/routes/*.controller.ts` | 数据库访问、业务规则、手写校验 |
| 业务服务（`api/auth/`、`api/gateway/`、`api/governance/` 的 `*.service.ts`） | HTTP 类型（Request / Response / 状态码 / Nest HTTP 异常 / Express 类型） |
| `api/repositories/` | HTTP 概念；导出数据库行类型 |
| `api/db/schema.ts` | HTTP、业务规则 |
| `api/schemas/` | HTTP、SQL |
| `packages/shared` | 运行时依赖、React、node 内置模块 |

注意 `pages/` 下有两类文件，禁止项不同：页面与模块的**展示**组件不许取数，
而模块的 `index.tsx` **正是**取数层。笼统说"`pages/` 不许取数"是错的。

后端的业务服务没有单独的 `services/` 目录：它们按领域放在 `auth/`、`gateway/`、
`governance/`，用 `@Injectable()` 注册。准入规则与"services 层"完全相同。

**其他约定**：

- 用原生可交互元素（真的 `<input type=checkbox>`），别用 styled div —— 键盘、
  焦点、无障碍树都是免费的。
- 图标按钮必须有 `aria-label`；装饰性图标加 `aria-hidden`。
- 错误状态必须**程序可读**（`role="alert"` + `aria-invalid`），不能只靠颜色。
- 时间相关的组件收可选 `now` prop，默认真实时钟（原因见测试方案）。
- 样式只用 Tailwind 工具类；颜色只来自 `styles.css` 的 `@theme` 令牌，不写字面色值。
- 所有的代码文件不能超过 500行，超出则需要进行功能职责的拆分
- 所有组件采用大驼峰写法，所有非组件的文件夹或者文件名字单词之间采用 - 连接
- commit message 用英文。

