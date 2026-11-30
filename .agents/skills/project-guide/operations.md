# 上线后：观察、排障、恢复

部署方式见 [deployment.md](./deployment.md)。这一篇回答发布**之后**的三个问题：
怎么知道线上是好的、坏了怎么查、查完怎么恢复。

下文命令都在 `apps/api` 里跑（或用根目录的 `pnpm logs:* / versions:* / rollback:*`），
以 production 为例；staging 把 `production` 换成 `staging` 即可。

## 信号：线上发生了什么，从哪看

| 信号 | 怎么看 | 回答什么 |
| --- | --- | --- |
| **健康检查** | `curl -fsS https://<生产地址>/api/health` | Worker 在线、D1 可查询吗？200 `{"ok":true,"db":"ok"}`；D1 不可用时 503 `{"ok":false,"db":"error"}`。uptime 探针也指向它 |
| **实时日志** | `wrangler tail -c wrangler.production.jsonc --status error --format pretty` | 此刻哪些请求在报错。`--search "<文本>"` 按日志内容筛，`--version-id <id>` 只看某个版本 |
| **历史日志** | Dashboard：Workers & Pages → `mcp-gateway-api` → Observability | 过去一段时间的错误分布。由配置里的 `observability.enabled` 打开；保留 3 天（Free）/ 7 天（Paid） |
| **部署记录** | `wrangler deployments list -c wrangler.production.jsonc` | 线上现在跑的是哪个版本、什么时候发的（最近 10 条） |
| **版本列表** | `wrangler versions list -c wrangler.production.jsonc`（= `pnpm versions:production`） | 可回滚到哪些版本（最近 10 条），回滚时要用它的 version id |

**日志写成结构化 JSON 对象**，字段才能在 Workers Logs 里筛选：

```ts
console.error(JSON.stringify({ event: "upstream.create_failed", upstreamId, message: err.message }));
```

而不是 `console.error("create failed: " + err)` —— 后者只能全文搜。`health-service.ts`
里的 `health.db_error` 就是范例。**不要把 secret、token、用户隐私写进日志**。

## 发布后 15 分钟观察清单

每次 `pnpm deploy:production` 之后，在宣布「上线了」之前走完：

- [ ] `curl -fsS https://<生产地址>/api/health` → 200 + `{"ok":true,"db":"ok"}`
- [ ] `pnpm versions:production` / `wrangler deployments list -c wrangler.production.jsonc`
      最上面一条是本次部署（时间晚于本次 merge commit）
- [ ] 另开一个终端挂着 `wrangler tail -c wrangler.production.jsonc --status error --format pretty`，
      约 15 分钟内没有新出现的错误
- [ ] 在生产上手动走一遍本次功能的关键流程，以及受影响的主流程
- [ ] 改了 migration 的话，确认 `pnpm db:migrate:production` 已经跑过且先于部署

任一项不过，进入下面的「修复还是回滚」。

## 让 AI 查线上

装 Cloudflare 官方的 skills，agent 就能直接查 Workers Logs、部署记录和 D1，不必你复制粘贴日志
（来源：<https://github.com/cloudflare/skills>，内含 Cloudflare API MCP server
`https://mcp.cloudflare.com/mcp`）：

```bash
# Claude Code
/plugin marketplace add cloudflare/skills
/plugin install cloudflare@cloudflare

# 任意 agent
npx skills add https://github.com/cloudflare/skills
```

首次使用会走 Cloudflare 的 OAuth 授权。授权范围按需给，**只读排障就只给读权限**。

排障时可以直接这样问（替换尖括号）：

```text
用 Cloudflare 的工具拉 Worker <mcp-gateway-api> 最近 1 小时的错误日志（Workers Logs / Observability）。
1. 按错误 message 分组，给出每组的次数、首次和最近出现时间、一条完整样例（含 URL、状态码、version id）。
2. 用 `wrangler deployments list -c apps/api/wrangler.production.jsonc` 和 production 分支的
   git log，把每组错误对应到它开始出现时的部署版本、merge commit 和 feature 分支。
3. 给出建议：fix forward 还是 rollback，理由按 operations.md 的「修复还是回滚」三问写。
只读，不要执行 rollback、restore 或 deploy。
```

## 修复还是回滚

先止血、再修根因。三个问题决定先做哪个：

1. **影响面多大？** 核心流程不可用、大比例请求报错、数据在被写坏 → 倾向**先回滚**。
   边缘功能、少量请求、有绕过方式 → 可以修复。
2. **能不能很快修好并验证？** 根因已知、改动小、能在 stage 上验证完（`bugfix-loop` 走得通）
   → **fix forward**。根因不明、要大改 → 先回滚，再慢慢修。
3. **碰没碰数据？** 只是代码逻辑错 → 代码回滚（杠杆 A）就够。已经写进了错的数据 → 回滚代码
   **不会**修好数据，要单独判断要不要动杠杆 C，并先评估会丢掉哪些写入。

拿不准时选回滚：代码回滚以秒计、可以再滚回来；带着故障修代码的每一分钟都在扩大影响面。

## 三根恢复杠杆

### A. 代码回滚：`wrangler rollback`

```bash
pnpm versions:production                                    # 找到上一个好版本的 version id
cd apps/api
pnpm exec wrangler rollback <version-id> -c wrangler.production.jsonc -m "<原因>"
# 或者：pnpm rollback:production  —— 交互选择版本
```

- 它是**新建一次部署**，指向一个旧版本，几秒生效。回滚本身也能再回滚。
- **不回滚绑定的资源和数据**：D1、R2、KV 里的内容保持现状。新版本写进去的数据、跑过的
  migration 都还在 —— 所以旧代码必须能读新表结构（见下文 expand → migrate → contract）。
- 只能回到**最近 100 个版本**之内；版本之间改过 Durable Object 类（新增/删除/重命名）时
  会被拒绝。

### B. 让 git 跟上：`git revert`

**做完 A 必须做 B。** 否则 production 分支上还是坏代码，下一次 `pnpm deploy:production`
会把它原样再发一次。

```bash
cd worktree/production
git log --oneline --merges -5                     # 找到坏功能的那个 merge commit
git revert -m 1 <merge-commit>                    # 撤掉这一个功能的全部改动
pnpm test:all
pnpm deploy:production                            # 让线上与分支重新一致
```

能这样一条命令撤掉一个功能，是因为 production **每次发布只合一个 feature 分支、而且用
`--no-ff`**（见 deployment.md）—— 这条纪律的回报就在这里。之后在 feature 分支上修好，
再走一遍正常发布（修复版要先 `git revert` 掉这次 revert，或在 feature 分支上重新提交）。

### C. 数据恢复：D1 Time Travel（最后手段）

```bash
cd apps/api
pnpm exec wrangler d1 time-travel info DB -c wrangler.production.jsonc                       # 当前书签
pnpm exec wrangler d1 time-travel restore DB --timestamp=<unix 秒|ISO 时间> -c wrangler.production.jsonc
```

- 把**整个库**恢复到那个时间点，**之后的所有写入都会丢**，包括正常用户的数据。
- 只在「数据已经被写坏、且坏数据比丢失的写入更糟」时用。先用 `info` 记下当前书签，
  恢复错了还能再恢复回来。
- 恢复后 migration 状态也回到那个时间点；代码版本要和它匹配（通常先做 A）。

## 让回滚保持安全：expand → migrate → contract

杠杆 A 只回滚代码、不回滚表结构，所以**任何一次部署，上一个版本的代码都必须能在新表结构上跑**。
做法是把破坏性的表结构变更拆到多次发布里：

1. **expand**：只加 —— 加新列（可空或带默认值）、加新表。旧代码不认识它们，也不受影响。
2. **migrate**：新代码开始写新列 / 读新列（必要时回填旧数据）。
3. **contract**：等**没有任何已部署、可能被回滚到的版本**再读旧列之后，在**后续某次发布**里
   才删旧列、旧表。

改名 = 加新列 + 双写 + 切读 + 删旧列，分几次发。一次发布里又加又删，回滚就会让旧代码
撞上已经不存在的列。

## Agent 的规则

- **回滚、数据恢复、生产部署、生产 migration 都是对外动作：agent 提议，人批准。**
  agent 把要跑的命令、预期影响（会丢哪些写入、回到哪个版本）写出来，等人明确同意再执行。
- 查日志、查部署记录、`versions list`、`time-travel info` 这类只读操作，agent 可以自己做。
- **永远不对 production 用 `--force`**（git 或 wrangler 都一样）。
- 恢复完成后同样走「发布后 15 分钟观察清单」，并把这次事故的时间线、根因、用了哪根杠杆
  写进 bug 的修复报告（`bugfix-loop`）。
