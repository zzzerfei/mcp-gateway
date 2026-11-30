---
name: ai-native-workflow
description: 从需求到上线的完整 AI Native 交付流程 —— grilling 审问、to-spec 落 spec（含已确认的测试接缝与「涉及层与路径」）、画布上 review、按路径决定是否跑 product-wireframe 与 design-system、Engineer 在独立 worktree 里选择性调用 storybook-ui / backend-slice / page-integration 并按 tdd 红→绿循环开发、跑全量测试合回 develop、develop 合到 stage 发布并跑 stage e2e:bot + 回归判断，最后人工验收、验收通过后把该任务的 feature 分支合到 production 分支并发布 production 环境，再按 operations.md 做发布后观察。并行安全：stage 是预演场（可混多任务），production 只收敛单个已验收的 feature 分支，绝不走 stage→production。当用户提出一个需要设计或决策的新需求，或说"走完整流程/按流程来/从需求做到上线"时使用；小功能走 feature-loop，修 bug 走 bugfix-loop。
---

# AI Native 交付流程

```
审问需求 → 落 spec → 全景线框图 → 设计系统 → 开发 → 测试 → 发布 → 观察
```

## 先选流程：三种需求，三条路

| 需求 | 走哪个 skill | 人参与几次 |
| --- | --- | --- |
| **大需求**：新页面 / 新组件 / 要视觉或交互选型 / 改接口契约 / 一个上下文装不下 | 本 skill（下面六个阶段） | 6～8 次 |
| **小功能**：现有组件能拼出来、没有要拍板的设计选择、最多给已有表加字段 | `feature-loop`（理解卡 → 自己实现与走查 → stage 验收 → production） | 2 次 |
| **bug**：有复现步骤、当前现象、预期结果 | `bugfix-loop`（复现 → 修 → 同一手段复验 → stage 验收 → production） | 2 次 |

判断不了就按「这次方向错了代价大不大」：代价大走本 skill。三条路共用同一套分支流
（feature worktree → develop → stage；production 只收单个已验收分支）和同一份发布后
runbook（`project-guide/operations.md`）。

六个阶段，顺序执行。每个阶段完成后再进入下一个。设计（阶段 3）与开发（阶段 4）
**不是每个需求都跑全**，跑哪些由阶段 1 定下的**路径**决定。

## 前提：这套流程是并行安全的

用户会在多个画布里**同时推进多个任务**。因此本流程有一条贯穿始终的前提：

> **stage 是"预演场"，不是 production 的来源。production 从已验收的 feature 分支收敛。**

原因：`stage` 和 `production` 是共享的单一分支，而验收是**按任务**做的。当任务 A、B 都合进
stage 后，`stage` = A + B 混合。此时若走 `stage → production`，A 的发布会把**尚未验收的 B
一起带上生产**；反过来 B 要回退时，也已经和 A 揉进同一个 merge commit 里了。

根因是**验收的粒度是任务，发布的粒度是分支**。所以：

- `develop` / `stage`：允许多任务混合，用来跑集成与环境验证
- `production`：只接收**单个已通过人工验收的 feature 分支**

**任何时候都不要执行 `stage → production`。** 阶段 6 合的是 `feature/<本任务>`。

### 开工前先确认起点

由于可能有其他会话在并发推进同一个仓库，**每个阶段开始前**先确认分支状态，不要假设
它还停在上次看到的位置：

```bash
git log --oneline -1 develop
git branch -v --format="%(refname:short) %(objectname:short) %(subject)" | grep -E "^(production|stage|develop) "
```

如果发现分支被别的工作流推进过，**先说明现状再继续**，不要盲目合并或重复发布。

## 阶段 1：需求分析与 spec 落地

这个阶段由**用户手动驱动**，分两步，都是斜杠命令：

1. **审问** —— 用户跑 `/grill-with-docs`（在仓库里做变更，顺带积累 `CONTEXT.md` 术语表和
   ADR），或 `/grill-me`（无状态，不写文件）。一轮轮问答直到决策树的前沿清空。
2. **落 spec** —— 在**同一个会话**里接着跑 `/to-spec`。它会综合对话产出
   `docs/specs/<YYYY-MM-DD>-<需求名>.md`，然后按 to-spec 第 6 步把 spec 排成画布元素
   （模块标题：**Spec Doc**；不是 render 整个 md），然后提示 review 重点。

**不要清空会话再跑 `/to-spec`** —— grilling 攒下的上下文就是它的输入。

如果用户直接说"走完整流程"但还没跑过 grilling，先提醒他从 `/grill-with-docs` 开始，
不要自己跳过审问直接写 spec。

### 这个阶段必须定出「路径」

**判断本次需求走哪条路径，是阶段 1 的产出物之一**，写进 spec 的「涉及层与路径」一节。
不要留给阶段 4 的 Engineer 临时决定 —— 它在自己的上下文里看不到你和用户在审问时
达成的那些共识。

| 路径 | 什么时候走 | 阶段 3 设计 | 阶段 4 开发 |
| --- | --- | --- | --- |
| **A** UI 从 0→1 | 项目初始化，或引入一整块新界面 | 线框图 + 设计系统（全量） | 三个 skill 全跑 |
| **B** 新增页面/模块 | 有新页面或新组件 | 线框图（本画布新画）+ 设计系统（只更新变动部分） | 按需 |
| **C** 改老页面 | 三条**同时**成立：改的是已有页面、设计改动不大、**没有新增组件**（能靠现有组件拼出来） | 跳过线框图；`DESIGN.md` 按需更新 | 直接生成 stories，**stories 顶替线框图与设计系统成为下游的信息输入** |
| **D** 不碰 UI | 纯 API bug 修复、信息安全、代码优化 | 整段跳过 | 只跑 `backend-slice` |

路径 C 的三条条件有任一不成立，就回路径 B —— 尤其是"要加新组件"这条，它意味着
`DESIGN.md` 的 components 清单要动，那就必须过一遍 `design-system`。

## 阶段 2：用户 review

- 用户在 review 过程中可以随时对话继续调整 spec。
- 每次调整后的 spec md 都要**同步到画布上**：脚本段重跑脚本、提炼段改对应元素，原地覆盖之前的。
- 停在这里等用户确认，不要自行推进到阶段 3。

## 阶段 3：设计（按路径决定跑不跑）

**这个阶段由本 skill 直接编排，不要丢给 Engineer。** 原因：产出物是画在画布上给
**人**看的，而 Engineer 是个 sub-agent —— 把它包进去，用户的 review 就被关在了
一个子上下文里面。而这里恰恰是最贵的决定（结构选哪个、视觉选哪版）。

路径 A / B 才跑这个阶段；路径 C 只按需更新 `DESIGN.md`；路径 D 整段跳过。

1. **调用 `product-wireframe` skill** —— 产出全景线框图，先出 3 个**结构性分歧**的方案让用户选，
   选定后按用户旅程铺开。只表达信息层级与页面框架，不做视觉稿。
   产物**只在画布上**，不沉淀成仓库文件（它的消费者只有下一步和用户本人）。
2. **调用`design-system`skill** —— 以线框全景图为输入，在画布上排 3 版视觉方案供选择，
   定稿后**写入项目根 `DESIGN.md`**。
   - 不是 0→1 的场景，画布上只展示**更新的那部分**，不要重排三版全量。
   - `DESIGN.md` 是**跨需求持久**的：只更新，不重建。

3. **回头补 spec 的验收标准 —— 这一步不能省。**

   spec 在**阶段 1** 定稿，那时线框图和高保真图都还不存在，所以它的验收标准
   必然只写得出**功能行为**断言（数据落库了吗、状态对吗）。而功能断言全绿
   **证明不了「实现出来的东西长得对」** —— 信息结构错了、等宽字体没生效、
   窄屏横向滚动，测试照样全绿。

   所以只要跑了这个阶段，就**必须回到 spec，在「验收标准」一节追加 `AC-UI-n` 一组「UI/UX 还原度验收」**
   （每条都写「怎么验」：组件测试或真实页面 BOT 用例；格式见 `to-spec` 模板），
   把线框图与高保真图变成可逐条核对的清单：

   - **对照线框图**核对信息结构与交互（分组、折叠、三态、模块布局、空态/骨架屏）
   - **对照高保真图**核对样式（字体族的使用位置、色条/徽章、圆角与间距模度、
     **亮暗两套都要核**）
   - **响应式与可访问性**（窄屏无横向滚动、状态被朗读而不只是变色、键盘可达）

   手段写明是 **`chrome-devtools` + storybook mcp**，产出写进开发完成报告。

   > 这是实际踩过的坑：spec 只有 19 条功能 E2E、没有一条还原度验收，Engineer
   > 照着 spec 做完全绿。后来临时补了一轮走查，几分钟内就捞出**五个不符**，
   > 其中「等宽字体从未生效」直接让整个设计系统的核心决策失效 ——
   > 而那 19 条断言一条都没报警。
   >
   > 临时补的走查还有个后遗症：**它没留下可复现的验收资产**。下次谁改了这些
   > 组件，没有任何东西会拦住回归。所以这一节要写进 spec，而不是写进工单。

**停下来等用户在画布上选定，再进阶段 4。** 用户随时可以在画布上直接插话调整 ——
画布本身就是这个阶段的确认闸门，不需要另设一道"请确认"。

## 阶段 4：开发

用户确认 spec（以及走了阶段 3 的话，确认设计）之后：

1. commit spec（**英文 commit message**）。
2. 生成一个**独立的 worktree** 来承载本次 spec 需求的代码开发，但是不需要把当前主仓库的 develop 切换到 worktree，而是，后续改代码、测试是 cd 到对应的 worktree 中去进行。
3. **把画布上的设计产物导出成图片文件，放进 worktree。** 这一步不能省。

   阶段 3 的线框图与高保真图**画在实时画布上**，而 Engineer 是个 sub-agent ——
   **它的上下文里看不到画布，也不会自己去 `canvas-agents pull`**。
   `storybook-ui` 的验收标准（对照线框图走查信息结构、以高保真图为样式的唯一真理标准）
   全是「如果有……」的条件句，条件判错就**整段跳过**，而这是静默的：
   实现出来的页面颜色对、测试全绿，但信息结构可能完全不是你和用户定的那个。

   做法：按前缀筛出各段元素另存再渲染（整张画布会超时），连同高保真图一起拷进
   `worktree/<feature>/design-refs/`，然后在工单的「输入」栏里逐个列出文件路径。

   ```bash
   # 渲染器见 excalidraw-diagram skill 的 references/
   uv run python render_excalidraw.py /tmp/<段>.excalidraw
   cp outputs/hifi-*.png worktree/<feature>/design-refs/
   ```

   走**路径 D（不碰 UI）**时没有设计产物，跳过导出 —— 但要在「输入」栏里**明说
   「本次无线框图与高保真图」**，免得 Engineer 反过来去找。

4. **先判断这个 spec 要几批 Engineer。**

   单个 sub-agent 有上下文上限。一个 spec 大到装不下时，它会中途丢掉前半段 ——
   而失败是**静默的**：测试全绿，但实现出来的东西不是你定的那个。装不下的信号是
   这批要同时碰后端数据层、整套组件库、和多个页面。

   **切分按抽象层横切，不按用户旅程纵切。** 纵切看起来更自然（每批都能看见一条
   完整功能），但**旅程是纵的、组件是横的**：按旅程切，第一批做登录时造一个
   `Input`，第二批做新建画布时看不见前一批的上下文，会再造一个 —— 六段旅程做完
   你有六套近似组件，而这恰好违背 `DESIGN.md`「同一功能含义 = 同一个组件，用
   variants 区分」的纪律。

   横切的次序**即依赖次序**：

   ```
   后端四层 + 安全网  →  basics  →  composites / business  →  拼页面 + 对接 api
   ```

   它与下面三个 layer skill 的既定顺序一致，并且让「造组件」只发生在中间两批 ——
   最后一批只做拼装，无从分裂抽象。组件库冻结那一批做完是**天然的 review 点**：
   拼页面那一批会立刻暴露「组件拼不出这一屏」。

5. **每批的工单固定四栏，写进 spec。** 单批次也照这个格式写，只是批次数为 1。

   | 栏 | 防的是什么 |
   | --- | --- |
   | **Goal** | 范围漂移。一句话说清这批要达成什么，不列步骤 |
   | **输入** | Engineer 去找不存在的东西，或漏看该看的东西。设计产物的**文件路径**逐个列出并说明各是什么；没有设计产物就**明说没有** |
   | **验收标准** | 「我觉得做完了」。列出本批负责的 AC / BOT 编号，每条都要能跑出绿/红 |
   | **交接物** | 批次之间断链。下一批依赖什么，这批必须交出什么 |

   **四栏写进 spec，不要留给调度时临时组织** —— spec 是用户 review 过的，
   临时组织的工单没有。多批次时，各批的四栏在 spec 里一并写好，用户 review
   spec 时就能看到你打算怎么切。

6. 调度 `Engineer` agent 在 `/goal` 的监管下来完成本次需求，直到通过验收标准中的测试用例。
   - Engineer 是**单个 sub-agent**（多批次时：每批一个），它在自己的上下文里按
     spec 的「涉及层与路径」**选择性调用**下面这些 skill —— 一个、两个或全部：

     | Skill | 覆盖 | 输入 |
     | --- | --- | --- |
     | `storybook-ui` | 组件三层（basics / composites / business）+ 页面与模块 | `DESIGN.md` 的 components 清单；新页面读线框图，**老页面读现有 story** |
     | `backend-slice` | 后端四层垂直切片：`db/schema.ts` → repository → service → route | spec；线框图告诉它页面需要哪些数据与操作 |
     | `page-integration` | 对接层 —— 唯一能取数的那一层 | 上面两者的产出 |

   - **`page-integration` 必须在另外两个之后**：它是前后端的汇合点。这个顺序由
     Engineer 在同一个上下文里自己看得见，不需要本 skill 排。
   - **要求 Engineer 用 `tdd` skill 做红→绿循环**，接缝用 spec「测试决策」一节里
     **已经跟用户确认过的**那些，不要另起炉灶。本项目的五层接缝见 `tdd` skill：
     前端单元（node）/ story 交互（真实浏览器）/ 服务层（无 HTTP）/ 路由与契约（真实 D1）
     / e2e:bot（真实全栈，唯一覆盖对接层的一层）。
   - **循环用单元层跑单文件**（`pnpm --filter @app/web exec vitest run --project=unit <file>`）快速迭代；
     story 交互测试要起浏览器，整轮约 30s，切片做完后再跑。
   - 合 develop 之前跑一次全量：`pnpm test:all`（lint + tokens:check + typecheck + 单元/API + story
     + ⑤b 主流程回归），再按 spec「e2e:bot 用例」逐条跑 e2e:bot，结果按 BOT 编号写进开发完成报告。
   - **走过设计阶段的需求，还要跑 spec 里 `AC-UI-n` 那一组还原度验收。**
     `pnpm test:all` 全绿只说明**功能**对了，说明不了**长得**对 ——
     两者是不同的验收，缺一不可。手段是 `chrome-devtools` + storybook mcp，
     对着跑起来的页面和 story 逐条核对清单，**不是截一张图看个大概**。
     发现不符就改实现；如果认为是设计有问题，**停下来报告，不要自行改设计**。
   - 如果 Engineer 报告说**已确认的接缝选错了**，停下来告诉用户 —— 接缝变了意味着
     spec 的验收标准要跟着改，这是回阶段 2 的信号，不是 Engineer 自行换一个接着写。
7. 本地测试通过之后，把这个 worktree 功能的代码**合并到 develop 分支**。
   - **合进 develop 之后不要删除 feature 分支和它的 worktree** —— 阶段 6 要用它合 production。
     这是并行安全的关键：production 收敛的是 feature 分支，不是 stage。
8. 完成之后把结果报告到画布中来，画布模块标题：**开发完成报告**。
   多批次时，每批做完都报一次，标题带上批次（如 **开发完成报告 · 批次 1**）。
   报告里记下**本任务的 feature 分支名**，阶段 6 要凭它发布。
   走过设计阶段的话，报告里还要写**还原度走查的结论**：核对了哪些项、
   发现了几处不符、各自改了什么。

## 阶段 5：stage 发布与测试

stage 是**预演场**：它可能同时装着别的任务的改动，这是允许的，不要试图把它清干净。

1. 在常驻检出 `worktree/stage` 里把 develop 合进 stage（`git merge --no-ff develop`），
   **发布一版 stage 环境**：改了 migration 先 `pnpm db:migrate:staging`，再 `pnpm deploy:staging`，
   然后 `curl -fsS https://<stage 地址>/api/health` 确认 200。
   合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。
2. **先弄清 stage 上此刻都有什么**，这决定了测试范围和结论的可信度：

   ```bash
   git log --oneline production..stage
   ```

   把不属于本任务的改动**列给用户**。stage 上的绿灯是"本功能在混合态下可用"，
   不能推断为"生产上只有本功能时也可用"，报告里要如实这么写。
3. 在 stage 环境中按 spec「e2e:bot 用例」执行一次针对当前功能的 e2e:bot 测试。
4. 判断一下当前功能是否会对主流程产生影响（spec「主流程回归」一节已经回答过）——
   **如果有影响，需进行主流程的回归测试**（`pnpm e2e:regression`，跑在本地一次性栈上；
   stage 上按同样的流程用 chrome-devtools 手动走一遍）。
   同时留意：若 stage 上有别的任务，回归失败**未必是本任务造成的**，要先定位到具体改动
   再下结论，不要默认背锅、也不要默认甩锅。
5. 把最终结果呈现到画布中来，画布模块标题：**stage 测试报告**。
   报告里必须写明**本次 stage 上混了哪些其他任务**。

## 阶段 6：人工验收与 production 发布

1. 提醒用户可以自主再去 stage 进行一次人工验收，**重点提示需要人工验收的点**。
2. 用户人工验收通过后，**把本任务的 feature 分支合并到 production**，发布 production。

   **不要执行 `stage → production`** —— 那会把 stage 上未验收的其他任务一起带上生产。

   发布前**必须**跑这两条并把结果给用户确认：

   ```bash
   git log --oneline production..feature/<本任务>   # 本次真正要发布的内容
   git log --oneline production..stage              # 走 stage→production 会额外多带的内容
   ```

   第二条的输出里只要出现不属于本任务的提交，就证实了此刻不能走 stage → production。

3. 合并与发布：

   ```bash
   cd worktree/production
   git merge --no-ff feature/<本任务>     # 一次发布 = 一个 merge commit，出事时一条 revert 撤掉
   pnpm db:migrate:production             # 仅本任务改了 migration 时
   pnpm deploy:production                 # 先构建 web 再 deploy 生产 Worker
   ```

   生产发布、迁移、回滚都是**对外动作**：命令先给用户看，用户同意再跑；
   任何时候都不对 production 用 `--force`。

4. 发布后**核实生产确实在跑新代码**，不要凭合并成功就宣布上线：
   - `curl -fsS https://<生产地址>/api/health` 返回 200 + `{"ok":true,"db":"ok"}`，
     且本功能的 `/api/*` 返回预期数据
   - `pnpm --filter @app/api exec wrangler deployments list -c wrangler.production.jsonc`
     的最新一条晚于本次提交时间
   - 改了 migration 的话，确认 `db:migrate:production` 已经跑过

   然后照 [operations.md](../project-guide/operations.md) 的「发布后 15 分钟观察清单」盯一轮
   （错误日志、关键流程）。出问题按那份 runbook 的「修复还是回滚」判断，**回滚由人批准**，
   回滚之后必须在 `worktree/production` 里 `git revert -m 1 <本次 merge commit>` 让 git 跟上。

5. **发布完成后再删除** feature 分支与其 worktree（此前一直保留）。
   注意：`worktree/production`、`worktree/stage` 与主检出这类常驻检出永远不删。

### 如果发现功能已经被别的工作流合并/发布了

先核实，再决定，**不要重复合并或重复发布**：

```bash
git merge-base --is-ancestor <本任务的合并点> production && echo "已在 production 中"
git diff --stat stage production -- <本任务改动的文件>
```

若确认已在 production 且代码一致，就只做阶段 6 第 4 步的发布核实，然后如实告诉用户
"功能已由另一条工作流上线，我没有重复操作"。
