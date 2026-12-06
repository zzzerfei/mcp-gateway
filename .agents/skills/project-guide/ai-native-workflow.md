# AI Native 研发流程

入口文档见 [SKILL.md](./SKILL.md)。本文说明这套 skill 流水线**为什么这样排**、
每个 skill 干什么、以及在哪些地方**必须停下来等人**。

## 全景

```
审问需求 → 落 spec → 全景线框图 → 设计系统 → 开发 → 测试 → 发布
   ↑ 人主导    ↑ AI 综合    ↑ 人选结构      ↑ 人选视觉   ↑ AI 执行  ↑ 自动  ↑ 人验收
```

编排者是 `ai-native-workflow` skill，它串起六个阶段并在每个交接点提示该等谁。

**设计和开发不是每个需求都跑全** —— 跑哪些由「路径」决定，见下文。

## 三种需求，三条流程

不是每个改动都值得 6～8 次人工参与。先按需求大小选流程：

| 需求 | Skill | 人参与 | 产物 |
| --- | --- | --- | --- |
| 大需求（新页面/新组件/要设计选型/改契约/要切批次） | `ai-native-workflow` | 6～8 次 | spec + 设计 + 开发报告 |
| 小功能（现有组件能拼、无设计选择、最多加字段） | `feature-loop` | 2 次：确认理解卡、stage 验收 | 理解卡（即 spec） |
| bug（有复现步骤 / 现象 / 预期） | `bugfix-loop` | 2 次：补全三段、stage 验收 | 根因 + 回归测试 + 前后证据 |

三条共用同一套分支流（见下文「发布」）、同一套测试分层、同一份发布后 runbook
（[operations.md](./operations.md)）。worktree 一律用 `worktree-manager` 建在 `worktree/` 下。

## 这套流程的核心主张

**先把需求问清楚，再动手。** 大部分 AI 写坏代码的场景，根因不是模型不行，
而是需求本身没被逼到清楚 —— 于是它只能猜，猜错了还写得很像。所以流程的第一步不是
写代码，而是**一场审问**。

**每一步的产出物都要能被下一步机械消费。** grilling 产出决策 → to-spec 把决策
（含**已确认的测试接缝**和**涉及层与路径**）写进 spec → 线框图定信息结构 →
`DESIGN.md` 定视觉与组件清单 → Engineer 照着这些跑 TDD，不再重问。
这样才不会每换一个环节就丢一次上下文。

## 画布态与仓库态

这套流程的产物分两种，**区别不在重要程度，而在活多久、给谁看**：

| | 画布态 Canvas-bound | 仓库态 Repo-bound |
| --- | --- | --- |
| 谁 | 全景线框图、3 版视觉方案、Spec Doc、开发完成报告、stage 测试报告 | `DESIGN.md`、`db/schema.ts`、`docs/specs/`、`CONTEXT.md`、代码 |
| 落在哪 | 本次需求的那块画布 | 代码库 |
| 活多久 | 随需求而生，随画布而终 | 跨需求持久，只更新不重建 |
| 给谁看 | **人** —— 在这里做判断、随时插话 | **下游 agent** —— 机械消费 |

**判据：一个 skill 的产物要不要写进仓库，看它的消费者是否在这块画布之外。**

- `DESIGN.md` 的消费者是**未来所有需求**的 `storybook-ui` → 必须沉淀
- 全景线框图的消费者只有本画布里的 `design-system` 和你本人 → 留在画布上就够了

推论：**新需求单开一块画布、重新画线框图是对的，不是浪费。** 线框图是"这一次需求的
可视化表达"，不是需要维护的资产。真正跨需求的那份资产叫 `DESIGN.md`。

## 两条真源链

后端一直有一条真源链，前端此前只有门面、没有真源。`DESIGN.md` 补上的正是这一格：

```
前端： DESIGN.md ──→ 组件三层 ──→ 页面 ──┐
                                          ├──→ 对接层（唯一取数处）
后端： db/schema.ts ──→ service ──→ route ┘
```

| | 前端 | 后端 |
| --- | --- | --- |
| 真源 | **`DESIGN.md`** | `db/schema.ts` + Zod schema |
| 门面 | Storybook `:6006` | Swagger UI `/docs` |
| 为什么不腐烂 | 组件的 token 与清单都来自它 | 文档由做校验的那份 schema 生成 |

`DESIGN.md` 的 YAML front matter 里是语义化 token（colors / typography / spacing /
rounded / components）。**它是真源，Tailwind 的 `@theme` 由它生成**，CI 检查两者是否
漂移 —— 靠机制而不是靠记性来保证一致。

生成脚本是 `scripts/design-tokens.ts`：`pnpm tokens` 写入，`pnpm tokens:check` 查漂移
（已挂进 `pnpm test:all`，漂移直接让 CI 红）。本项目自带一份示例 `DESIGN.md`
（Phosphor），`styles.css` 的 `@theme` 就是由它生成的；起新项目时跑一次
`product-wireframe` → `design-system` 把它换成你的，再 `pnpm tokens`。
没有该文件时这两条命令会跳过。

`components` 段按 basics / composites / business 三类组织，正好对应
[frontend-architecture.md](./frontend-architecture.md) 的组件三层。`storybook-ui`
照这份清单做，不自己现编组件列表。

## 四条路径

**判定发生在阶段 1（审问 + 落 spec），不留给 Engineer 临时决定。** 它写在 spec 的
「涉及层与路径」一节里。

| 路径 | 什么时候走 | 设计阶段 | 开发阶段 |
| --- | --- | --- | --- |
| **A** UI 从 0→1 | 项目初始化，或引入一整块新界面 | 线框图 + 设计系统（全量） | 三个 skill 全跑 |
| **B** 新增页面/模块 | 有新页面或新组件 | 线框图（新画）+ 设计系统（只更新变动部分） | 按需 |
| **C** 改老页面（旁路） | 三条**同时**成立：改已有页面、设计改动不大、没有新增组件 | 跳过线框图；`DESIGN.md` 按需更新 | 直接生成 stories，**stories 顶替上游成为信息输入** |
| **D** 不碰 UI | 纯 API bug、信息安全、代码优化 | 整段跳过 | 只跑 `backend-slice` |

路径 C 的三条条件任一不成立就回 B —— 尤其"要加新组件"这条，它意味着 `DESIGN.md`
的 components 清单要动，那就必须过一遍 `design-system`。

判断标准始终是：**这次改动如果方向错了，代价大不大？** 代价大就走完整路径。
改错别字、调样式、补一条测试，直接做，别跑流程。

## 各 skill 的职责

### 审问：`grilling` / `grill-me` / `grill-with-docs`

把需求当成一棵**决策树**来问。每一轮只问"前置条件已经确定"的那些问题（frontier），
用户回答后重算 frontier，直到清空。

- `/grill-me` —— 无状态，不写文件。适合快速拷问一个想法。
- `/grill-with-docs` —— 边问边把术语写进 `CONTEXT.md`、把难以逆转的取舍写成 ADR。
  **仓库里做实际变更时用这个。**

关键纪律：**事实由 AI 去查，决策留给人。** 需要环境里的事实（某个包的真实版本、
某段代码现在怎么写）时，AI 派 sub-agent 去查，不许拿这个去问用户。

### 落 spec：`to-spec`

**不再访谈**，只综合当前对话。所以**不要清空会话再跑它** —— grilling 攒的上下文就是它的输入。

产出 `docs/specs/<YYYY-MM-DD>-<需求名>.md`。骨架是三样互相引用的东西：
**US**（用户故事，意图）→ **AC**（验收标准，可判定，标明覆盖哪些 US）→ **怎么验**
（每条 AC 下面写：纯函数测试 / 组件测试 / 后台测试 / 真实页面 BOT-n / 人工走查）。
交稿前做追溯自检：每条 US 被 AC 覆盖、每条 AC 有「怎么验」、要真实全栈才能判的 AC 有 BOT 用例。

其中三节是下游的输入：

- 「测试决策」—— 已经跟用户确认过的**接缝**（落在 ①～⑤a 哪一层）、**e2e:bot 用例**
  （BOT-n：前置 / 步骤 / 预期 / 截图）、以及「主流程回归」要不要补 ⑤b
- 「涉及层与路径」—— 决定后面哪些 skill 会被跑到；其下的「工单」写每批的四栏
- 「验收标准」—— 走过设计阶段的需求在这里追加 `AC-UI-n`（还原度验收）

画到画布上时，验收一览 / BOT 卡片 / 开发批次三段由
`to-spec/scripts/spec_canvas/spec_canvas.py` 直接从 md 生成，保证和 md 一字不差。

### 设计：`product-wireframe` → `design-system`

**这两步由编排 skill 直接调度，不放进 Engineer。** 原因：产出物是画在画布上给**人**
看的，而 Engineer 是个 sub-agent —— 包进去，你的 review 就被关在了一个子上下文里。
而这里恰恰是最贵的决定。

- **`product-wireframe`** —— 先出 3 个**结构性分歧**的方案让你选（不是三种皮肤），
  选定后按用户旅程铺成全景图。只表达信息层级与页面框架，不做视觉稿。
  产物只在画布上。
- **`design-system`** —— 以线框全景图为输入，在画布上排 3 版视觉方案供选择，
  定稿后写入根 `DESIGN.md`。非 0→1 的场景只展示更新的那部分。

**不需要额外设一道"请确认"闸门** —— 产物就在画布上，你随时可以直接插话调整，
画布本身就是这个阶段的闸门。

### 开发：`Engineer` agent + 三个 layer skill + `tdd`

在**独立 worktree** 里做，主仓库保持在 develop 不动。

#### 一批还是几批

Engineer 是 sub-agent，有上下文上限。**一个 spec 大到装不下时，它会中途丢掉前半段
——而失败是静默的**：测试全绿，但实现出来的东西不是你定的那个。装不下的信号是同一批
要碰后端数据层、整套组件库和多个页面。

要切的时候，**按抽象层横切，不按用户旅程纵切**。这一条反直觉，所以值得说清楚：

纵切（一批一段旅程）看起来更好 —— 每批都能看见一条完整可用的功能，早期就有东西可
演示。但**旅程是纵的、组件是横的**。按旅程切，第一批做登录时造一个 `Input`，第二批
做新建画布时**看不见前一批的上下文**，于是再造一个；六段旅程做完，你有六套近似组件。
而这恰好违背 `DESIGN.md` 的第一条纪律 ——「同一功能含义 = 同一个组件，用 variants
区分，不另起组件名」。纵切把那条纪律交给了六个互相看不见的 agent 去各自维护。

横切的次序就是依赖次序：

```
后端四层 + 安全网  →  basics  →  composites / business  →  拼页面 + 对接 api
```

三个好处：它与下面三个 layer skill 的既定顺序天然一致；「造组件」被约束在中间两批，
最后一批只做拼装、**无从分裂抽象**；组件库冻结那一批做完是个**天然的 review 点**
—— 拼页面那一批会立刻暴露「组件拼不出这一屏」，而这个发现在整套页面都接完之前
出现，比之后便宜得多。

代价要认：前几批**没有可演示的页面**。如果这个项目的中间状态本来就不可发布
（例如整体替换式的重构），这个代价是零。

#### 工单的四栏

每批（**只有一批时也一样**）的工单固定四栏。它们不是模板套话，各自防一个具体的失败：

| 栏 | 防的是什么 |
| --- | --- |
| **Goal** | 范围漂移。一句话说清这批要达成什么 |
| **输入** | Engineer 去找不存在的东西，或漏看该看的东西 |
| **验收标准** | 「我觉得做完了」 |
| **交接物** | 批次之间断链 |

「输入」这一栏最容易被低估。Engineer 看不到画布，`storybook-ui` 的验收标准又全是
「如果有线框图……」的条件句 —— 条件判错就**整段跳过**，而且不报错。所以有设计产物
就逐个列出文件路径并说明各是什么，**没有就明说没有**，不要留给它推断。

四栏**写进 spec**，不要留到调度时临时组织：spec 是用户 review 过的，临时组织的工单
没有。多批次时各批的四栏在 spec 里一并写好，用户 review spec 时就能看到打算怎么切。

#### 每批内部

Engineer 在自己的上下文里按 spec 的「涉及层与路径」**选择性调用**：

| Skill | 覆盖 | 输入 |
| --- | --- | --- |
| `storybook-ui` | 组件三层 + 页面与模块 | `DESIGN.md` 的 components 清单；新页面读线框图，**老页面读现有 story** |
| `backend-slice` | 后端四层垂直切片：schema → repository → service → route | spec；线框图告诉它页面要哪些数据与操作 |
| `page-integration` | 对接层 —— 唯一能取数的那层 | 上面两者的产出 |

`page-integration` 是前后端的**汇合点**，必须在另外两个之后。这个顺序 Engineer 在
同一个上下文里看得见，不需要编排层去排。

`tdd` 定义红→绿循环，并写明本仓库五层接缝各自的跑法与节奏（单元最快，
story 交互约 30s 可当内循环，服务层与路由/契约用一次性真实 Postgres，e2e:bot 与主流程回归起全栈
只在切片末尾跑）。

**硬规则**：如果 Engineer 发现已确认的接缝选错了，**停下来告诉用户** ——
接缝变了意味着 spec 的验收标准要跟着改，这是回 review 阶段的信号，不是自行换一个接着写。

### 测试

合 develop 前跑全量，再逐条跑 spec 的 e2e:bot：

```bash
pnpm test:all     # lint + tokens:check + typecheck + ①③④ + ② + ⑤b 主流程回归
E2E_SLOT=<n> pnpm e2e:boot   # 一次性栈；agent 用 chrome-devtools 逐条跑 BOT-n（⑤a）
```

### 发布

分支流的关键约束（**这条最容易出事**）：

```
worktree/feature-xxx  →  develop  →  stage              （集成与环境验证，可混多任务）
worktree/feature-xxx  ─────────────────────→  production（生产，单任务收敛）
```

长期分支三条：`develop`（主检出停在这里）、`stage`、`production`；后两条各有一个
常驻 worktree（`worktree/stage`、`worktree/production`），发布命令只在里面跑。

**绝不执行 `stage → production`，也不把 develop 合进 production。** 原因：`stage` 是**预演场**，允许同时装着多个尚未验收的
任务。走 `stage → production` 会把别人未验收的改动一起带上生产；反过来某个任务要回退时，
它已经和别人揉进同一个 merge commit 了。

根因是：**验收的粒度是任务，而分支的粒度不是。** 所以 `production` 只收敛
**单个已验收的 feature 分支**，每次一个 `--no-ff` merge —— 出事时一条
`git revert -m 1` 就能整体撤掉这一个功能。合 production 前先跑：

```bash
git log --oneline production..stage      # 确认自己没多带东西
```

feature 分支和它的 worktree **要留到发布之后再删** —— production 要从它合并。

合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。
发布命令与首次部署见 [deployment.md](./deployment.md)。

### 发布之后：观察与恢复

发布不是终点。[operations.md](./operations.md) 是发布后的 runbook：15 分钟观察清单
（`/healthz`、`docker compose logs --since 15m api`、关键流程）、怎么让 AI 查线上日志、
修复还是回滚的判断，以及三根恢复杠杆（`git revert` + 重新构建回代码 →
`pg_restore` 最近一次手动备份回数据 → PITR 未配置）。**回滚、恢复、生产发布是对外
动作：agent 提议，人批准。**

## 为什么画布是必选项

不是可选装饰。四个理由：

1. **多种形式的信息媒介和 Agent 沟通毫无障碍** —— 文字、信息图、线框图、高保真设计图。
   你在画布上随心头脑风暴，随时传递给 Agent；Agent 需要你 review 的内容，
   直接友好地呈现在画布上。
2. **在等待 AI 执行的同时，任何想法随时记在画布上** —— 把握住任何灵光乍现的时刻。
3. **多端同时监控多任务**，任务切换便捷，随时随地进入心流。
4. **搭配 AI Native FullStack Template + AI Native Workflow skill**，强上加强。

流程里这些产出物是**画在画布上**的，不是写在终端里：

| 阶段 | 画布模块标题 |
| --- | --- |
| 落 spec | **Spec Doc** |
| 设计 | 线框全景图 / 3 版设计系统方案 |
| 开发完成 | **开发完成报告** |
| stage 测试 | **stage 测试报告** |

review 的往返也发生在画布上 —— 改完**原地更新同一个模块，不要新建**。

三个画布 skill：

- **`excalidraw-diagram`** —— 画架构图、流程图、报告。核心纪律：
  `canvas-agents pull` → 编辑 → 渲染检查 → `canvas-agents push`，
  **不 push 等于没做**；push 成功也不算证据，要再 pull 一次确认元素真的在。
- **`product-wireframe`** / **`design-system`** —— 见上文「设计」一节。

前置条件：`canvas-agents` CLI 在 PATH 上；`excalidraw-diagram` 的渲染器跑
`uv sync`（在 `references/` 下）装依赖。

## 辅助 skill

- `worktree-manager` —— 在 `worktree/` 下建/删 worktree，生成分支名。三条流程都用它，
  **不要用 agent 内置的 worktree 功能**（位置和命名都不对）。
- `codebase-design` —— 设计深模块的共用词汇。讨论"这个接缝该放哪""这个模块够不够深"时用。
- `domain-modeling` —— 维护 `CONTEXT.md` 术语表和 ADR。术语打架、或做了难以逆转的
  取舍时用。ADR 的准入标准是三条同时成立：难以逆转、不写下来后人会困惑、
  有真实的备选方案。

## 与 Storybook MCP 的关系

Storybook 的 MCP 让 agent 能读 story 索引、读组件文档、触发测试
（`run-story-tests`），但它**不能**直接点击输入 —— 交互本身写在 story 的 `play()` 里。
所以 agent 的实际循环是：**写 `play()` → 调 `run-story-tests` → 读结果（含 a11y 违规）**。
取舍记录见 [ADR 0001](../../../docs/adr/0001-storybook-mcp-in-preview.md)。
