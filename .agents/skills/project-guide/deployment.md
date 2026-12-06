# 部署方案

总览见 [architecture.md](./architecture.md)。发布之后怎么观察、出事怎么恢复，见
[operations.md](./operations.md)。

## 一个 origin 同时提供 SPA 和 API

生产由一个 Nginx 容器同时提供两件事：托管 React 构建产物 `apps/web/dist`，以及把
`/api`、`/mcp`、`/docs` 反代到 NestJS 容器。浏览器只看到一个 origin，因此：

- 前端 `api/client.ts` 用相对路径请求，整个仓库没有 CORS 代码；
- 控制面的 JWT 存在 **httpOnly Cookie** 里，同源才能自动携带；
- dev 环境用 Vite proxy 复现同样的同源结构（`pnpm dev` 的 `/api` 目标见
  `apps/web/vite.config.ts`）。

| 路径 | 去向 | 说明 |
| --- | --- | --- |
| `/` 及其它前端路由 | Nginx 静态文件 | 找不到文件时回落到 `index.html`（SPA history） |
| `/api/*` | NestJS 控制面 | JWT httpOnly Cookie；`/api/health` 也在其中 |
| `/mcp` | NestJS 数据面 | Bearer API Key；GET 是 SSE 长连接 |
| `/docs`、`/openapi.json` | NestJS Swagger | 文档即契约，与运行时同一个生成器 |
| `/healthz` | 反代到 `/api/health` | 反映「API + Postgres 可查询」，不是静态 200 |

## 三个容器，各管一件事

| 服务 | 镜像 / 构建 | 职责 | 持久化 |
| --- | --- | --- | --- |
| `postgres` | `postgres:16-alpine` | 数据库 | 命名卷 `pgdata` → `/var/lib/postgresql/data` |
| `api` | 根 `Dockerfile`（多阶段，Node 22 + pnpm） | 编译后的 NestJS（`node dist/main.js`） | 命名卷 `backups` → `/data/backups` |
| `nginx` | `Dockerfile.web`（先构建 SPA，再 `nginx:alpine`） | 静态 SPA + 反代 | 无状态 |

三个约束值得单独说：

1. **API 镜像必须带 `pg_dump`。** Backups 页的「立即备份」会真的执行
   `pg_dump --format=custom`（`governance/backup.service.ts`），所以 runtime 阶段
   装了 `postgresql-client`。漏掉它不会让服务起不来，只会让每次手动备份都记一条
   `failed` —— 而历史里看不出原因。`BACKUP_DIR` 必须是挂载卷；容器重建时备份文件
   不能跟着丢。
2. **只有 Nginx 发布宿主端口。** `api` 与 `postgres` 只在 compose 网络内可达，
   默认映射 `${HTTP_PORT:-80}:80`。stage 与 production 在同一台机器上时，各自在
   自己的 worktree 里把 `HTTP_PORT` 设成不同值即可。
3. **`/mcp` 的反代配置与 REST 不同。** 必须 `proxy_buffering off`、`gzip off`、
   `proxy_read_timeout` 拉到小时级，并把 upstream 连接设为 HTTP/1.1 且清空
   `Connection` 头。否则 SSE 心跳会被缓冲到连接超时，表现为「工具调用好好的，
   但浏览器收不到 `notifications/tools/list_changed`」。

Nginx 用 Docker 内置 DNS（`resolver 127.0.0.11`）动态解析 `api`，所以只重建 api
容器、IP 变化后不需要手工 reload nginx。

## 每个环境一个常驻 worktree

发布不在主检出里做（主检出停在 `develop`），而是每个环境一个**常驻 worktree**，
cd 进去再执行发布命令：

```bash
git branch stage develop && git branch production develop      # 只在第一次
git worktree add worktree/stage      stage
git worktree add worktree/production production
```

（`worktree/` 已在 .gitignore 里；也可以用 `worktree-manager` skill 创建。）
常驻 worktree 永远不删；新 worktree 里先 `pnpm install`（构建镜像本身不需要宿主装
依赖，但跑 `pnpm test:all` 与迁移/排障脚本需要）。

两个分支的来源**不一样**，这是并行安全的关键（完整规则见 `ai-native-workflow` 阶段 5、6）：

- `stage`：`git merge --no-ff develop` 后部署，允许混着多个任务。
- `production`：只合**单个已验收的 feature 分支**（`git merge --no-ff feature/<x>`），
  然后部署。**不要 merge develop 或 stage 进来** —— 那会把没验收的改动一起带上生产；
  而且一次发布一个 merge commit，出事时 `git revert -m 1` 才能干净地撤掉一个功能
  （见 operations.md「杠杆 A」）。

部署命令跑在哪个 worktree，就用哪份代码构建镜像 —— 没有镜像仓库，也没有按版本打的
tag（已知缺口，见文末）。所以**每个环境一个部署目录**同时意味着「一个环境一份代码」。
同一台机器上两个环境跑 `docker compose` 时，项目名默认取目录名（`stage` /
`production`），容器和卷天然隔离。

合并默认在本地做；仓库配了 remote 的话，每次合并后 push 对应分支。

## 首次部署

前提：

- 一台自有服务器，装好 Docker Engine 与 Compose v2（`docker compose version` 可用）；
- 一个指向服务器的域名（TLS 见本节末尾）；
- SMTP 授权码（QQ/163 邮箱设置里生成，**不是登录密码**）；
- 宿主能访问 `node:22-alpine`、`postgres:16-alpine`、`nginx:alpine` 镜像源。

```bash
git clone <repo> && cd <repo>
cp .env.example .env
# 逐项替换 .env 里的占位符；至少：
#   POSTGRES_PASSWORD / DATABASE_URL（两处密码保持一致）
#   JWT_SECRET / ENCRYPTION_SECRET（openssl rand -hex 32）
#   PUBLIC_ORIGIN（浏览器实际访问的完整 origin）
#   BOOTSTRAP_EMAIL / BOOTSTRAP_PASSWORD
#   SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASSWORD / SMTP_FROM

docker compose up -d --build          # 构建并启动；api 容器先迁移，再起 Nest
docker compose ps                     # 等 api / nginx 变为 healthy
docker compose exec api node dist/seed.js   # bootstrap owner + 内置角色 + demo 数据
curl -fsS http://localhost/healthz          # {"ok":true,"db":"ok"}
```

- **迁移在 API 容器启动时执行，先于 Nest。** compose 的 api 启动命令是
  `node dist/db/migrate.js && exec node dist/main.js`。这是必要的：API 在
  `onModuleInit` 里从 Postgres 加载工具注册表快照
  （`ToolRegistryService.loadFromSnapshot`），空库会以 `42P01` 直接退出，
  在空卷上直接 `up` 会变成重启循环。drizzle 在库里记录已应用的 migration，
  重复执行是幂等的。`migrations/` 已打进 API 镜像，`runMigrations` 从
  `dist/db/` 向上两级找到它。
- **需要「旧容器还在服务时先迁移」时，用一次性容器。** expand-only 的发布可以
  `docker compose run --rm api node dist/db/migrate.js`，它使用新镜像但不替换
  正在运行的 api；随后 `docker compose up -d` 切到新容器（启动时的迁移会再次执行，
  幂等）。
- **seed 是幂等的。** 重复执行不会覆盖已改过的 bootstrap 密码或设置；它创建
  bootstrap owner（首次登录强制改密）、四个内置角色与规则、设置、以及**开发用的 mock
  上游**（指向 `http://127.0.0.1:8788/mcp`）和两个 demo API Key。生产的真实上游请在
  管理台注册；demo Key 的明文只在首次 seed 时打印一次。
- **seed 的 mock 上游在容器里不可达。** mock server（`apps/api/scripts/mock-mcp-server.ts`）
  是开发工具，不在 compose 里。生产 seed 的这 3 个上游会显示 `unknown`/连接失败，
  这是演示数据，不是部署故障。
- **`PUBLIC_ORIGIN` 必须精确匹配浏览器地址**（协议 + 主机 + 端口）。`/mcp` 会校验
  `Origin` 与 `Host`，不一致返回 403；`ALLOWED_ORIGINS` 用逗号追加其它来源。
- **`EMAIL_CODE_TEST_MODE=1` 只能用于本地。** 它把验证码直接放进响应而不是发信；
  公开部署不要设置。SMTP 没配时密码登录仍可用，只是「发送验证码」这条路走不通。
- **TLS 不在 compose 里（已知缺口）。** 当前只发布 80 端口。生产环境
  `NODE_ENV=production` 会把登录 Cookie 标记为 `Secure`，除 `localhost` 外，
  纯 HTTP 的浏览器不会保存它，表现为「登录接口成功但立刻又回登录页」。所以公网部署
  必须在这个容器前面加 TLS：宿主 nginx/Caddy 反代并申请 Let's Encrypt 证书，或在本
  Nginx 配置里加 443 server 块并挂载证书。Let's Encrypt 的自动续期也不在仓库里。

## secret

**没有任何 secret 进仓库或镜像。** 全部在服务器上的 `.env` 里（已 gitignore），
compose 通过 `env_file` 注入容器；`.env.example` 只放占位符。

| 变量 | 用途 | 备注 |
| --- | --- | --- |
| `DATABASE_URL` | API 连接 Postgres | 容器内主机名是 `postgres`，不是 `localhost` |
| `POSTGRES_USER/PASSWORD/DB` | Postgres 初始化 | 改密码时同步改 `DATABASE_URL` |
| `JWT_SECRET` | 签/验控制面 JWT | `openssl rand -hex 32` |
| `ENCRYPTION_SECRET` | AES-256-GCM 主密钥 | 轮换会让已加密的存量值无法解密 |
| `PUBLIC_ORIGIN` | 浏览器同源地址 / Origin 校验 | 必须是用户实际访问的 origin |
| `ALLOWED_ORIGINS` | `/mcp` 额外允许的 Origin | 逗号分隔，可空 |
| `BOOTSTRAP_EMAIL/PASSWORD` | 首个 owner | 首次登录强制改密；之后改密不会回写 |
| `SMTP_HOST/PORT/USER/PASSWORD/FROM` | 验证码邮件 | 465 端口自动用 TLS |
| `DEMO_MODE` | 公开只读演示账号 | 默认 false；true 时 seed `test@example.com / test123456` 并在登录页展示。只用于演示环境，生产不要开 |
| `BACKUP_DIR` | `pg_dump` 输出目录 | compose 固定为 `/data/backups` 并挂卷 |

演示账号是 viewer + 只读 toolRole，不能改密、不能签 Key；它会公开在登录页，接真实
数据的环境必须保持 `DEMO_MODE=false`。

轮换 `JWT_SECRET` 会让所有已登录会话失效（可接受）；轮换 `ENCRYPTION_SECRET` 会让
用旧主密钥加密的存量数据无法解密，必须同时迁移数据，不能只改环境变量。

`.env` 的备份与访问权限按服务器 secret 管理：`chmod 600 .env`，不要进 shell 历史
（用编辑器写，不要 `export PASSWORD=...`）。

## 日常发布

```bash
# worktree/stage
git merge --no-ff develop -m "Promote develop to stage: <简述>"
pnpm test:all                                  # 合并前在 feature 分支上已跑过，这里复核
docker compose build                           # 先构建新镜像（此时还未切换流量）
docker compose run --rm api node dist/db/migrate.js   # 可选：旧容器仍在服务时先迁移
docker compose up -d                           # 切换 api + nginx（启动时也会先迁移，幂等）

# worktree/production（用户在 stage 验收通过后）
git merge --no-ff feature/<x> -m "Merge the <简述> into production"
pnpm test:all
docker compose build
docker compose run --rm api node dist/db/migrate.js   # 可选：旧容器仍在服务时先迁移
docker compose up -d
```

**顺序有讲究**：

- **容器启动时一定先迁移**：api 的启动命令是 `node dist/db/migrate.js && exec node
  dist/main.js`，所以无论是否手动 run，新代码都不会在未迁移的库上接流量。
- **想在旧容器停止前先迁移**：`docker compose run --rm api ...` 用**新镜像**执行
  migration，但不会替换正在运行的 api 容器；迁移成功后再 `up -d`。migration 只做
  加法（expand → migrate → contract，见 operations.md），所以旧容器在新表结构上仍能跑。
- **`run --rm` 会启动依赖（postgres）**；如果数据库已在运行则复用。不要用
  `docker compose exec` 做发布前迁移 —— 那跑的是**旧容器里的旧镜像**，不会包含本次
  新增的 migration 文件。
- **web 与 nginx 一起换**：`docker compose build` 同时构建 API 与 web 镜像，
  `docker compose up -d` 重建有变化的容器，新静态资源生效；时间窗口是秒级，
  没有蓝绿切换（已知缺口）。
- **没有镜像 tag 与回滚凭据**：回滚靠 git（见 operations.md 杠杆 A）重新构建，
  不是 `docker pull` 旧 tag。想做得更稳，后续可以给镜像打 release tag 并推进仓库。

发布后照 [operations.md](./operations.md) 的「发布后 15 分钟观察清单」走一遍。

## 已知缺口（不在本阶段范围）

- TLS / Let's Encrypt 证书与 443 端口未纳入 compose；上面已说明公网 HTTP 下
  `Secure` Cookie 的问题。
- 没有镜像仓库与按版本打的 tag，回滚是「回到 git 的某个提交再构建」。
- 没有备份 cron（Dec 5 spec 明确不做）；Backups 页只提供手动备份与历史。
- 进程内状态（会话/限流/熔断/并发）不跨实例：compose 固定单副本，扩到多实例需要
  先实现 `GovernanceState` 的 Redis 版本。
