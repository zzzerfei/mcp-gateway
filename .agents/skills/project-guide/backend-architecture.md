# 后端架构

与 [frontend-architecture.md](./frontend-architecture.md) 同级。总览见
[architecture.md](./architecture.md)。

## 一条主线

**四层，依赖只指向内部。**

```
routes/         HTTP + OpenAPI 声明   ← 唯一知道状态码的一层
   ↓
services/       业务规则               ← 禁止 import 任何 HTTP 类型
   ↓
repositories/   唯一访问数据库的地方    ← 返回领域对象，不返回数据库行
   ↓
db/schema.ts    Drizzle 表定义         ← migration + 行类型同源
schemas/        Zod 契约               ← 校验 + 类型 + OpenAPI 同源
```

两处"同源"是同一个原则在两端的应用：**一份定义派生出多个产物，就不会有两份手写的
东西互相漂移**。前端是 Zod（校验/类型/文档），数据层是 Drizzle（migration/行类型）。

借了整洁架构里真正值钱的那条约束（依赖倒置），但**没有**引入实体／值对象／聚合根
那一整套形式 —— MCP 工具治理 这个规模撑不起，照抄出去只会变成"四层目录里五个三行文件"的
过度设计。等业务真的复杂到需要，再引入不迟。

## 目录

```
apps/api/
├── src/
│   ├── index.ts                    app 装配 · defaultHook · /openapi.json · /docs
│   ├── routes/
│   │   ├── upstreams.ts                createRoute + handler
│   │   ├── health.ts               GET /api/health（骨架，见下）
│   │   └── test-support.ts         仅 E2E 挂载（见下）
│   ├── services/
│   │   ├── upstream-service.ts         业务规则 + ServiceResult
│   │   └── health-service.ts
│   ├── repositories/
│   │   ├── upstream-repository.ts      Drizzle 查询，返回领域对象
│   │   ├── activity-repository.ts
│   │   ├── health-repository.ts    select 1
│   │   └── test-support-repository.ts
│   ├── db/
│   │   └── schema.ts               Drizzle 表定义（**表结构的真源**）
│   └── schemas/
│       ├── upstream.ts                 Zod：一份定义产出四样东西
│       └── health.ts
├── drizzle.config.ts
├── migrations/                     由 db:generate 从 schema.ts 生成
│   ├── 0000_init.sql
│   └── meta/                       drizzle-kit 的快照与 journal
└── test/                           路由 · 契约 · 服务层
```

## 每层的硬约束

| 层 | 禁止 | 为什么 |
| --- | --- | --- |
| `routes/` | SQL、业务规则、手写校验 | schema 已在 handler 之前挡掉非法输入，handler 只会看到合法数据 |
| `services/` | `Response` / 状态码 / Hono context | 这样它才能被 queue consumer、cron、RPC 复用 —— 那些场景没有 Request |
| `repositories/` | HTTP 概念；导出数据库行类型 | 换库、改列名、加索引不外溢；"没找到"用 `null` 表达，不是 404 |
| `db/schema.ts` | HTTP、业务规则 | 只描述表结构；它是 migration 和行类型的共同来源 |
| `schemas/` | HTTP、SQL | 只描述数据 |

## services 为什么用结果联合而不是抛异常

```ts
type ServiceResult<T> = { ok: true; value: T } | { ok: false; reason: "not_found" }
```

"没找到"是这个领域的**正常结果**，不是异常。编码进返回类型，路由就不可能忘记处理
—— 编译器会检查。状态码的映射只发生在 routes 层，这是它唯一的职责。

`test/upstream-service.test.ts` 是这套分层不是装饰品的证据：整个文件没有 Request、
没有 Response、没有状态码。哪天 service 开始 import HTTP 类型，那个测试会直接编译不过。

## 业务规则放哪：一个真实例子

"每次改动上游工具都要记进审计日志"是**业务规则**，不是 HTTP 的事也不是 SQL 的事。
所以它在 `services/upstream-service.ts`：

- `registerUpstream` 写入上游工具后追加一条 `created`
- `updateUpstream` **先读旧状态**，因为"算 completed 还是 reopened"取决于变化本身，
  单看 patch 判断不出来；只改标题不产生活动条目
- `deleteUpstream` **先取标题再删**，因为活动条目要比那一行活得久

放在 services 的收益很具体：将来加一个 cron 批量归档上游工具，它复用同一个 service，
审计日志自动就对；如果这段逻辑写在 route 里，cron 那条路径会静默地不记录。

## 表结构：定义在哪、怎么改

**真源是 `src/db/schema.ts`**（Drizzle），不是 `.sql` 文件。改表的流程：

```bash
# 1. 改 src/db/schema.ts
pnpm --filter @app/api db:generate       # 生成 migrations/NNNN_*.sql
pnpm --filter @app/api db:migrate:local  # wrangler 应用到本地 D1
```

**分工**：drizzle-kit 只负责**生成** SQL，`wrangler d1 migrations apply` 负责**应用**。
不用 `drizzle-kit push` —— 让 wrangler 保持唯一的应用者，测试与 E2E 里那套读
`migrations/` 的路径就不用改，线上也仍然走 Cloudflare 自己的 migration 记账。

### 为什么用 ORM 而不是裸 SQL

原先是 `db.prepare("SELECT * FROM upstreams WHERE ...").bind(...)`。参数化查询本身没有
注入风险，但有三个弱点，其中前两个是**静默**的：

1. SQL 字符串没有类型检查，表名列名写错要到运行时才炸
2. 行类型（`UpstreamRow`）是手写的，和 `.sql` 靠人保持一致 —— 改了列名忘了改类型，
   TS 编译照样通过
3. `updateUpstream` 需要拼动态 SQL（`SET ${sets.join(", ")}`），是"后来有人把用户输入
   拼进去"的经典起点

现在这三个都消失了：行类型由 `$inferSelect` 推导，改列名会在**所有引用处**编译报错
（实测：改一个列名产生 3 处 error），部分更新由对象字面量表达而不是字符串拼接。

代价是多一层抽象和一个依赖；复杂查询偶尔要用 `sql\`\`` 逃生，那是可以接受的出口。

## 数据建模的两个决定

**`audit_log.tool_name` 是反范式的快照**，不是外键 join。活动条目是**历史**：
上游工具改名或删除之后，"当时叫什么"才是让这条记录可读的信息，join 会篡改历史。
同理 `upstream_id` 刻意不设外键约束 —— 上游工具删了，记录要留下。

**时间统一用 epoch 毫秒 INTEGER**（`mode: "number"`），不用 SQLite 的 TEXT datetime，
也不让 Drizzle 水合成 `Date`。因为 `@app/shared` 的线上格式是 `number`，
存成 ms 意味着从 D1 到浏览器之间没有任何一处需要解析或重新解释时区。

**布尔用 `mode: "boolean"`**：SQLite 没有布尔类型，Drizzle 在读写两个方向上做
0/1 ↔ true/false 转换，所以 0/1 这个表示形态不会逃出 repository 层。

## 路由顺序有一处坑

`/upstreams/activity` **必须注册在 `/upstreams/{id}` 之前**，否则 "activity" 会被当成 id
捕获，然后被 id schema 的 `t_` 前缀规则拒成 400 —— 一个很难看出根因的报错。
`test/upstreams.test.ts` 里有一条测试专门钉住这个顺序。

## API 文档 = 可执行契约

后端没有 Storybook 那样的视觉画廊，因为接口不是视觉的。它的对应物是**可执行契约**：

- `schemas/` 里一份 Zod schema 同时产出**运行时校验、TS 类型、OpenAPI spec、交互式文档**
- `/openapi.json` —— 机器可读契约，可用于客户端 codegen
- `/docs` —— Scalar 交互式控制台，能读能试（等价于 Storybook 之于组件）

**关键在于它不会腐烂**：文档是从做校验的那份 schema 生成的，所以它描述的行为
必然就是真实行为。`test/openapi.test.ts` 直接对文档做断言 —— 有人加了没 schema 的
路由、或改了字段名，测试就红。

用 `app.doc31()` 而不是 `app.doc()`，原因见 [gotchas.md](./gotchas.md)。

## 校验规则同源

标题规则写在 `@app/shared`，浏览器和 Worker 执行同一条。收益很实际：空标题在前端
就被拦住不必往返，而后端仍然独立校验，不信任客户端。

schema 层统一返回 **400 + `{ error, fields }`**（`index.ts` 的 `defaultHook`），
所以客户端只需处理一种错误格式。

## 测试专用路由

`routes/test-support.ts` 提供 `POST /api/test/reset` 清空所有表，**只在
`E2E_SUPPORT === "1"` 时可达**。

为什么需要它：E2E 每个 spec 要从空库开始，但走公开 API 逐个删上游工具**清不掉审计日志**
（那是设计如此，它是历史）—— 于是审计日志跨 spec 累积，断言开始命中多个元素。
这个问题就是这么被发现的。

为什么做成路由而不是让测试直连 D1：直连会让测试耦合到表结构，并绕过整个分层。
走路由则和其他请求同一条路径，且数据库访问仍然只在 repository 里。

开关用 wrangler var 而不是嗅探环境变量 —— 线上暴露什么由**被 review 的配置**决定。
只有 `wrangler.jsonc`（本地与测试）带这个 var；`wrangler.staging.jsonc` /
`wrangler.production.jsonc` 不带，该路由就 404。`test/test-support.test.ts` 读这两份
部署配置的 vars 跑一遍，任何一份加上 `E2E_SUPPORT` 测试就红。

清哪些表**不手写**：repository 从 `db/schema.ts` 里自动收集所有表，倒序删（后声明的子表先删），
批里先 `PRAGMA defer_foreign_keys = on`，所以加了新表、加了外键都不用回来改它。
前提是**所有表都声明在 `db/schema.ts` 里**（这本来就是真源规则）。

## 健康检查

`GET /api/health` 是骨架的一部分（实例化后保留）：D1 能查询时 200 `{ ok: true, db: "ok" }`，
不能时 503 `{ ok: false, db: "error" }`。四层照常分：route 只映射状态码，service 定义
"健康 = 数据库应答"，repository 做 `select 1`。不鉴权 —— uptime 探针没有凭据，响应里也
没有可泄漏的东西。它是 E2E 栈的就绪探针，也是 [operations.md](./operations.md)
发布后观察清单的第一项。以后加了别的关键依赖（队列、R2），在 schema 里加字段，不改 `db` 的含义。

## 加一个接口的顺序

1. `@app/shared` 加线上类型（前后端都需要才加）
2. `db/schema.ts` 改表结构，然后 `pnpm --filter @app/api db:generate` 生成 migration
3. `schemas/` 定 Zod 契约
4. `repositories/` 用 Drizzle 写查询，返回领域对象
5. `services/` 写业务规则，返回 `ServiceResult`
6. `routes/` 用 `createRoute` 声明，映射状态码
7. `test/` 补路由测试 + 契约断言；有业务规则就补服务层测试
