# 上线后：观察、排障、恢复

部署方式见 [deployment.md](./deployment.md)。这一篇回答发布**之后**的三个问题：
怎么知道线上是好的、坏了怎么查、查完怎么恢复。

下文命令都在部署目录（有 `docker-compose.yml` 的 worktree）里跑，以 production 为例；
staging 换到 `worktree/stage` 执行即可。compose 项目名默认取目录名，所以两套容器
互不干扰。

## 信号：线上发生了什么，从哪看

| 信号 | 怎么看 | 回答什么 |
| --- | --- | --- |
| **健康检查** | `curl -fsS https://<生产地址>/healthz` | Nginx → API → Postgres 这条链是否可用。200 `{"ok":true,"db":"ok"}`；库不可用时 503 `{"ok":false,"db":"error"}`。uptime 探针也指向它 |
| **容器状态** | `docker compose ps` | 哪个服务 unhealthy / restarting / 退出过 |
| **API 日志** | `docker compose logs -f --tail=200 api` | 此刻哪些请求在报错。日志是结构化 JSON，可以按字段筛 |
| **Nginx 日志** | `docker compose logs -f --tail=200 nginx` | 5xx 是不是发生在反代层（典型：`/mcp` 的 SSE 被缓冲/超时切断） |
| **指标** | `curl -fsS https://<生产地址>/api/metrics` | uptime、事件循环 p50/p95/p99、活跃会话数。QPS 与错误率看不出「事件循环卡住」，这个能 |
| **Postgres** | `docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'` | 连接数、慢查询、表大小。只读排查用 `\dt`、`select` |
| **备份历史** | Backups 页面，或 `docker compose exec api ls -l /data/backups` | 最近一次手动备份是否成功、落盘多大 |

**日志写成结构化 JSON 对象**，字段才能被 `jq` / `grep` 按字段筛：

```ts
logger.error("upstream.create_failed", { upstreamId, message: err.message });
```

而不是 `console.error("create failed: " + err)` —— 后者只能全文搜。`common/logger.ts`
统一输出 `{ ts, level, message, ...fields }`，`governance/audit.service.ts` 的
`audit flush failed` 就是范例。**不要把 secret、token、用户隐私写进日志**。

## 发布后 15 分钟观察清单

每次生产发布之后，在宣布「上线了」之前走完：

- [ ] `curl -fsS https://<生产地址>/healthz` → 200 + `{"ok":true,"db":"ok"}`
- [ ] `docker compose ps` → `postgres`、`api`、`nginx` 都是 `running`/`healthy`
- [ ] `docker compose logs --since 15m api | grep '"level":"error"'` → 没有新出现的错误
- [ ] 在生产上手动走一遍本次功能的关键流程，以及受影响的主流程
- [ ] 改了 migration 的话，确认发布前用**新镜像**跑过 `node dist/db/migrate.js`
      且先于 `docker compose up -d`（见 deployment.md「日常发布」）
- [ ] 如果本次动了备份相关代码，去 Backups 页点一次「立即备份」，确认
      `/data/backups` 里出现新文件、页面历史是 `ok`

任一项不过，进入下面的「修复还是回滚」。

## 让 AI 查线上

没有 Cloudflare 控制台可以接了：日志在 Docker 里，数据库在 compose 网络里。agent
能不能查，取决于它有没有那台服务器的 SSH / docker 访问权。给了访问权之后，可以直接
这样问（替换尖括号）：

```text
在 <服务器地址> 的 <部署目录> 里，用只读命令排查最近 1 小时的问题：
1. `docker compose ps`：哪些容器 unhealthy / 重启过？
2. `docker compose logs --since 1h api`：按 JSON 的 message 字段分组，给出每组的次数、
   首次和最近出现时间、一条完整样例；不要打印含 token / 密码 / 用户邮箱的字段。
3. `docker compose logs --since 1h nginx`：有没有 499/502/504，集中在哪些路径？
4. `curl -fsS http://127.0.0.1/healthz` 和 `/api/metrics`：库是否可用、事件循环 p99 多少？
5. 对照 production 分支的 git log，把每组错误对应到它开始出现时的 merge commit 和
   feature 分支。
给出建议：fix forward 还是 rollback，理由按 operations.md 的「修复还是回滚」三问写。
只读，不要执行 rollback、restore、deploy 或任何 `docker compose down`。
```

**只读边界**：`docker compose ps/logs`、`curl`、`psql` 的 `select`、`git log` 可以让
agent 自己做；`docker compose up/down`、`pg_restore`、重跑 migration 属于对外动作，
见文末「Agent 的规则」。

## 修复还是回滚

先止血、再修根因。三个问题决定先做哪个：

1. **影响面多大？** 核心流程不可用、大比例请求报错、数据在被写坏 → 倾向**先回滚**。
   边缘功能、少量请求、有绕过方式 → 可以修复。
2. **能不能很快修好并验证？** 根因已知、改动小、能在 stage 上验证完（`bugfix-loop` 走得通）
   → **fix forward**。根因不明、要大改 → 先回滚，再慢慢修。
3. **碰没碰数据？** 只是代码逻辑错 → 代码回滚（杠杆 A）就够。已经写进了错的数据 → 回滚代码
   **不会**修好数据，要单独判断要不要动杠杆 B/C，并先评估会丢掉哪些写入。

拿不准时选回滚：回滚只是重建上一个 commit 的镜像，几分钟的事、可以再发回来；
带着故障修代码的每一分钟都在扩大影响面。

## 三根恢复杠杆

### A. 代码回滚：`git revert` + 重新构建

```bash
cd worktree/production
git log --oneline --merges -5                     # 找到坏功能的那个 merge commit
git revert -m 1 <merge-commit>                    # 撤掉这一个功能的全部改动
pnpm test:all
docker compose build                              # 用回滚后的代码构建镜像
docker compose up -d                              # 切换 api + nginx
```

- 没有镜像仓库和版本 tag，所以「回滚」= 回到 git 的某个提交重新构建；`revert`
  同时让分支与线上重新一致，不会出现「线上是旧代码、分支还是坏代码」。
- **不回滚数据库。** migration 是单向的（drizzle 只生成 forward SQL）：revert 代码
  不会删掉已经加的列/表。所以旧代码必须能读新表结构 —— 这正是下面
  expand → migrate → contract 存在的理由。
- 如果**坏的是 migration 本身**（例如加了一个 NOT NULL 且回填错的列），代码回滚救不了
  数据；先按 B 恢复，再在 feature 分支上补一条**新的** migration 修正，不要手改已发布
  的 migration 文件。
- 回滚本身也要走「发布后 15 分钟观察清单」。

### B. 数据恢复：`pg_restore` 手动备份（最后手段）

Backups 页每次「立即备份」都会在 `/data/backups` 生成一个 custom-format 归档
（`mgw-*.dump`）。恢复会**丢掉备份时间点之后的所有写入**，包括正常用户的数据。

```bash
cd worktree/production
docker compose stop api                           # 先停写；nginx 会短暂 502
docker compose exec postgres sh -c \
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
# api 已停，exec 不可用；用一次性容器（同一镜像、同一 env_file）
docker compose run --rm api sh -c \
  'pg_restore --no-owner --no-privileges --dbname "$DATABASE_URL" /data/backups/<file>.dump'
docker compose run --rm api node dist/db/migrate.js   # 补上备份点之后的新 migration
docker compose up -d
```

- 先把要用的 dump 文件名记下来；`ls -l /data/backups` 按时间排序。
- 恢复前如果有条件，先额外做一次当前状态的备份（Backups 页或直接 `pg_dump`）——
  恢复错了还能再回到现在。
- 恢复完成后同样走「发布后 15 分钟观察清单」，并把事故时间线写进修复报告
  （`bugfix-loop`）。
- `docker compose down -v` **不是**恢复手段：它会删除 `pgdata` 和 `backups` 两个卷，
  把数据库和备份一起清空。

### C. 时间点恢复（PITR）：未配置，属于已知缺口

Postgres 的 PITR 需要开启 WAL 归档（`archive_mode` + `archive_command`）并持续保存
WAL。本项目的 compose **没有**配置这一层，所以两次手动备份之间的写入一旦损坏，
没有「回到 14:32:10」的选项，只能回到最近一次 dump。

需要 PITR 时再单独加：给 `postgres` 配 WAL 归档卷、配恢复流程、把 `pgdata` 与 WAL
分开备份。在那之前，操作纪律是：**改数据前手动备份**。

## 让回滚保持安全：expand → migrate → contract

杠杆 A 只回滚代码、不回滚表结构，所以**任何一次发布，上一个版本的代码都必须能在新表
结构上跑**。做法是把破坏性的表结构变更拆到多次发布里：

1. **expand**：只加 —— 加新列（可空或带默认值）、加新表。旧代码不认识它们，也不受影响。
2. **migrate**：新代码开始写新列 / 读新列（必要时回填旧数据）。
3. **contract**：等**没有任何已部署、可能被回滚到的版本**再读旧列之后，在**后续某次
   发布**里才删旧列、旧表。

改名 = 加新列 + 双写 + 切读 + 删旧列，分几次发。一次发布里又加又删，回滚就会让旧代码
撞上已经不存在的列。drizzle 不生成 down migration，这条纪律是代码回滚能成立的前提。

## Agent 的规则

- **回滚、数据恢复、生产部署、生产 migration 都是对外动作：agent 提议，人批准。**
  agent 把要跑的命令、预期影响（会丢哪些写入、回到哪个提交/备份）写出来，等人明确
  同意再执行。
- 查日志、查容器状态、`/healthz`、`/api/metrics`、只读 `psql`、`git log` 这类操作，
  agent 可以自己做。
- **永远不对 production 用 `--force`**（`git push --force`、`docker compose` 的强制
  重建都一样）。**永远不要对生产跑 `docker compose down -v`** —— 卷里是数据库和备份。
- 恢复完成后同样走「发布后 15 分钟观察清单」，并把这次事故的时间线、根因、用了哪根
  杠杆写进 bug 的修复报告（`bugfix-loop`）。
