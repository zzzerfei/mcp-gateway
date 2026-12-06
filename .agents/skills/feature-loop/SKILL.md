---
name: feature-loop
description: 小功能的精简交付闭环 —— 用户只参与两次：开头确认一张「理解卡」（目标、验收标准、范围、假设，最多一轮提问），stage 发布后验收。中间 AI 自己在独立 worktree 里按 tdd 实现、用 chrome-devtools 自己走查；然后 worktree → develop → stage，用户在 stage 验收通过后把 feature 分支发布到 production，并按 operations.md 做发布后观察（health、日志、回滚条件）。不写 spec 文件、不跑设计阶段、不派 Engineer。当用户说「加个小功能 / 加一个按钮 / 这里支持一下 X / 改一下这个交互 / 顺手加个 Y」且改动能用现有组件完成时使用；新页面、新组件、需要视觉选型的需求走 ai-native-workflow。
disable-model-invocation: true
---

# feature-loop：理解卡 → 实现 → 自验 → 验收 → 发布

这是 `ai-native-workflow` 的精简版，适合小功能。大流程要求用户参与 6～8 次
（grilling、spec review、设计选型与定稿、开发报告、stage 报告、验收、发布确认），
因为它面对的是**决策贵、错了代价大**的需求。小功能没有这些风险，所以这里压成两次：

```
[用户] 确认理解卡  →  AI 自己跑：worktree → tdd → 自验走查 → develop → stage  →  [用户] stage 验收  →  production
```

两道闸门之间**不停下来问**。能自己判断的就判断，写进假设或报告里；
只有碰到下面「中途升级」那几种情况才停。

---

## 阶段 0：准入判断（自己判断，不问用户）

调用 `project-guide` skill 读项目上下文（按 CLAUDE.md / AGENTS.md 的表格读对应层文档），
然后判断这个需求能不能走小循环。**以下条件全部成立**才走：

| 条件 | 不成立说明什么 |
| --- | --- |
| 不新增页面，也不新增组件，用 `DESIGN.md` 已有的组件能拼出来 | 要动 components 清单，就得走 `design-system` |
| 没有需要用户拍板的视觉 / 交互选择 | 这类选择需要线框图或交互原型来回答 |
| 表结构变更最多是给已有表加字段；不新增表，不改已有接口契约 | 契约变了会影响跨端共享的类型，需要 spec 留档 |
| 一个上下文能做完，不需要切批次 | 需要切批次就是大流程阶段 4 的场景 |

有任一条不成立：在理解卡里写明「建议走 `ai-native-workflow`，原因是 …」，由用户决定。

## 阶段 1：理解卡（第一道闸门）

先读相关代码（要改的页面 / 模块 / 接口），**读完再写卡** —— 看过代码才知道
哪些问题其实不用问。

卡的格式固定：

```
## 理解卡：<功能名>

目标：一句话，用户视角（「用户能在 X 处做 Y」）
验收标准：
  1. … （每条都能验证：用测试或 chrome-devtools 操作，能得出过 / 不过）
  2. …
改动范围：会动哪些文件 / 层（前端组件、对接层、service、表结构 …）
不做：明确排除的相邻需求，防止范围漂移
假设：我自己定下的实现选择，你不同意就指出来
  - …
```

**只问会改变实现的问题**，一次问完（最多 4 题，每题 2-4 个具体选项，推荐项放第一个；
有 AskUserQuestion 之类的提问工具就用它）。能从代码、`DESIGN.md` 或常规做法推出来的，
不问，写进「假设」。

然后**停下等用户说开干**。用户改了卡就更新后重发，直到确认。

**过关**：用户明确确认了理解卡。这张卡就是本次的 spec，后面的验收以它为准。

## 阶段 2：在独立 worktree 里实现

1. 走 `worktree-manager` skill 新建 worktree（**不要用内置 EnterWorktree**，
   也**不要在 develop 主检出上直接改**）。
2. 补环境，否则失败看着像回归：`pnpm install` → `pnpm --filter @app/web build`
   （生成 `routeTree.gen.ts` 与 `dist`，缺了 typecheck 和 `wrangler dev` 都会挂）
   → `pnpm db:migrate:local`。
   然后跑一次 `pnpm typecheck && pnpm test` 建立基线 —— 之后任何红都是自己引入的。
3. 走 `tdd` skill 做红→绿：**每条验收标准至少对应一条测试**，测试放在哪一层按
   `testing.md` 判断（纯逻辑 → ①；组件交互 → ② story `play()`；业务规则 → ③ service；
   状态码与契约 → ④；跨前后端接线 → ⑤a e2e:bot）。实在测不了的标准（例如只能靠眼睛
   看的样式），在阶段 3 用 chrome-devtools 验证，并在报告里说明。
4. 涉及的层按对应 skill 的规范写：组件和 story 按 `storybook-ui`，
   后端按 `backend-slice`，接 API 按 `page-integration`。这里只是**遵循它们的分层规范**，
   不必走它们各自完整的验收流程。
5. 加字段的话，migration 只做**加法**（expand → migrate → contract，见 `operations.md`），
   否则生产回滚到旧版本时旧代码会读到它不认识的表结构。
6. 按 `code-standards.md` 的各层准入检查表核对分层。
7. 跑 `pnpm test:all`。

**过关**：`pnpm test:all` 全绿，每条验收标准都有对应的测试（或写明了为什么没有）。

### 中途升级：什么时候停下

做到一半发现下面任一情况，**停下报告，不要硬做完**：

- 必须新造组件，或者现有组件拼不出来
- 出现了理解卡没覆盖、而且会影响用户体验的选择
- 范围明显超出卡上写的「改动范围」
- 需要新增表或改接口契约

报告里说清楚发现了什么、给出两三个选项（缩小范围 / 改假设 / 转 `ai-native-workflow`），
让用户选。

## 阶段 3：自己走查（交给用户之前）

测试全绿证明的是**功能**对了，证明不了**长得对、用起来顺**。
所以在交给用户之前，AI 自己用真实环境把验收标准过一遍 —— 这就是 ⑤a e2e:bot。

1. 起栈：挑一个空 slot（slot n 用 worker `8840+n*10`、vite `6183+n*10`、mock `8848+n*10`），
   `lsof -nP -iTCP:<port> -sTCP:LISTEN` 确认端口都空；**被占就换 slot，绝不 kill 占用者**。
   在 worktree 里后台跑 `E2E_SLOT=<n> pnpm e2e:boot`，等输出 `READY`。
   数据库是一次性的：每次启动新建一个临时 Postgres，停栈即停，不会碰到主检出的本地数据。
   纯后端、没有 UI 的功能可以只用 `curl` 验证接口，不必开浏览器。
2. 用 chrome-devtools 按验收标准**逐条操作**，每条都留截图。
   - 模拟指针交互时，dispatch 目标必须用 `document.elementFromPoint(x, y)` 选，
     手选元素会测到真实鼠标到不了的路径（假绿）。
   - 需要子 agent 驱动浏览器时，确认它拿得到 chrome-devtools 工具（Claude Code 里
     用 `general-purpose`，具名 agent 可能没有这组工具）。
3. 顺带核对这几项（大流程里「还原度验收」的最小集）：
   - **亮色和暗色**都看一遍
   - **窄屏（手机宽度）和宽屏**都看一遍，窄屏不能出现横向滚动
   - 用的是 `DESIGN.md` 的 token 和现有组件，没有硬编码颜色或尺寸
   - 键盘能操作到新加的交互元素，状态变化不只靠颜色来表达
4. 发现问题就回阶段 2 修，修完重新走查，直到全部通过。

**过关**：每条验收标准都在真实页面上亲眼确认过，并有截图。

## 阶段 4：合并并发布 stage

AI 自走查通过后，先把改动送到 stage。第二道人工闸门发生在 stage，而不是本地 worktree。

1. **提交 worktree 的改动**。提交信息用英文，正文列出理解卡上的验收标准。
2. **合进 develop**：合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。
   主检出就在 develop 上，先 `git -C <主检出> status --short` 看一眼：
   有未提交改动且和本次合并碰到的文件重叠 → 停下问用户。不重叠就直接：
   `git -C <主检出> merge --no-ff <分支> -m "Merge the <功能简述> into develop"`
3. **合进 stage**：在常驻检出 `worktree/stage` 里
   `git merge --no-ff develop -m "Promote develop to stage: <功能简述>"`。
4. **发布 staging**：在 `worktree/stage` 里 `pnpm install`（依赖有变时）后
   `pnpm deploy:staging`。加了字段的话，发布前先跑 `pnpm db:migrate:staging`。
5. **stage 验证**：`curl -fsS https://<stage 地址>/api/health` 应返回 `{"ok":true,"db":"ok"}`；
   在 stage 上按验收标准再走一遍 e2e:bot；当前功能可能影响主流程的话，
   在 worktree 里跑一次 `pnpm e2e:regression`。
6. 汇报合并 commit、stage URL、部署版本（`pnpm versions:staging` 最上面一条）和测试结果。

**任一步出错**（冲突、测试挂、部署失败）→ 停下，把错误原样给用户，不要自行 `--force` 或回滚。

## 阶段 5：用户在 stage 验收（第二道闸门）

不要用本地 worktree 地址代替最终验收环境：用户要在**已经部署好的 stage 环境**里验收。

汇报用下面的格式：

```
## 验收：<功能名>

验收环境：<stage URL>

验收标准核对：
  1. <标准> —— ✅ 测试 <测试名> + 截图 <路径>
  2. …
改动：worktree <路径>，分支 <名>，改了 <文件列表>
走查：亮色/暗色 ✅  窄屏/宽屏 ✅  键盘 ✅（有例外就写明）
偏离理解卡的地方：没有 / …（以及原因）

手动验收步骤：1. … 2. …
```

然后**停下等用户**。用户提出修改：属于理解卡范围内的就回阶段 2 改，重新自验、
重新发布 stage；超出范围的按「中途升级」处理。

**过关**：用户明确说在 stage 验收通过。

## 阶段 6：发布 production

用户明确验收通过后，按 `ai-native-workflow` 阶段 6 的规则发布生产，
**绝不执行 stage → production**。生产发布是对外动作：每一步命令先给用户看，用户同意再跑。

1. 确认本次要发布的 feature 分支，并检查它相对 production 真正多带了什么：
   ```bash
   git log --oneline production..feature/<本任务>
   git log --oneline production..stage
   ```
   第二条里只要出现不属于本任务的提交，就说明不能走 `stage → production`。
2. 在 `worktree/production` 里把**本任务的 feature 分支**合进 production
   （一次发布 = 一个 `--no-ff` merge，出事时一条 `git revert -m 1` 就能整体撤掉）：
   ```bash
   git merge --no-ff feature/<本任务> -m "Merge the <功能简述> into production"
   ```
3. 仅当本任务改了 migration 时，先执行 `pnpm db:migrate:production`。
4. 发布：`pnpm deploy:production`。
5. **发布后观察**：照 `project-guide/operations.md` 的「发布后 15 分钟观察清单」走一遍 ——
   ```bash
   curl -fsS https://<生产地址>/api/health          # 200 + {"ok":true,"db":"ok"}
   pnpm --filter @app/api exec wrangler tail -c wrangler.production.jsonc --status error --format pretty
   pnpm versions:production                          # 最新一条是本次部署
   ```
   再在生产上走一遍本功能的关键操作。
6. **出问题时**按 `operations.md` 的「修复还是回滚」判断：能快速修好并验证的就修（重走本 skill）；
   否则**向用户提议**回滚，得到同意后：`pnpm rollback:production`（交互选版本），
   然后在 `worktree/production` 里 `git revert -m 1 <本次 merge commit>`、跑测试、重新发布
   —— 不做这一步，下次部署会把坏代码再发一次。
7. feature 分支和 worktree 保留到 production 观察通过后再删除。

## 阶段 7：收尾

- 按项目 CLAUDE.md / AGENTS.md 判断要不要回写 project-guide（多数小功能**不需要**；
  踩到了「上游文档和实际不符」的坑才考虑），要写的话先列出来让用户确认。
- 本地自验的栈和浏览器页面不主动关；确认 stage / production 验收都不再需要它们后再收。
  收栈只停自己起的：按端口 `lsof` 认 pid → `ps -o command=` 确认命令行含自己的
  worktree 路径 → 再 kill。**绝不 `pkill -f e2e:boot`**，所有 slot 的命令行长得一样。
- worktree 和 feature 分支在 production 验证通过后再清理（`worktree-manager` 的删除流程）；
  用户要求保留时继续保留。
