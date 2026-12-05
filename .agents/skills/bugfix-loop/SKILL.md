---
name: bugfix-loop
description: 修一个 bug 的完整闭环 —— 先复现（能用脚本/测试就用脚本，涉及全流程才起独立 e2e slot + chrome-devtools，多环境就起多个 slot），复现后在独立 worktree 里修，修完用同一手段再验证；先发布 stage，由用户在 stage 环境验收；用户确认后把 feature 分支发布到 production，并按 operations.md 做发布后观察（health、日志、回滚条件）。线上事故先走 operations.md 止血，再用本 skill 修根因。当用户说「帮我排查 / 修一下这个 bug / 复现一下 X / 这里不对 / 这个行为有问题」并给出（或能补出）复现步骤、当前现象、预期结果时使用。
disable-model-invocation: true
---

# bugfix-loop：复现 → 修复 → 验证 → 验收 → 发布

一句话纪律：**没亲眼复现就不修，没用同一手段验证就不算修完，用户没验收就不合并。**

每个阶段末尾都有「过关条件」，不满足就不进下一阶段。

> **线上正在出事？** 先照 `project-guide/operations.md` 判断「修复还是回滚」，
> 需要止血就先提议回滚（人批准后执行），再回到这里修根因。回滚是止血，不是修复。

---

## 阶段 0：把问题整理成三段

复述成下面的格式，写进第一条回复里：

```
复现步骤：(a) … (b) …
当前现象：…
预期结果：…
```

缺任何一段、或步骤里有歧义（「新建」是哪个入口？「环境 A/B」指什么？），
一次问完，每题给 2-4 个具体选项（有 AskUserQuestion 之类的提问工具就用它）。不要靠猜补全。

线上 bug 的话，先拉证据再问：`wrangler tail -c wrangler.production.jsonc --status error`
或 Workers Logs 里按时间窗筛错误（见 `operations.md`「让 AI 查线上」）。日志常常已经
回答了一半的问题。

然后调用 `project-guide` skill，按 bug 涉及的层读对应文档（CLAUDE.md / AGENTS.md 那张表）。

**过关**：三段齐全，且你能说出 bug 大概落在哪一层（前端 / 对接层 / API / 数据）。

## 阶段 1：选复现手段（agent 自己选，开工前说一声）

从轻到重，选**最轻但能真实复现**的一级：

| 级别 | 手段 | 什么时候够用 |
| --- | --- | --- |
| **L1 脚本/测试** | ① 单元测试、③ service 测试、④ 路由测试、一段 `tsx` 脚本 | 纯逻辑、纯数据、单个函数/接口的行为 |
| **L2 真实进程** | `pnpm e2e:boot` 起栈后用 `curl` 打接口，不开浏览器 | 跨层（route → service → D1），但不依赖 UI 交互 |
| **L3 全流程** | `pnpm e2e:boot` + chrome-devtools 操作页面 | 涉及 UI、对接层、用户旅程、多个页面/环境之间的联动 |

**多环境的 bug**（「在 A 处做 X，在 B 处看到 Y」）：每个环境一个 slot，各起一套栈，
各开一个 chrome-devtools 页面。只起一个 slot 模拟不了两个环境。

选好后告知用户，不等回复：「我打算用 L3、开 slot 3 和 slot 4 两套栈复现，因为…」。

**过关**：说清了选哪一级、为什么更轻的一级不够。

## 阶段 2：复现

### 起 slot 环境（L2 / L3）

复现在**主检出（develop）上**做 —— 证明的是「现在的代码有这个 bug」。

1. 挑 slot：slot n 用 worker `8840+n*10`、vite `6183+n*10`、mock `8848+n*10`。
   `lsof -nP -iTCP:<port> -sTCP:LISTEN` 确认端口都空。
   **端口被占就换 slot，绝不 kill 占用者** —— 你分不出它是谁的。
2. 起栈前 `ls -d apps/web/dist`，没有就先 `pnpm --filter @app/web build`
   （缺 dist 时 wrangler 拒绝启动，看着像回归）。
3. 后台跑 `E2E_SLOT=<n> pnpm e2e:boot`，记下任务 id，等输出 `READY`。
   数据库是一次性的（每次启动新建、停栈即删），复现需要的数据要自己造：
   通过 UI 或公开 API 造，不要直接写 D1。

### 操作浏览器（L3）

- 每个环境 `new_page` 一个页面，URL 是 `http://127.0.0.1:<vite 端口>`。
- 每一步操作后 `take_snapshot` / `take_screenshot` 留证据，出错时一并看
  `list_console_messages` 和 `list_network_requests`。
- 模拟指针交互时，dispatch 目标必须用 `document.elementFromPoint(x, y)` 选，
  手选元素会测到真实鼠标到不了的路径（假绿）。
- 需要子 agent 驱动浏览器时，确认它拿得到 chrome-devtools 工具（Claude Code 里
  用 `general-purpose`，具名 agent 可能没有这组工具）。

### 判定

把观察到的现象和用户描述逐条对照。

- **一致** → 复现成功，把证据（截图 / 日志片段 / 接口响应）贴给用户。
- **复现不出来** → **停下**，给出你试过的步骤和看到的结果，问差在哪一步。
  不要跳过复现直接「按推测修」。

**过关**：亲眼看到了和用户描述一致的错误现象，并有证据。

## 阶段 3：定位根因

读代码，找到「为什么会这样」。能加日志 / 探针就加（在复现环境里验证假设），
别光靠读。

**过关**：能用一两句话说清根因，并指出具体文件和行（`path:line`）。
说不清就回到复现环境继续缩小范围，不要进入修复。

## 阶段 4：在独立 worktree 里修

1. 走 `worktree-manager` skill 新建 worktree（分支 `bugfix/<简述>`；**不要用内置
   EnterWorktree**，也**不要在 develop 主检出上直接改**）。
2. 补环境，否则失败看着像回归：`pnpm install` → `pnpm --filter @app/web build`
   → `pnpm db:migrate:local`。
   然后跑一次 `pnpm typecheck && pnpm test` 建立基线 —— 之后任何红都是自己引入的。
3. **尽量先写回归测试**（走 `tdd` skill）：先写一条会因为这个 bug 失败的测试，
   确认它是红的，再改代码让它变绿。测试放在哪一层按 `testing.md` 判断。
   写不了（纯 UI 时序等）就在汇报里说明**为什么写不了**。
   这条 bug 落在稳定主流程上的话，考虑把它补进 ⑤b `tests/e2e/*.spec.ts`。
4. 修的时候按 `code-standards.md` 的准入检查表核对分层。

**过关**：回归测试先红后绿（或写明了为什么没有）；`pnpm typecheck` 和 `pnpm test` 不比基线差。

## 阶段 5：用同一个手段再验证一遍

在 **worktree 里** 起栈（L2 / L3），用阶段 2 的**同一套步骤**再走一遍：

- 阶段 2 用的 slot 还开着（那是 develop 的代码），修复版要另起新 slot，
  或者把阶段 2 的栈收掉后在 worktree 里起。两种都行，汇报时说清哪个 slot 跑的是哪份代码。
- 多环境的 bug，修复版同样要起齐多个 slot。
- 截图 / 日志对照阶段 2 的证据：现象消失，且预期结果出现。
- 最后跑一次 `pnpm test:all`。

**过关**：现象消失、预期出现，有前后对比的证据；`pnpm test:all` 全绿。

## 阶段 6：合并并发布 stage

AI 用同一手段复验通过后，先把修复送到 stage；第二道人工闸门发生在 stage。

1. **提交 worktree 的改动**（如果还没提交），提交信息用英文一句话描述修了什么。
2. **合进 develop**：合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。
   主检出就在 develop 上，先 `git -C <主检出> status --short` 看一眼：
   有未提交改动且和本次合并碰到的文件重叠 → 停下问用户。不重叠就直接：
   `git -C <主检出> merge --no-ff <分支> -m "Merge the <修复简述> into develop"`
3. **合进 stage**：在常驻检出 `worktree/stage` 里
   `git merge --no-ff develop -m "Promote develop to stage: <修复简述>"`。
4. **发布 staging**：在 `worktree/stage` 里 `pnpm install`（依赖有变时）后
   `pnpm deploy:staging`（改了 migration 就先 `pnpm db:migrate:staging`）。
5. **stage 验证**：`curl -fsS https://<stage 地址>/api/health`；在 stage 按复现步骤和
   预期结果做一次验证；这次修复可能影响主流程的话，再跑 `pnpm e2e:regression`。
6. 汇报合并 commit、stage URL、部署版本（`pnpm versions:staging`）和验证结果。

**任一步出错**（冲突、测试挂、部署失败）→ 停下，把错误原样给用户，不要自行 `--force` 或回滚。

## 阶段 7：用户在 stage 验收

用户要在**已经部署好的 stage 环境**里，按复现步骤和预期结果进行验收。

汇报用下面的格式：

```
根因：…（path:line）
改动：…（worktree 路径、分支名、改了哪些文件）
回归测试：…（哪条测试 / 为什么没写）
验证证据：修复前 … / 修复后 …

验收环境：<stage URL>

手动验收步骤：
  1. <复现步骤>
  2. <预期结果>
```

然后**停下等用户**。用户提出新问题就回到根因定位与修复阶段，重新验证并重新发布 stage，
别在没说「通过」时往下走。

**过关**：用户明确说在 stage 验收通过。

## 阶段 8：发布 production

用户明确验收通过后，按 `ai-native-workflow` 阶段 6 的规则发布生产，
**绝不执行 stage → production**。生产发布是对外动作：每一步命令先给用户看，用户同意再跑。

1. 确认本次要发布的分支，并检查它相对 production 真正多带了什么：
   ```bash
   git log --oneline production..bugfix/<本任务>
   git log --oneline production..stage
   ```
   第二条里只要出现不属于本任务的提交，就说明不能走 `stage → production`。
2. 在 `worktree/production` 里把**本任务的分支**合进 production：
   ```bash
   git merge --no-ff bugfix/<本任务> -m "Merge the <修复简述> into production"
   ```
3. 仅当本任务改了 migration 时，先执行 `pnpm db:migrate:production`。
4. 发布：`pnpm deploy:production`。
5. **发布后观察**：照 `project-guide/operations.md` 的「发布后 15 分钟观察清单」 ——
   `curl -fsS https://<生产地址>/api/health`、
   `pnpm --filter @app/api exec wrangler tail -c wrangler.production.jsonc --status error --format pretty`、
   `pnpm versions:production`；再在生产上按复现步骤确认现象已消失。
6. **修复本身出了问题**：按 `operations.md` 的「修复还是回滚」判断；需要回滚就向用户提议，
   同意后 `pnpm rollback:production`，再在 `worktree/production` 里
   `git revert -m 1 <本次 merge commit>`、跑测试、重新发布。
7. 分支和 worktree 保留到 production 验证通过后再删除。

## 阶段 9：收尾

- 按项目 CLAUDE.md / AGENTS.md 判断这次修复要不要回写 project-guide（多数 bug 修复**不需要**；
  踩到了「上游文档和实际不符」的坑才考虑），要写的话先列出来让用户确认。
- 本地复现栈和浏览器页面不主动关；确认 stage / production 验收都不再需要它们后再收。
  收栈只停自己起的：按端口 `lsof` 认 pid → `ps -o command=` 确认命令行含自己的
  worktree 路径 → 再 kill。**绝不 `pkill -f e2e:boot`**，所有 slot 的命令行长得一样。
- worktree 和分支在 production 验证通过后再清理；用户要求保留时继续保留。
