---
name: tdd
description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", or wants integration tests.
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: what a good test is, where tests go, the anti-patterns, and the rules of the loop. Every section applies on every cycle — consult them before and during the loop, not after.

When exploring the codebase, read `CONTEXT.md` (if it exists) so test names and interface vocabulary match the project's domain language, and respect ADRs in the area you're touching.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification — "user can checkout with valid cart" tells you exactly what capability exists — and survives refactors because it doesn't care about internal structure.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Seams — where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without reaching inside. Tests live at seams, never against internals.

**Test only at pre-agreed seams.** Before writing any test, write down the seams under test and confirm them with the user. No test is written at an unconfirmed seam. You can't test everything — agreeing the seams up front is how testing effort lands on the critical paths and complex logic instead of every edge case.

Ask: "What's the public interface, and which seams should we test?"

When the shape of that interface is itself in question — how deep the module is, where the seam belongs, what the interface should expose — use the `/codebase-design` skill for the vocabulary. It is the shared source of the module, interface, depth, seam, adapter, leverage and locality terms, and it is a reference to consult, not a session to run.

## Anti-patterns

- **Implementation-coupled** — mocks internal collaborators, tests private methods, or verifies through a side channel (querying the database instead of using the interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological** — the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth — a known-good literal, a worked example, the spec.
- **Horizontal slicing** — writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead — one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it. Don't anticipate future tests or add speculative features.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Refactoring is not part of the loop.** It belongs to the review stage (see the `code-review` skill), not the red → green implementation cycle.

---

# 本仓库特定部分

以上是通用 TDD 规则。以下是本仓库的接缝分层与命令，**动手前先读**。

## 本仓库的接缝在哪

五层。`to-spec` 阶段确认的接缝落在哪一层，就用哪一层的命令跑循环。

| 层 | 位置 | 整层跑 | 单文件跑（内循环用这个） |
| --- | --- | --- | --- |
| ① 纯函数单元 | `apps/web/src/**/*.test.ts` | `pnpm test:unit` | `pnpm --filter @app/web exec vitest run --project=unit <file>` |
| ② Story 交互 | `**/*.stories.tsx` 的 `play()` | `pnpm test:stories` | `pnpm --filter @app/web exec vitest run --project=storybook <file>` |
| ③ 服务层 | `apps/api/test/*-service.test.ts` | `pnpm test:service` | `pnpm --filter @app/api exec vitest run <file>` |
| ④ 路由/契约 | `apps/api/test/*.test.ts`（非 `-service`） | `pnpm test:api` | `pnpm --filter @app/api exec vitest run <file>` |
| ⑤a e2e:bot | spec 的「e2e:bot 用例」 | `pnpm e2e:boot` + chrome-devtools 逐条跑 | 只跑那一条 BOT 用例 |
| ⑤b 主流程回归 | `tests/e2e/*.spec.ts` | `pnpm e2e:regression` | `pnpm e2e:regression --grep "<用例名>"` |

选哪一层：**纯计算 → ①；组件行为 → ②；业务规则 → ③；状态码与契约 → ④；
对接层、缓存失效、真实持久化 → ⑤a（本需求）/ ⑤b（守住已有主流程）**。分类依据与传统三分法的对应见
`project-guide/testing.md`。

**红→绿循环跑单文件**，别每次跑全量。全量留到本轮切片做完再跑一次：

```bash
pnpm test:all     # lint + tokens:check + typecheck + ①③④ + ② + ⑤b（不含 ⑤a）
```

## 各层怎么选

- **纯逻辑优先下沉到 ①。** 例如聚合函数 `summarize` 与组件分开导出，就是为了能在
  node 里测，不必起浏览器 —— 新写领域计算时照这个模式来。
- **① 和 ② 不要测同一个数值。** 分界是"这条断言下不下得到 node"：算术边界归 ①，
  「结果有没有真的渲染出来 / 无障碍属性对不对」归 ②。
  组件里没有可抽离的纯逻辑时（Basics、Composites 基本都是），**根本不写 ①**
  —— 为了凑单测硬拆渲染逻辑是反向的。
- **组件行为一律用 `play()`**，不要用 render + 手写 DOM 断言。story 同时是文档、
  是测试、也是 MCP 能读到的上下文。
- **业务规则测在服务层**，不要绕到路由去测 —— 服务层测试不需要构造 Request，
  也不会因为状态码改了而红。`test/upstream-service.test.ts` 是范例：整个文件没有
  Request / Response / 状态码。
- **改了 schema 或路由就必须落 API 测试**，且跑真实 D1（migration 自动应用）。
- **改了接口形状要看契约测试**：`test/openapi.test.ts` 对 `/openapi.json` 做断言，
  加了没 schema 的路由、或改了字段名，它会红。
- **动了对接层、query hooks 或缓存失效，必须跑 e2e:bot。** 那些代码在别的层里都被
  stub 掉了 —— story 用 mock props，API 测试没有浏览器。E2E 是唯一会跑到它们的地方。
  动到了主流程，再加跑 `pnpm e2e:regression`。

## E2E 的节奏与纪律

**⑤a e2e:bot**：切片做完后，挑一个空 slot 用 `E2E_SLOT=<n> pnpm e2e:boot` 起栈
（后台任务跑，等输出 `READY`），再按 spec「e2e:bot 用例」一节**逐条**用 chrome-devtools 操作：
每条照写好的步骤做、对照预期、留截图，结果按 BOT 编号写进开发报告。
**不要当内循环用**，也不要跳过没过的那条去跑下一条 —— 没过就回到对应的层修。
模拟指针交互时，dispatch 目标用 `document.elementFromPoint(x, y)` 选，
手选元素会测到真实鼠标到不了的路径（假绿）。

**⑤b 主流程回归**：`pnpm e2e:regression` 起真实 wrangler + vite（约 30-40s 一轮），
已挂进 `pnpm test:all`；调查失败时 `--grep "<用例名>"` 单跑。

两种都跑在**一次性数据库**上（每次启动新建、停栈即删），不会碰到主检出
`apps/api/.wrangler` 里 `pnpm dev:api` 的数据。端口被占就换 slot，**不要 kill 占用者**
（理由见 `project-guide/testing.md`）。

写回归用例时的两个纪律：

- **每个 spec 前调 `POST /api/test/reset` 清空所有表。** 走公开 API 逐个删上游工具
  **清不掉审计日志**（那是历史，设计如此），于是审计日志跨 spec 累积，
  断言开始命中多个元素。这个坑就是这么被发现的。
- **选择器要按模块作用域。** 同一个标题会同时出现在列表和审计日志里 ——
  那是多模块页面正常工作的表现，所以断言必须说清是哪个模块
  （`page.getByLabel("上游工具清单").getByText(…)`）。

## story 交互测试的节奏

`pnpm test:stories` 要起浏览器，整轮约 30s —— 比单元层慢，但远快于传统 E2E，
所以它**可以**当内循环用；单个文件更快：

```bash
pnpm --filter @app/web exec vitest run --project=storybook <story 文件>
```

## 三个容易踩的坑

- **时间相关的断言必须注入时钟。** 组件内部直接读 `Date.now()` 会让固定日期的 story
  在该日期过后**静默停止**测试对应分支（逾期判断就踩过）。收一个可选的 `now` prop。
- **带计数徽标的控件，可访问名会包含计数。** `getByRole("tab", { name: "已完成" })`
  在渲染成「已完成 2」时匹配不到 —— 用正则。
- **校验失败现在是 400 而不是自定义状态码。** 校验由 schema 层统一完成，
  错误体是 `{ error, fields }`。写路由测试时别再假设手写校验的状态码。

## 跟 seams 那一节的衔接

上面通用部分说「没确认的接缝不写测试」。在本项目里，**接缝已经在 `/to-spec` 第 2 步
跟用户确认过了**，写在 spec 的「测试决策」一节。所以：

- 照着 spec 里已确认的接缝写测试，**不要**重新问一遍
- 如果实现过程中发现那个接缝选错了，**停下来告诉用户**，别自己换一个接着写 —— 
  接缝变了意味着 spec 的验收标准也要跟着改
