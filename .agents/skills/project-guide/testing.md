# 测试方案

总览见 [architecture.md](./architecture.md)。红→绿循环的节奏与单文件跑法见
`tdd` skill。

五层，各有明确职责、各有独立入口（第 ⑤ 层分 ⑤a / ⑤b 两半，见表下）。跑法与节奏见 `tdd` skill。

| # | 层 | 位置 | 命令 | 覆盖什么 | 环境 | 一轮耗时 |
| --- | --- | --- | --- | --- | --- | --- |
| ① | 纯函数单元 | `apps/web/src/**/*.test.ts` | `pnpm test:unit` | 领域计算、聚合 | node | ~10ms |
| ② | Story `play()` | `**/*.stories.tsx` | `pnpm test:stories` | 组件/模块/页面的用户行为 + a11y | 真实 Chromium（mock 数据） | ~30s |
| ③ | 服务层 | `apps/api/test/*-service.test.ts` | `pnpm test:service` | 业务规则（**无 HTTP**） | workerd + 真实 D1 | ~2s |
| ④ | 路由 / 契约 | `apps/api/test/*.test.ts`（非 `-service`） | `pnpm test:api` | 状态码、校验、OpenAPI 文档 | workerd + 真实 D1 | ~2s |
| ⑤a | e2e:bot | spec 的「e2e:bot 用例」一节 | `pnpm e2e:boot` + chrome-devtools | **本需求**的验收标准，含对接层、缓存失效、真实持久化 | 真实浏览器 + API + Postgres（一次性库） | 按用例数 |
| ⑤b | 主流程回归 | `tests/e2e/*.spec.ts` | `pnpm e2e:regression` | **稳定主流程**不被新改动打坏 | 同上（Playwright 驱动） | ~40s |

⑤ 拆成两半，因为它们回答的是两个问题：

- **⑤a e2e:bot** 回答「**这次的需求做对了吗**」。用例从 spec 的验收标准派生（BOT-n），
  由 agent 用 chrome-devtools 在 `e2e:boot` 起的真实栈上逐条操作、截图。它跟着需求走，
  不进自动化套件。
- **⑤b 主流程回归** 回答「**原来能用的还能用吗**」。只收稳定的主流程，由 Playwright 自动跑。
  本项目已清除模板示例用例；主流程回归用例将从跑稳的 e2e:bot 用例里挑取后补入；
  实例化删掉它们之后，`--pass-with-no-tests` 让这一层暂时空绿，以后从跑稳了的
  e2e:bot 用例里挑选升级进来。

聚合入口：`pnpm test`（① ③ ④，即所有非浏览器测试）、
`pnpm test:all`（lint + tokens:check + typecheck + ① ③ ④ + ② + ⑤b，**不含 ⑤a**）。

**为什么 ⑤b 在 `test:all` 里**：本项目的栈（wrangler + vite）一分钟内起得来，⑤b 又是
合并前唯一自动覆盖对接层的一层 —— 把它挪出去，`test:all` 全绿就不再意味着页面真的
接通了。哪天栈变重（例如要起额外的常驻进程、启动要几分钟），再像 ⑤a 一样把它挪出
`test:all`，改成「动到主流程时跑」，并同步改这一段。

### 对应到传统三分法

「单元 / 集成 / E2E」这套老词汇不足以描述五层，对应关系是：

```
单元测试   → ① 纯函数单元      纯计算，无 IO
           → ③ 服务层          业务规则；虽然连真 D1，但测的是单一职责
集成测试   → ② Story play      组件 + 真实 DOM + 真实事件，数据 mock
           → ④ 路由/契约       HTTP + 校验 + SQL 串起来测
E2E 测试   → ⑤a e2e:bot        全栈 + 真实浏览器，无任何 mock；本需求验收
           → ⑤b 主流程回归     同上；守住稳定主流程
```

**Storybook 的 `play()` 属于集成测试**，不是单测：它跑在真实浏览器里、渲染真实
DOM、派发真实事件。但它也不是 E2E —— 没有后端、没有路由、数据全是 mock。

按端分：前端占 ① ② ⑤，后端占 ③ ④，⑤ 是唯一横跨前后端的一层。

### 为什么切成五层而不是三层

每一层补的都是别人**看不见**的东西：

- **①** 存在的唯一理由是**便宜**。"1/3 该等于 33 还是 34"这类边界枚举，在 node 里
  8ms 跑完；用 story 枚举则每条都要付一次浏览器渲染。
- **②** 是组件唯一的测试形式（本项目不写 `render()` + 手写 DOM 断言）。
  而且 story 同时是文档、是测试、也是 Storybook MCP 能读到的上下文 —— 一份东西三个用途。
- **③ 与 ④ 的分界本身就是架构约束**：③ 整个文件没有 `Request`/`Response`/状态码，
  这是"分层不是装饰"的证据 —— service 哪天 import 了 HTTP 类型，③ 会直接编译不过。
- **⑤ 补的是对接层这个洞**。其他每层都 stub 掉了一边：story 给组件 mock props，
  API 测试没有浏览器。两者之间的接线 —— query hooks、缓存失效、一次真实 fetch
  跨过真实 origin —— 只有 ⑤ 会跑到：本需求的接线由 ⑤a 验证，已有的由 ⑤b 守住。
  所以 ⑤ 专门断言别处看不见的东西：
  一次 mutation 是否刷新了**其他模块**、数据是否真的**跨刷新存活**。

`pnpm e2e:boot` 起真实本地栈（API + Vite）停在前台，供人或 agent 用 chrome-devtools
探查，⑤a 就在这个栈上跑；`pnpm e2e:regression` 走同一条 `bootStack`。

**数据库是一次性的。** 每个栈用 `initdb`/`pg_ctl` 在 `os.tmpdir()` 起一个独立的
Postgres 集群（随机端口、临时目录），迁移与 seed 都指向它，停栈即停；它从不碰
`pnpm dev:api` 使用的开发库。集群目录留给操作系统回收 —— 一次递归删除约 500 个
文件，会触发本机 safe-delete 守卫。

**端口被占时换 slot，不要去 kill 占用端口的进程。** `E2E_SLOT=<n>` 就是为此存在的
（slot n 用 worker `8840+n*10`、vite `6183+n*10`、mock `8848+n*10`；三个端口也都能
用 `E2E_WORKER_PORT` / `E2E_VITE_PORT` / `E2E_MOCK_PORT` 单独覆盖），起之前挑一个
三个端口都空的 slot：

```bash
for n in 0 1 2 3 4 5; do
  if ! lsof -nP -iTCP:$((8840+n*10)) -sTCP:LISTEN >/dev/null 2>&1 && \
     ! lsof -nP -iTCP:$((6183+n*10)) -sTCP:LISTEN >/dev/null 2>&1 && \
     ! lsof -nP -iTCP:$((8848+n*10)) -sTCP:LISTEN >/dev/null 2>&1; then
    echo "slot $n 空闲"; break
  fi
done
```

原因是**你分不出那个进程是谁的**：别的 worktree、别的终端、别的 agent 会话都可能正在跑
同一套栈，命令行长得一模一样，kill 下去就是打断别人的活。收尾同理：只停自己起的那个
进程（按端口 `lsof` 认 pid → `ps -o command=` 确认路径是自己的 worktree），不做全局清理。

### ① 和 ② 的分界：什么时候写 `.test.ts`

同一个组件既有 `X.test.ts` 又有 `X.stories.tsx` 时，**分界是"这条断言下不下得到 node"**：

| 写在 ① `.test.ts` | 写在 ② story `play()` |
| --- | --- |
| 纯计算的正确性与边界（四舍五入、除零、空集） | 计算结果**是否真的渲染出来** |
| 领域规则（"已完成的逾期任务不算逾期"） | 无障碍（`aria-label`、`role`、announce） |
| 需要枚举很多组输入的情况 | 用户交互（点击、键盘、表单） |
| | 条件渲染（某状态下某元素**不**出现） |

**不要两边都测同一个数值。** 业务组件里的纯计算函数就是范例：`summarize()` 与组件分开导出，
`.test.ts` 用 6 个用例覆盖全部算术边界，story 则只断言
`aria-label="完成率 50%"` 和"已逾期"标签出不出现 —— 后者是 node 里看不到的东西。

**什么时候根本不需要 ①**：组件里没有可抽离的纯逻辑时（Basics、Composites 基本都是
这种），只写 story 就够了。**为了凑单测而把渲染逻辑硬拆成函数是反向的**。

### 测试密度分层（避免重复覆盖拖慢反馈）

- **Basics**：写全 —— 每个 variant、键盘、禁用态，并带 a11y 断言。这层最便宜。
- **Composites / Business**：只测**组合特有**的行为。不重复测 Button 能不能点。
- **模块**：测该模块自己的三态（loading / error / empty）与交互。
- **页面**：测**用户旅程**，以及模块之间的关系（一个模块挂了其他还能不能用）。
- **对接层**：不写单测 —— 由 ⑤a 覆盖（稳定之后进 ⑤b）。

### 两条来自实际踩坑的规则

1. **时钟必须可注入。** 组件内部直接读 `Date.now()`，会让用固定日期的 story 在该日期
   过后**静默停止**测试对应分支。开发本项目时逾期判断就踩了这个。
2. **story 固定数据的时间戳要写死**（固定测试数据里的 `NOW`），不要用
   `Date.now()` 偏移 —— 否则慢机器和快机器上跑出不同结果。

