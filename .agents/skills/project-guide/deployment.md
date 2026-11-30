# 部署方案

总览见 [architecture.md](./architecture.md)。发布之后怎么观察、出事怎么恢复，见
[operations.md](./operations.md)。

## 一个 origin 同时提供 SPA 和 API

Worker 的 `assets` 指向 `apps/web/dist`，`/api/*` 由 Worker 处理，其余路径走 SPA 兜底
（`single-page-application`）。因此**前后端都不需要 CORS 代码**，dev 环境用 Vite proxy
复现同样的同源结构。

## 三份 wrangler 配置，各管一件事

| 文件 | 给谁用 | Worker / D1 | `E2E_SUPPORT` |
| --- | --- | --- | --- |
| `apps/api/wrangler.jsonc` | `wrangler dev`、E2E 栈、vitest | `mcp-gateway-api-local` / 本地文件库 | `"1"` |
| `apps/api/wrangler.staging.jsonc` | `pnpm deploy:staging` | `mcp-gateway-api-staging` / `mcp-gateway-db-staging` | **无** |
| `apps/api/wrangler.production.jsonc` | `pnpm deploy:production` | `mcp-gateway-api` / `mcp-gateway-db` | **无** |

**永远不要部署 `wrangler.jsonc`。** 它带着 `E2E_SUPPORT=1`，这会打开
`POST /api/test/reset` —— 一个清空所有表的接口。所以仓库里没有指向它的 `deploy` 脚本，
`test/test-support.test.ts` 会读两份部署配置、在任何一份出现 `E2E_SUPPORT` 时让测试变红。
在 `apps/api` 里手敲 `wrangler deploy` 不带 `-c` 就是在部署它，别这么做（它的 Worker 名
故意叫 `mcp-gateway-api-local`，误发也不会覆盖生产，但那个误发出去的 Worker 仍然带着重置接口）。

为什么是三个独立文件而不是 `wrangler.jsonc` 里的 `env.staging` 块：env 块之间的继承规则
容易写出微妙的错，而独立文件让「这个环境用什么跑」读一个文件就能回答。代价是重复，
所以三份之间除了名字、D1 和 vars，其余字段（`compatibility_date`、`assets`……）要保持一致。

`observability.enabled` 三份都开着：未捕获异常和 `console.*` 进 Workers Logs；返回给客户端的
错误体统一为 `ApiError`，不泄漏堆栈。

## 每个环境一个常驻 worktree

发布不在主检出里做（主检出停在 `develop`），而是每个环境一个**常驻 worktree**，
cd 进去再执行发布命令：

```bash
git branch stage develop && git branch production develop      # 只在第一次
git worktree add worktree/stage      stage
git worktree add worktree/production production
```

（`worktree/` 已在 .gitignore 里；也可以用 `worktree-manager` skill 创建。）
常驻 worktree 永远不删；新 worktree 里先 `pnpm install`。

两个分支的来源**不一样**，这是并行安全的关键（完整规则见 `ai-native-workflow` 阶段 5、6）：

- `stage`：`git merge --no-ff develop` 后 `pnpm deploy:staging`，允许混着多个任务。
- `production`：只合**单个已验收的 feature 分支**（`git merge --no-ff feature/<x>`），
  然后 `pnpm deploy:production`。**不要 merge develop 或 stage 进来** —— 那会把没验收的
  改动一起带上生产；而且一次发布一个 merge commit，出事时 `git revert -m 1` 才能干净地
  撤掉一个功能（见 operations.md「杠杆 B」）。

合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。

## 首次部署

前提：`pnpm --filter @app/api exec wrangler login` 过（或设好 `CLOUDFLARE_API_TOKEN`）。

```bash
cd apps/api
pnpm exec wrangler d1 create mcp-gateway-db-staging     # 把打印的 database_id 填进 wrangler.staging.jsonc
pnpm exec wrangler d1 create mcp-gateway-db             # 填进 wrangler.production.jsonc
cd ../..
```

然后分别在两个常驻 worktree 里（配置改动要先提交、合到对应分支）：

```bash
# worktree/stage
pnpm db:migrate:staging                          # migration 应用到线上 staging 库
pnpm deploy:staging                              # 先构建 web，再 deploy

# worktree/production
pnpm db:migrate:production
pnpm deploy:production
```

部署成功后 wrangler 打印 `https://<worker 名>.<你的子域>.workers.dev`；
`curl -fsS <地址>/api/health` 应返回 `{"ok":true,"db":"ok"}`。
要用自己的域名，取消配置里 `routes` 那行的注释，换成你 Cloudflare 账号下 zone 里的域名。

## secret

secret 不进任何文件，存在 Cloudflare，**按环境各设一次**：

```bash
cd apps/api
pnpm exec wrangler secret put <NAME> -c wrangler.staging.jsonc       # 交互输入值
pnpm exec wrangler secret put <NAME> -c wrangler.production.jsonc
```

`secret put` 要在**真正的终端（TTY）**里跑 —— agent 的非交互 shell 里它读不到输入。
需要非交互（脚本、agent）时用 `wrangler secret bulk`：

```bash
pnpm exec wrangler secret bulk secrets.staging.json -c wrangler.staging.jsonc   # {"NAME": "value"}
```

用完删掉那个 JSON 文件，**不要提交**。本地开发用的值放 `apps/api/.dev.vars`（已 gitignore）。
新增 secret 时在 `wrangler.jsonc` 里加一行注释写明名字和用途，否则下一个环境会漏设。

## 日常发布

```bash
# worktree/stage
git merge --no-ff develop -m "Promote develop to stage: <简述>"
pnpm db:migrate:staging        # 仅改了 migration 时
pnpm deploy:staging

# worktree/production（用户在 stage 验收通过后）
git merge --no-ff feature/<x> -m "Merge the <简述> into production"
pnpm db:migrate:production     # 仅改了 migration 时
pnpm deploy:production
```

**顺序有讲究**：

- **先迁移、后部署**，且 migration 只做加法（expand → migrate → contract，见 operations.md）。
  新代码依赖新列，所以列要先在；旧代码不读新列，所以先加列不影响线上。
- **build 先于 deploy**：Worker 上传时才去读 `apps/web/dist`。`deploy:*` 脚本已经先跑
  `pnpm --filter @app/web build`，所以不要绕过脚本直接 `wrangler deploy`。

同一个依赖在**本地**也成立：`apps/web/dist` 不存在时 wrangler 直接拒绝启动
（`The directory specified by the "assets.directory" field ... does not exist`）。
`pnpm dev:api` 已经用 `ensure:assets` 兜住了这一步 —— 缺了才构建，有则跳过，
所以日常重启 API 不会白等一次前端构建。**开发前端不看这份 `dist`**：
`pnpm dev`（:5173）走 Vite 实时编译，`dist` 只在直接访问 :8787 时才被读到，
它可能是旧的。

发布后照 [operations.md](./operations.md) 的「发布后 15 分钟观察清单」走一遍。
