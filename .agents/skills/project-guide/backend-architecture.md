# 后端架构

与 [frontend-architecture.md](./frontend-architecture.md) 同级。总览见
[architecture.md](./architecture.md)。

## 一条主线

**四层，依赖只指向内部。**

```
routes/*.controller.ts        HTTP + Swagger + Guard 装配   ← 唯一知道状态码的一层
   ↓
auth/ · gateway/ · governance/  业务服务（Nest provider）    ← 禁止 import HTTP 类型
   ↓
repositories/                 唯一访问数据库的地方            ← 返回领域对象，不返回数据库行
   ↓
db/schema.ts                  Drizzle Postgres 表定义         ← migration + 行类型同源
schemas/                      Zod DTO                        ← 校验 + 类型 + Swagger 同源
```

**没有单独的 `services/` 目录。** 业务服务类按领域放在 `auth/`、`gateway/`、
`governance/` 里，用 `@Injectable()` 注册进 `app.module.ts`。目录换了，约束没换：
它们仍然不许 import `Request` / `Response` / 状态码 / Nest HTTP 异常，失败用
`ServiceResult` 表达。

两处"同源"是同一个原则在两端的应用：**一份定义派生出多个产物，就不会有两份手写的
东西互相漂移**。前端是 Zod（校验/类型/文档），数据层是 Drizzle（migration/行类型）。

借了整洁架构里真正值钱的那条约束（依赖倒置），但**没有**引入实体／值对象／聚合根
那一整套形式 —— MCP 工具治理 这个规模撑不起，照抄出去只会变成"四层目录里五个三行文件"
的过度设计。等业务真的复杂到需要，再引入不迟。

## 目录

```
apps/api/
├── src/
│   ├── main.ts                     bootstrap · 关默认 body parser · 全局 Zod 管道 · Swagger
│   ├── app.module.ts               controllers / providers / 注入令牌装配
│   ├── config.ts                   env 读取（production 强制 DATABASE_URL）
│   ├── common/
│   │   ├── errors.ts               ServiceResult / FailureReason / GatewayToolError
│   │   ├── logger.ts               结构化 JSON 日志
│   │   ├── safe-message.ts         对外错误文案
│   │   └── event-loop.ts           事件循环 p50/p95/p99
│   ├── db/
│   │   ├── schema.ts               Postgres 表定义（**表结构的真源**）
│   │   ├── database.module.ts      连接池 + Drizzle（DATABASE 注入令牌）
│   │   └── migrate.ts              drizzle migrator（db:migrate 与容器启动共用）
│   ├── domain.ts                   领域对象与 Caller
│   ├── repositories/
│   │   ├── identity-repository.ts  用户 / 邮箱验证码 / API Key
│   │   ├── registry-repository.ts  角色规则 / 上游 / 工具快照与覆写 / 设置
│   │   ├── audit-repository.ts     审计与报表聚合
│   │   ├── governance-repository.ts 熔断事件 / 变更留痕
│   │   ├── backup-repository.ts    备份历史
│   │   └── health-repository.ts    select 1
│   ├── schemas/
│   │   ├── zod-dto.ts              createZodDto + ZodValidationPipe（Zod → Swagger 元数据）
│   │   ├── auth.ts · keys.ts · admin.ts · audit.ts · backups.ts · breaker.ts · mcp.ts
│   ├── auth/
│   │   ├── auth.service.ts         验证码 / 密码登录 / JWT / 刷新 / 登出
│   │   ├── apikey.service.ts       签发 / verify / 吊销 / 轮换
│   │   ├── rbac.service.ts + rbac-core.ts  规则加载与通配符匹配
│   │   ├── guards.ts               JwtGuard / ApiKeyGuard
│   │   ├── decorators.ts           CurrentUser / CurrentCaller
│   │   ├── crypto.ts               scrypt / AES-256-GCM / 哈希
│   │   └── mailer.ts               SMTP 发信
│   ├── gateway/
│   │   ├── registry.service.ts     工具注册表（快照 + 覆写 + 版本）
│   │   ├── upstream-manager.service.ts  HTTP 上游探活 / 退避 / 调用
│   │   ├── router.service.ts       六步治理链
│   │   └── ssrf.ts                 出站地址校验（DNS 解析后按 IP）
│   ├── governance/
│   │   ├── state.ts                GovernanceState 接口 + 进程内实现
│   │   ├── tokens.ts               GOVERNANCE_STATE 注入令牌
│   │   ├── ratelimit.service.ts · breaker.service.ts · metrics.service.ts
│   │   ├── audit.service.ts        攒批写库 + JSONL 兜底 + 脱敏
│   │   ├── audit-query.service.ts · statistics.service.ts
│   │   ├── permission.service.ts   RBAC 矩阵 / 预览 / 回滚
│   │   ├── change-log.service.ts · settings.service.ts
│   │   └── backup.service.ts       pg_dump 手动备份
│   ├── transport/
│   │   ├── mcp.controller.ts       手写 JSON-RPC + SSE + 会话
│   │   └── raw-body.ts             原始 body 读取（1 MB 上限）
│   ├── routes/
│   │   └── *.controller.ts         REST + Swagger 声明
│   └── seed.ts                     幂等 seed
├── drizzle.config.ts               只负责生成 migration
├── migrations/                     由 db:generate 生成（含 meta/ 快照与 journal）
├── scripts/mock-mcp-server.ts      mock HTTP MCP 上游（开发与 E2E）
└── test/                           服务层 · 路由 / 契约 + 一次性 Postgres setup
```

## 每层的硬约束

| 层 | 禁止 | 为什么 |
| --- | --- | --- |
| `routes/*.controller.ts` | SQL、业务规则、手写校验 | Zod 管道已在 handler 之前挡掉非法输入；Guard 处理鉴权；controller 只编排和映射结果 |
| 业务服务（`auth/`、`gateway/`、`governance/`） | `Request` / `Response` / 状态码 / Nest HTTP 异常 / Express 类型 | 这样它才能被 MCP 传输、定时任务或别的一次性脚本复用 —— 那些场景没有 HTTP，也不该知道 401 还是 503 |
| `repositories/` | HTTP 概念；导出数据库行类型 | 换库、改列名、加索引不外溢；"没找到"用 `null` 表达，不是 404 |
| `db/schema.ts` | HTTP、业务规则 | 只描述表结构；它是 migration 和行类型的共同来源 |
| `schemas/` | HTTP、SQL | 只描述数据；`createZodDto` 额外把字段元数据喂给 Swagger |

`GatewayToolError`（`common/errors.ts`）是**领域错误**，不是 HTTP 异常：它携带 MCP
错误码（`RATE_LIMITED`、`UPSTREAM_DOWN`…），最终以 MCP `isError:true` 或控制器
自己选择的状态码出现。业务服务抛它不违反上表；抛 `NotFoundException` 这类 Nest
HTTP 异常才违反。

## services 为什么用结果联合而不是抛异常

```ts
type ServiceResult<T> = { ok: true; value: T } | { ok: false; reason: FailureReason };

type FailureReason =
  | "not_found" | "invalid" | "forbidden" | "conflict"
  | "expired" | "rate_limited" | "unavailable";
```

"没找到 / 无权限 / 冲突"是这个领域的**正常结果**，不是异常。编码进返回类型，
controller 就不可能忘记处理 —— 编译器会检查。状态码的映射只发生在 controller 层，
而且不同接口可以选择不同的映射方式：

- `AuthController` 把登录失败映射成 **401**；
- `BackupsController` 把 `unavailable` 映射成 **503**（`ServiceUnavailableException`）；
- `PermissionController` / `SettingsController` 返回 **200 + `{ ok:false, reason }`**，
  由前端统一展示。

三种都合法，共同点是 **service 不知道 HTTP**。这就是分层不是装饰品的地方：
`test/rbac-service.test.ts`、`test/governance-services.test.ts` 整个文件没有
Request、Response、状态码；哪天某个 service 开始 import HTTP 类型，服务层测试会
直接编译不过。

## 业务规则放哪：三个真实例子

**治理链的顺序**是业务不变量，所以它在 `gateway/router.service.ts`，不在 controller、
也不在拦截器里：

1. 注册表（工具不存在 = 不可见）
2. RBAC（无权限不消耗令牌）
3. 限流（被限流不污染熔断统计）
4. 熔断（熔断态不排队）
5. 并发槽（按上游上限）
6. 转发 + 脱敏/审计/指标

四条"不"就是顺序的理由。写成显式 `await` 而不是 Nest Interceptor，是因为顺序本身
是安全与统计的不变量，不能靠装饰器执行顺序去猜。

**权限预览与线上判定同源**：`governance/permission.service.ts` 的 `preview` 与
`saveRules` 都调用 `rbac.computeWithRules`，`dryRun` 只算不写；回滚从
`change_logs` 的 `before` 快照恢复，再走一遍同一个归一化函数。预览说会丢的权限，
保存后就是会丢 —— 不是第二套过滤逻辑。

**审计先脱敏再落库**：`governance/audit.service.ts` 在入队时脱敏，攒 100 条或每 2 秒
批量写库；写失败追加 JSONL，进程重启时回放并删除。查的时候不再脱敏，所以数据库
本身不会成为最大的 PII 泄漏点。

## 表结构：定义在哪、怎么改

**真源是 `src/db/schema.ts`**（Drizzle），不是 `.sql` 文件。改表的流程：

```bash
# 1. 改 src/db/schema.ts
pnpm --filter @app/api db:generate   # 生成 migrations/NNNN_*.sql
pnpm db:migrate                      # Node + pg 把 migration 应用到 DATABASE_URL
```

**分工**：drizzle-kit 只负责**生成** SQL，`db/migrate.ts` 的 `runMigrations` 负责
**应用**。开发、测试、生产走同一个应用函数，所以不会出现"本地能跑、线上漏了一条"。
不用 `drizzle-kit push` —— 它绕过 migration 记账，回滚与审计都没有依据。

生产容器启动时先迁移再起 Nest：

```
node dist/db/migrate.js && exec node dist/main.js
```

这不是洁癖：`ToolRegistryService.onModuleInit` 会从 Postgres 读工具快照，空库会以
`42P01` 直接退出，在空卷上 `docker compose up` 会变成重启循环。drizzle 在库里记录
已应用的 migration，重复执行是幂等的。`migrations/meta/`（快照 + journal）必须入库 ——
drizzle-kit 靠它算出下一次 diff。

**migration 只做加法**（expand → migrate → contract，见
[operations.md](./operations.md)）：删列、改名放到后续版本，否则代码回滚后旧版本会
读到它不认识的表结构。drizzle 不生成 down migration。

## 为什么用 ORM 而不是裸 SQL

参数化查询本身没有注入风险，但字符串 SQL 有三个弱点，其中前两个是**静默**的：

1. SQL 字符串没有类型检查，表名列名写错要到运行时才炸
2. 行类型是手写的，和 `.sql` 靠人保持一致 —— 改了列名忘了改类型，TS 编译照样通过
3. 动态更新需要拼 `SET ${sets.join(", ")}`，是"后来有人把用户输入拼进去"的经典起点

现在这三个都消失了：行类型由 `$inferSelect` 推导，改列名会在**所有引用处**编译报错；
部分更新由对象字面量表达而不是字符串拼接。代价是多一层抽象和一个依赖；复杂查询偶尔
要用 `sql\`\`` 逃生，那是可以接受的出口。

## 数据建模的几个决定

**时间统一用 epoch 毫秒 BIGINT**（`bigint(name, { mode: "number" })`）。Postgres 的
`INTEGER` 是 32 位，装不下毫秒时间戳（当前约 1.79e12）；用 BIGINT 保留 epoch-ms
语义，从 Postgres 到浏览器之间没有任何一处需要解析或重新解释时区。

**布尔在表里是 INTEGER 0/1**，由 repository 负责 `0/1 ↔ boolean` 的转换，
所以这个表示形态不会逃出 repository 层。

**`audit_logs` 是反范式的快照**：`user_name`、`team`、`tool`、`upstream` 是历史值，
不是外键 join。用户改名、工具下线之后，"当时叫什么"才是让这条记录可读的信息；
`audit_logs` 也没有更新/删除的业务路径，它是 append-only。

**工具快照与管理员覆写分表**：`tools_snapshot` 在刷新上游时被整体覆盖，
`tool_overrides` 独立存放，所以一次 refresh 不会销毁管理员改过的描述、启用状态与限流值。

**API Key 只存哈希与前缀**：明文只在签发时返回一次；列表、审计、日志里都拿不到。
控制面角色在 `users.admin_role`，数据面角色在 Key 的 `tool_role` —— 管理员不会
因为登录后台就自动拿到所有工具。

## API 文档 = 可执行契约

后端没有 Storybook 那样的视觉画廊，因为接口不是视觉的。它的对应物是**可执行契约**：

- `schemas/` 里一份 Zod schema 通过 `createZodDto` 同时产出**运行时校验、TS 类型、
  Swagger DTO 元数据**；`ZodValidationPipe` 在全局执行
- `/openapi.json` —— 机器可读契约，可用于客户端 codegen
- `/docs` —— Swagger UI 交互式控制台，能读能试（等价于 Storybook 之于组件）

**关键在于它不会腐烂**：文档由做校验的那份 schema 派生，所以它描述的行为必然就是
真实行为。路由测试会请求 `/openapi.json` 并断言文档可用；接口响应的形状仍由路由
测试直接断言，Swagger 只是同一份 DTO 的另一个产物。

校验失败统一返回 **400 + `{ error, fields }`**（`ZodValidationPipe`），所以客户端
只需处理一种字段错误格式；`packages/shared` 的 `ApiError` 是这层的类型契约。

## 鉴权：两条通道，互不复活

- **控制面 `/api/*`**：邮箱验证码或密码登录，JWT 放在 **httpOnly Cookie**
  （`mgw_jwt` + `mgw_refresh`），由 `JwtGuard` 校验。首次登录 `mustChangePassword`
  为真时，除改密/登出/`me` 外的管理接口返回 412。
- **数据面 `/mcp`**：Bearer API Key，MCP controller 调 `ApiKeyService.verify` 校验。

两条通道的校验互不读取对方的凭据：API Key 进不了 `/api/*`，JWT 进不了 `/mcp`。
Guard 属于 HTTP 层，可以抛 Nest 异常；业务服务不行。

## 控制面授权：角色与能力矩阵

- 控制面只有三个角色：`owner` / `admin` / `viewer`。能力矩阵的唯一真源是
  `packages/shared/src/authz.ts` 的 `can(role, action)`：后端 `RolesGuard` 与前端
  导航/按钮都调用它，改规则只改这一处。
- 路由用 `@RequireCapability("users:read")` 一类装饰器声明能力，controller 不写
  "如果角色是 owner" 的分支；`RequireCapability` 的元数据由 `RolesGuard` 读取。
- `JwtGuard` 每个请求都用 `IdentityRepository.findUserById` 重读用户的
  `admin_role`/`status`，所以改角色或停用在下一次请求就生效，不依赖 JWT 过期；
  停用还会清掉该用户 Key 的验证缓存，但不会把 Key 标记为吊销。
- 用户与角色写操作在 `auth/user.service.ts` / `auth/role.service.ts`；`users.kind`
  (`human`/`service`) 与 `users.is_demo` 是表结构的一部分（`db/schema.ts`）。服务
  账号不能登录，只能持有 Key；最后一个 active owner 不能被降级或停用。
- admin 可以签发 Key，但 `canGrantToolRole("admin", toolRole)` 拒绝 `admin`
  toolRole；轮换也走同一检查，不能用旧 Key 的 toolRole 绕过。

## MCP 传输

`transport/mcp.controller.ts` 是手写的 JSON-RPC 端点，**不是** REST DTO：

- `POST /mcp`：`initialize` / `tools/list` / `tools/call` / `ping`；会话固定
  `Mcp-Session-Id`，caller 在 initialize 时锁定，换 Key 不会切换身份。
- `GET /mcp`：SSE 长连接，25 秒心跳；`notifications/tools/list_changed` 通过它广播。
- `DELETE /mcp`：结束会话。
- 原始 body：`main.ts` 关闭 Nest 默认 body parser，`/api` 单独挂 `express.json()`，
  `/mcp` 用 `readRawBody` 以 1 MB 上限读取。否则 JSON-RPC 流会被提前消费。
- Origin/Host 校验：Origin 只接受 `PUBLIC_ORIGIN` 与 `ALLOWED_ORIGINS`；Host 另外
  允许本机回环地址。用于防止 DNS rebinding。

会话、限流桶、熔断状态、并发槽都在 `GovernanceState` 后面。一期是进程内 Map，
所以 compose 固定单副本；多实例需要 Redis 实现（见
[architecture.md](./architecture.md) 的「单实例前提」）。

## 上游 MCP 客户端与健康

- `gateway/upstream-client.service.ts` 用官方 `@modelcontextprotocol/sdk` 的 `Client` +
  `StreamableHTTPClientTransport`，由 SDK 处理 `initialize` 握手、`Mcp-Session-Id`、
  `Accept` 协商与 SSE 帧；网关只补三件事：解密 `upstreams.headers_enc` 后注入请求头
  （传输层保留头会被过滤）、每次请求重查 SSRF（redirect 关闭）、session 失效时重建一次
  客户端。注册 / 刷新用临时 client，探活与工具调用复用按上游缓存的 client。
- `gateway/upstream-admin.service.ts` 负责凭据生命周期：编辑时只有 protocol + host + port
  未变才允许沿用已存 headers；origin 变化必须重填或清除。`headers: {}` 允许“保存但不
  验证”，上游会显示为 down 且旧工具快照保留；`POST /api/upstreams/test` 只测连接，
  不写快照、不写变更记录。
- `gateway/upstream-manager.service.ts` 每 30 秒扫一次到期的上游：`lastStatus` 为 `up`
  的 5 分钟一探，其余 30 秒；探活先 `ping`，方法不存在再退回 `tools/list`。连续 5 次
  失败自动停用上游。失败原因经 `safeMessage` 写入 `lastError`，`lastCheckedAt` 同步更新；
  工具调用只影响熔断与审计，不改健康状态。
- 三轴的展示口径见根目录 `CONTEXT.md`：`enabled` / `lastStatus` / breaker 正交，
  复合状态在前端 Business 层计算。

## 健康检查与指标

- `GET /api/health`：数据库能 `select 1` 时 200 `{ ok: true, db: "ok" }`，不能时
  503 `{ ok: false, db: "error" }`。不鉴权 —— uptime 探针没有凭据，响应里也没有
  可泄漏的东西。它是 compose healthcheck 与 E2E 栈的就绪探针。
- `GET /api/metrics`：uptime、事件循环 p50/p95/p99、活跃会话数。QPS 与错误率看不出
  "事件循环卡住"，这个能。

## 测试接缝

- **服务层（③）**：`test/*-service.test.ts` 用 Nest `TestingModule` 实例化某个业务
  provider，依赖用假对象注入。不经过 HTTP，测试体也不连数据库 —— 测的是纯业务规则
  （global setup 仍会起一次性库，因为同一次 `vitest run` 里的路由测试要用）。
- **路由 / 契约（④）**：`test/*-api.test.ts` 用 `createTestApp`（真实 `AppModule`）
  + Supertest 打真实 HTTP 路径；全局 setup 用 `initdb`/`pg_ctl` 起一次性 Postgres、
  跑 migration、seed 一次。没有 mock 数据库，也没有共享开发库。

跑法与节奏见 [testing.md](./testing.md) 与 `tdd` skill。

## 加一个接口的顺序

1. `@app/shared` 加线上类型（**前后端都需要才加**；只有后端用的领域对象放
   `src/domain.ts`）
2. `db/schema.ts` 改表结构 → `pnpm --filter @app/api db:generate`；本地 `pnpm db:migrate`
3. `schemas/` 定 Zod schema 与 DTO（校验 + 类型 + Swagger 一次完成）
4. `repositories/` 用 Drizzle 写查询，返回 `domain.ts` 的对象；"没找到"返回 `null`
5. 业务服务放所属领域目录，写规则并返回 `ServiceResult`
6. `routes/*.controller.ts` 加 decorator / Guard / Swagger 声明，决定 `ServiceResult`
   怎么映射成响应
7. `test/` 补服务层测试（有业务规则时）+ 路由测试；改了契约就断言 `/openapi.json`
