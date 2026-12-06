# MCP 工具治理网关 · 重写课程（13 站）

> 对象：想通过「重写一个真实项目」准备面试的开发者。
> 目标：从源码重新推导需求，全量重写成 NestJS + Postgres + React 的多用户版本；每站都能讲清「是什么 / 为什么 / 怎么做 / 怎么验收 / 面试怎么讲」。
> 配套：[重写 spec](../specs/2026-12-05-mcp-gateway-rebuild.md) · [ADR 0003](../adr/0003-backend-runtime.md) · [ADR 0004](../adr/0004-no-cloudflare.md)

## 0. 课程原则

1. **先定位，再动手**：先写「输入 / 输出 / 失败 / 状态归属 / 落点」，再写代码。
2. **先断言，再实现**：能写测试的站，先写失败断言；卡住 15 分钟才看参照物。
3. **证据分层**：`A 文档声称` / `B 代码已实现` / `C 测试或 e2e 验证过` / `D 仅预留`。面试只讲 B/C。
4. **每站可演示**：每站结束能跑一条命令或打开一个页面看到结果。
5. **保留参照物对照**：遇到参照物的 bug/缺口，先复现、再修正、最后把两者都讲清楚。
6. **讲义按站写，开发按层切**：讲义顺序 = 学习顺序（13 站）；开发顺序 = 5 个批次（按抽象层横切）。两者用 US/AC 编号对齐。

## 1. 最终产出

- 一个可一键起的 **NestJS + Drizzle + Postgres + React** 管理台，双通道隔离（数据面 API Key / 控制面 JWT）；
- MCP 入口 `/mcp`、管理 API `/api/*`、健康 `/api/health`（Nginx 对外 `/healthz`）；
- 治理链、RBAC、审计、脱敏、限流、熔断、并发、多用户登录全部可演示；
- 10 个管理页（治理核心 6 页优先 + 运维 4 页），亮暗双主题；
- `pnpm test:all` 可重复跑；Docker Compose 一键部署；
- 一套面试话术：3 分钟介绍、8+ 个设计决策、3 个 bug 复盘、3 条边界。

## 2. 技术栈与决策出处

| 主题 | 决定 | 为什么 |
| --- | --- | --- |
| 运行时 | 自有服务器 Node 常驻进程 | 支付绑定硬约束，彻底不用 Cloudflare（见 ADR 0004） |
| 后端 | NestJS + Drizzle + Postgres | NestJS 与参照物一致、面试能讲深；Postgres 生产化友好（见 ADR 0003） |
| 前端 | Vite + React SPA | 完整保留模板的对接层纪律与 Storybook 工作流 |
| 状态 | 进程内 Map，收进 `GovernanceState` 接口 | 等价参照物单进程语义，预留 Redis 切换点 |
| 登录 | 邮箱验证码 + 密码，JWT 存 httpOnly Cookie | 浏览器场景抗 XSS；API Key 通道保持 Bearer |
| 视觉 | 重跑 design-system，亮暗双主题 | 视觉不是考点但要规范，token 系统天然支持双主题 |
| 范围 | 全量 10 页，治理核心 6 页优先 | 面试主线是治理链，运维页后补 |

## 3. 13 站与 5 批次对照

| 站 | 主题 | 对应批次 | 核心产出 |
| --- | --- | --- | --- |
| S0 | 需求全景 | — | 一页纸、两通道 + 治理链图 |
| S1 | 地基（NestJS + Postgres） | B1 | 可起的后端、schema/migrations、bootstrap owner |
| S2 | 多用户与鉴权（新） | B1 | 邮箱验证码/密码登录、JWT Cookie、双通道隔离、双角色 |
| S3 | RBAC + API Key | B1 | 通配符规则、allowedSet、可见即可调、Key 签发/吊销 |
| S4 | 注册表与上游 | B1 | 命名空间聚合、HTTP 上游、SSRF、mock server |
| S5 | MCP 传输与会话 | B1 | JSON-RPC、Session、SSE、DELETE |
| S6 | 治理链（核心） | B2 | 令牌桶、熔断、并发、routeCall 顺序 |
| S7 | 审计与留痕 | B2 | 异步攒批、PII 脱敏、变更记录 |
| S8 | 管理面 API | B2 | 上游/工具/权限/Key/审计 REST |
| S9 | 设计系统（新） | 阶段 3（B1 后 B3 前） | 线框图 + 亮暗双主题 DESIGN.md |
| S10 | React 管理台（10 页） | B3/B4/B5 | 组件三层 + 10 页 + 对接层 |
| S11 | 可观测与部署 | B5 | health/metrics、Docker Compose、Nginx |
| S12 | 验证与交付 | B5 | 五层测试、讲义/ADR 定稿、README |

## 4. 第 0 站 · 需求全景

**是什么**：这不是 API 网关，也不是 Agent 框架，而是「Agent 工具调用的治理中间层」。对上唯一 MCP Server，对下 N 个上游，中间一条固定顺序治理链。

**为什么**：直接从源码摘功能清单，会变成堆砌；先建立心智模型，才知道每个设计解决什么问题。

**怎么做**：
1. 读重写 spec 的 §问题/方案、ADR 0003/0004、参照物 README 与 `docs/learning/A/D`。
2. 写一页纸：定位、3 个不变量、主链路、双通道、3 条边界。
3. 画出 `/mcp` 与 `/api/*` 两条通道 + 治理链 6 步。
4. 写术语表：MCP、JSON-RPC、Streamable HTTP、SSE、Session、RBAC、令牌桶、三态熔断、信号量、SSRF、AES-GCM、JWT。

**怎么验收**：不看文档，3 分钟讲清定位/痛点/做法/边界；说出治理链 6 步与三条顺序理由。

**面试怎么讲**：先讲痛点（散落/粗放/不可追溯/泄漏/抖动），再讲「一个入口 + 一条链」，最后主动说边界（单机、进程内状态、无生产流量）。

## 5. 第 1 站 · 地基

**是什么**：把 NestJS、Drizzle + Postgres、配置、错误码、日志、seed 装起来；让后面每站有地方落。

**为什么**：地基决定三件事——配置从哪来、错误长什么样、表结构谁是唯一真源。这三件错了后面全返工。

**怎么做**：
1. `apps/api`：`main.ts`、`app.module.ts`、`config.ts`（env > 默认）、`common/`（错误码/日志/safeMessage）。
2. `db/schema.ts`（Postgres dialect）→ `db:generate` 生成 migration → `db:migrate` 应用。
3. 测试起一次性 Postgres 集群（`initdb`/`pg_ctl`，随机端口 + 临时目录，不改开发库；
   不需要 Docker）。
4. seed：bootstrap owner（`BOOTSTRAP_EMAIL`/`BOOTSTRAP_PASSWORD`）、内置角色/规则/设置。

**怎么验收**：`/api/health` 200；`pnpm db:migrate` 幂等；seed 后可查到 owner；纯函数测试绿。

**面试怎么讲**：为什么 `db/schema.ts` 是表结构唯一真源（migration 与行类型同源）；为什么时间统一 epoch ms；为什么 safeMessage 是安全边界。

## 6. 第 2 站 · 多用户与鉴权（新站）

**是什么**：管理端用邮箱验证码/密码登录拿 JWT，数据面用每用户签发的 API Key；两条通道代码路径隔离，角色分 `admin_role` 与 `tool_role`。

**为什么**：参照物只有单个 Admin Token，没有账号体系——这是它的明确缺口。多用户是这次重写最值得讲的新增设计。

**怎么做**：
1. `users` / `email_codes` 表；密码 PBKDF2 + 每用户 salt；验证码 6 位 SHA-256 + 5min TTL + 单次 + 尝试上限。
2. JWT 存 httpOnly Cookie（SameSite=Lax 抗 CSRF）；刷新令牌轮换。
3. 两套 Guard：`ApiKeyGuard`（`/mcp`）、`JwtGuard`（`/api/*`）；交叉使用凭据返回 401。
4. bootstrap owner 首次登录强制改密。
5. 邮件走 SMTP 授权码发送。

**怎么验收**：错误码登录失败、正确码成功、验证码过期/复用失败；API Key 进不了 `/api/*`，JWT 进不了 `/mcp`；bootstrap owner 改密后临时密码失效。

**面试怎么讲**：为什么 JWT 放 httpOnly Cookie 而不是 localStorage；为什么验证码只存哈希且单次；为什么 `admin_role` 与 `tool_role` 要拆开（避免管理员天然拥有全部工具权限）；为什么 bootstrap 用环境变量而不是开放注册。

## 7. 第 3 站 · RBAC + API Key

**是什么**：API Key 是数据面身份；RBAC 把「角色 → 通配规则 → 可见工具集」算出来；「可见即可调」是安全契约。

**为什么**：RBAC 错一条就是越权；缓存漏 bump 一处就是权限漂移；Key 存明文或错误回显就是凭据泄漏。

**怎么做**：
1. `crypto`：SHA-256、AES-256-GCM、timingSafeEqual、Key 生成。
2. `apikey`：签发/verify/吊销/轮换；60s cache + hashToId；吊销清双缓存。
3. `rbac`：通配符→正则缓存、首条命中、默认拒绝、deny 前置、ReDoS 防护、双版本缓存、`computeWithRules` 预览。
4. 纯函数测试：首条命中、默认拒绝、ReDoS、list/call 同源、预览不污染缓存、版本失效、observe。

**怎么验收**：11 项 RBAC 单测绿；越权 403；吊销即时；observe 下放行且审计出现 `rbac_would_forbid`。

**面试怎么讲**：为什么首条命中而不是多条合并；为什么缓存 key 同时含两个版本；ReDoS 怎么防；observe 为什么放行后还要继续走限流/熔断。

## 8. 第 4 站 · 注册表与上游

**是什么**：把 N 个上游的工具聚合成 `upstream__tool`；快照存注册表，覆写存管理员设置；上游池负责探活/重连；SSRF 负责出站安全。

**为什么**：没有命名空间就会工具名冲突；没有快照，重启时权限矩阵空白；没有 SSRF，管理员填一个 URL 就能探测内网。

**怎么做**：
1. `registry`：命名空间、快照/覆写、版本 bump、`listFor`、冷启动。
2. `upstream-manager`：HTTP client 池、探活、指数退避、crash loop 自动下线。
3. `ssrf`：blocklist/allowlist、ALWAYS_DENY、DNS 解析后按 IP 校验、禁重定向。
4. `scripts/mock-mcp-server`：HTTP mock（一期不做 stdio）。

**怎么验收**：注册 mock → `tools/list` 出现命名空间工具；下线 → `TOOL_NOT_FOUND`；私网/元数据地址被拒。

**面试怎么讲**：为什么快照和覆写分表；为什么 SSRF 只校验 hostname 不够；DNS rebinding 怎么防。

## 9. 第 5 站 · MCP 传输与会话

**是什么**：把 JSON-RPC 适配到 NestJS；用 `Mcp-Session-Id` 绑定协议状态；用 SSE 推 `tools/list_changed`；DELETE 结束会话。

**为什么**：MCP 会话不是登录态而是协议状态；caller 必须随会话固定，否则中途换 Key 会权限漂移。

**怎么做**：
1. `mcp.controller`：POST 解包/批量、initialize/ping/tools/list/tools/call/notification；GET SSE；DELETE。
2. `session.manager`：Map + TTL + 上限 + caller 固定 + 广播。
3. Origin/Host 校验；401 `WWW-Authenticate`；404 Session 不存在。

**怎么验收**：curl initialize 拿 `Mcp-Session-Id`；DELETE 后 404；非法 Origin 403；改工具后 SSE 收到 `list_changed`。

**面试怎么讲**：Session 为什么不是登录态；caller 为什么随会话固定；isError 与 JSON-RPC error 的分工。

## 10. 第 6 站 · 治理链（核心）

**是什么**：一条固定顺序、每步可短路的判定链：注册表 → RBAC → 限流 → 熔断 → 并发 → 转发；最后回填 metrics + audit。

**为什么**：顺序本身是安全/统计语义——权限在限流前（无权限不消耗令牌）、限流在熔断前（被限流不污染熔断统计）、熔断在并发槽前（熔断态不排队）。

**怎么做**：
1. `ratelimit`：令牌桶 key×tool、工具级覆写、retryAfterMs、sweep。
2. `breaker`：三态 + 单探针 + 窗口失败计数 + 迁移事件；客户端错误不计入。
3. `concurrency`：每上游信号量、maxQueue、queueMs、`finally release`。
4. `router`：6 步顺序、错误码、`fail()` 统一审计/metrics。
5. 三条顺序不变量测试。

**怎么验收**：连续调用触发 `RATE_LIMITED`；停上游触发 `UPSTREAM_DOWN`、冷却后半开；并发满触发 `UPSTREAM_BUSY` 且 active 归零；三条顺序不变量测试绿。

**面试怎么讲**：为什么不用 5 个 Interceptor；顺序三条理由；令牌桶 vs 固定窗口；熔断/限流/信号量各防什么；槽泄漏 bug 的成因与修法。

## 11. 第 7 站 · 审计与留痕

**是什么**：调用台账与变更台账；审计异步攒批、失败 fallback、启动回放；PII 入库前脱敏；错误净化与原文分离。

**为什么**：审计同步写会拖慢主链；脱敏放在查询时会让审计库本身成为最大泄漏面；没有变更记录，误改规则不可恢复。

**怎么做**：
1. `audit`：内存队列、定时/满批 flush、单事务、fallback JSONL、启动回放、退出 flush。
2. `redact`：手机/邮箱/身份证/银行卡，递归对象；敏感工具全量、普通工具摘要。
3. `safe-message`：剥离 stack/IP/SQL/路径/Bearer。
4. `change-log`：actor/action/before/after/diff；角色规则回滚。

**怎么验收**：每次 `tools/call` 有审计；手机号明文搜不到且 `redacted=1`；杀进程后 fallback 回放成功；改规则有变更记录且可回滚。

**面试怎么讲**：为什么审计不能同步写；进程崩溃丢什么；为什么脱敏在入库前；审计索引为什么按「安全部门的问题」设计。

## 12. 第 8 站 · 管理面 API

**是什么**：把治理能力暴露成 REST：上游/工具、角色/规则/权限矩阵、Key、审计、变更、报表、设置。

**为什么**：管理员改规则前必须能看到「会屏蔽多少现实调用」；预览必须与线上同源；报表的 p95 不能用 AVG 冒充。

**怎么做**：
1. 各 Controller + Zod DTO（Swagger 同源）+ Service + Repository。
2. 权限预览 `dryRun`、影响面量化、矩阵、回滚。
3. stats overview/timeseries/p95；settings 白名单 + 即时生效。

**怎么验收**：预览结果 = 保存后实际 allowedSet；回滚后规则一致且回滚本身留痕；p95 不是 AVG。

**面试怎么讲**：预览即所得靠什么；p95 怎么算；设置热更新怎么做；Swagger 与 Zod 如何防漂移。

## 13. 第 9 站 · 设计系统（新站）

**是什么**：在画布上跑 `product-wireframe`（管理台信息结构）→ `design-system`（亮暗双主题），定稿写入根 `DESIGN.md`，取代模板 Phosphor。

**为什么**：视觉不是考点，但管理台 10 页需要统一的信息结构和组件清单；亮暗双主题能讲「设计系统的一致性」。

**怎么做**：
1. `product-wireframe`：先出 3 个结构性分歧方案供选，选定后按用户旅程铺全景。
2. `design-system`：以线框图为输入，排 3 版视觉方案；定稿写入 `DESIGN.md`。
3. `pnpm tokens` 生成 `@theme`，`pnpm tokens:check` 防漂移。
4. 回补 spec 的 `AC-UI-n` 还原度验收。

**怎么验收**：`DESIGN.md` 每个 token 有亮/暗两份；`tokens:check` 绿；组件清单覆盖 6 页所需。

**面试怎么讲**：设计令牌为什么以 `DESIGN.md` 为真源而不是 `@theme`；亮暗双主题怎么保证一致性；为什么「同一功能含义 = 同一个组件」。

## 14. 第 10 站 · React 管理台（10 页）

**是什么**：10 个管理页 + 登录；TanStack Router/Query；组件三层；Storybook；对接层唯一取数。

**为什么**：管理台是治理能力的「可验收界面」；全仓唯一 fetch 和组件分层是 AI 可维护性的基础。

**怎么做**：
1. 路由 + 登录守卫 + 懒加载；布局/导航。
2. `api/client.ts` 唯一 fetch；资源 hooks + 缓存键；401 登出。
3. Basics/Composites/Business 三层；治理核心 6 页优先，运维 4 页后补。
4. 图表：Dashboard 趋势 + Reports 多图 + 熔断面板；手写 SVG 或轻量库。
5. Storybook play + a11y；Playwright e2e；UI 还原度走查。

**怎么验收**：未登录跳登录并保留 redirect；每页真实数据、三态齐全；1440/390 宽可用；`pnpm test:stories` 绿；还原度走查无不符。

**面试怎么讲**：TanStack 文件路由与守卫；为什么唯一 fetch；组件三层怎么防止领域逻辑泄漏；Storybook 怎么当组件契约。

## 15. 第 11 站 · 可观测与部署

**是什么**：health/metrics、事件循环监控、Docker Compose + Nginx 部署；SSE 配置；手动备份与恢复。

**为什么**：QPS/错误率看不出「事件循环卡住」；SSE 被反代缓冲会卡住；没有可恢复的备份，
一次误操作就是数据永久丢失。

**怎么做**：
1. `/api/health`（Nginx 对外 `/healthz`）、`/api/metrics`；事件循环 p50/p95/p99 监控。
2. 根 `Dockerfile` 多阶段构建 NestJS（Node 22 + pnpm），runtime 带 `postgresql-client`；
   `Dockerfile.web` 构建 SPA 后交给 `nginx:alpine`；`docker-compose.yml` 编排
   nginx + api + postgres，命名卷存数据库与 `/data/backups`。
3. Nginx `/mcp` 必须 `proxy_buffering off`、关 gzip、长 read timeout；TLS 用免费
   Let's Encrypt（当前作为已知缺口，由宿主反代或 443 server 块承担）。
4. api 容器的启动命令先 `node dist/db/migrate.js` 再 `exec node dist/main.js`：
   首次 `up` 不会在空库上启动 Nest（它启动时要读注册表快照）；发布时也可先用
   `docker compose run --rm api node dist/db/migrate.js` 在旧容器仍服务时迁移，
   再 `up -d` 切流量。备份走 Backups 页触发 `pg_dump`（不做 cron）。

**怎么验收**：`docker compose up -d --build` 后（执行一次 seed）/healthz 返回 200；
SSE 能收到通知；手动备份在卷里出现 `.dump` 文件；`docker compose config` 通过；
无付费服务。

**面试怎么讲**：为什么监控事件循环 p99；SSE 反代为什么要关 buffering；为什么不用 Cloudflare（支付绑定，见 ADR 0004）。

## 16. 第 12 站 · 验证与交付

**是什么**：五层测试、seed/mock、CI、README、模拟面试；把「我做过」变成「可复现证据」。

**为什么**：面试官不信功能列表，只信能跑的验收。

**怎么做**：
1. 五层测试：纯函数/story/服务/契约/e2e；`test:all` 串起来。
2. CI 跑 `test:all` + 构建。
3. mock MCP Server（HTTP）+ seed 走真实治理链。
4. README：定位、架构、取舍、边界、本地开发与 Docker 部署命令、已知缺口。
5. 13 站讲义与 ADR 0003/0004 定稿。

**怎么验收**：`pnpm test:all` 绿；CI 绿；`docker compose config` 通过、按 README 的
`docker compose up -d --build` 与迁移/seed/health 步骤可复现；README 与实现一致；能答高频题。

**面试怎么讲**：怎么证明项目有效；踩过什么 bug；哪些明确没做；起 3 个实例会怎样；换成 Redis/PG 要改什么。

## 17. 进度板约定

画布上「重写进度」区：每站一行，每个关键产出圆点；⬜ 未开始 / 🟦 进行中 / ✅ 验收通过；只改圆点状态，id 保持稳定；站里程碑在整站验收后才点亮。

## 18. 参考

- 参照物：`/Users/zerfei/Documents/project/knowledge/mcp-gateway`（README、`docs/项目学习讲义.md`、`docs/learning/A–K`）
- 在线文档：https://aibook.mvtable.com/mcp-docs/
- 当前仓库：[重写 spec](../specs/2026-12-05-mcp-gateway-rebuild.md) · [ADR 0003](../adr/0003-backend-runtime.md) · [ADR 0004](../adr/0004-no-cloudflare.md)
