# 56 卡需求表（NestJS + React 版）

> 这是 [重写 spec](./spec.md) 的执行清单。每张卡都要求「需求 → 验收 → 落点 → 依赖/偏差」。
> 原项目旧卡（Workers 版）在 `git show HEAD:docs/重写需求卡.md`；本表按 NestJS + React 混合架构重写。

## 约定

- **P0/P1** 只是本课程的自拟优先级，不是外部 PRD。
- **落点** 是目标文件，不是当前已存在文件；Station 1 会先建骨架。
- **验收** 以可执行命令/断言为准；课里会把这些命令接到 `pnpm test:all`。
- 标 ⚠️ 的卡带「与原项目的明确偏差」，课程里会保留原实现对照。
- M8 的 R8.5/R8.6 在本表按逻辑顺序排列（指标 → HTTP → SSE → 备份 → Grafana → IM），与旧 56 卡文档的编号顺序略有不同，但总数仍为 6 张。
- 每张卡完成时，在课程进度板上点亮对应圆点；不要用“代码写完”代替“验收通过”。

---

## M0 · 骨架与启动（6 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R0.1 | 三级配置：内置默认 < `config/gateway.json` < 环境变量；`MGW_SECRET_FILE` / `ADMIN_TOKEN_FILE`；`ADMIN_TOKEN` 未配置拒绝启动；`MGW_SECRET` 开发兜底并告警 | 改 `MGW_PORT` 后 `/healthz` 反映新端口；缺 `ADMIN_TOKEN` 启动失败；`_FILE` 可注入 | `apps/api/src/config/config.service.ts`、`config/gateway.json`、`.env.example` | 无 |
| R0.2 | NestJS 应用装配：Config → Database → Auth/Governance/Notify（全局）→ Gateway → Transport/Admin；`BootstrapService` 统一启动编排 | `pnpm --filter @app/api build` 通过；模块依赖图无循环；health 路由可用 | `apps/api/src/app.module.ts`、`bootstrap.service.ts`、`main.ts` | R0.1 |
| R0.3 | `/healthz`：进程 + 库可写 + 上游概览，不探测上游；优雅退出：flush 审计、关上游、关库 | `/healthz` 200；SIGTERM 后无残留进程；退出前最后一条审计落库 | `apps/api/src/admin/system.controller.ts`、`main.ts`、`bootstrap.service.ts` | R0.2 |
| R0.4 | 事件循环延迟监控：`perf_hooks.monitorEventLoopDelay` 5s 采样，输出 p50/p95/p99/max/mean；p99>200ms 告警 | `/healthz` 含 `el_p99_ms`；`/metrics` 含五个分位；告警可触发 | `apps/api/src/common/event-loop-monitor.ts`、`notify/im.service.ts` | R0.3 |
| R0.5 | 统一错误码 + 日志（stderr 单行 JSON）+ Zod 异常过滤器；body 10mb；禁止 stdout 日志 | 非法入参返回 400 `{ error, fields }`；日志不污染 stdout；错误码集中 | `apps/api/src/common/{errors,logger,zod-exception.filter}.ts`、`main.ts` | R0.2 |
| R0.6 | `safeMessage`：剥离 stack、内网 IP:Port、SQL、绝对路径、Bearer，截断 200 字符；原始错误只进审计 | 单测：含 IP+token+路径的错误，返回值不含它们；审计 `error_msg` 保留原文 | `apps/api/src/common/safe-message.ts` + 单测 | R0.5 |

## M1 · 数据底座（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R1.1 | TypeORM 11 张表 / 7 个实体文件（roles、role_rules、api_keys、upstreams、tools_snapshot、tool_overrides、audit_logs、change_logs、settings、circuit_breaker_events、backups）；时间 INTEGER epoch ms | 启动建表；`sqlite3 .tables` 11 张；TypeORM 实体与表一致 | `apps/api/src/database/entities/*.entity.ts`、`data-source.ts`、`database.module.ts` | R0.2 |
| R1.2 | 审计索引按「安全部门问句」：ts、user+ts、tool+ts、upstream+ts、sensitive+ts、key_id+ts、request_id | `EXPLAIN QUERY PLAN` 命中对应索引；7 组存在 | `audit.entity.ts` 的 `@Index` | R1.1 |
| R1.3 | seed：3 个内置角色（intern/support/admin）+ 规则（deny 前置）+ 13 个 settings + 首次演示 admin Key；幂等 | `pnpm seed` 后查到角色/规则/设置；重复执行不重复插入；Key 只在空库签发 | `apps/api/src/database/seed.ts` | R1.1 |
| R1.4 | SQLite WAL 四条 PRAGMA（journal_mode/busy_timeout/foreign_keys/synchronous）+ `db.backup()` 在线备份 | `PRAGMA journal_mode` = wal；备份文件可打开且字节一致；WAL 下不丢最后事务 | `database.module.ts`、`governance/backup.service.ts` | R1.1 |

## M2 · 鉴权与权限（7 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R2.1 | API Key：`mgw_live_` + 24B base64url；只存 SHA-256；prefix；签发/verify/吊销/轮换；60s authCache；吊销清 authCache + hashToId；last_used 节流 | 签发只回明文一次；吊销后立即 401；轮换宽限期内旧 Key 可用；列表不回哈希 | `auth/apikey.service.ts`、`admin/key.controller.ts` | R1.1、R2.2 |
| R2.2 | AES-256-GCM 加密上游 headers/env：`iv12｜tag16｜ct` base64；主密钥来自 `MGW_SECRET(_FILE)`；解密失败显式抛错 | 加解密还原；DB dump 无明文；换错主密钥报“凭据解密失败” | `auth/crypto.service.ts` | R0.1 |
| R2.3 | RBAC：通配符 → 正则预编译；按 sort 首条命中；无命中默认拒绝；`normalizeSort` 让 deny 组前置 | 单测覆盖首条命中/默认拒绝/deny 优先/通配符；矩阵与 list 同源 | `auth/rbac.service.ts` + `rbac.service.test.ts` | R1.1 |
| R2.4 | ReDoS 防护：pattern ≤200；拒嵌套量词（`(a+)+` 等） | 恶意 pattern 抛错；合法通配符通过 | `auth/rbac.service.ts` | R2.3 |
| R2.5 | allowedSet 双版本缓存：role + registryVersion + rulesVersion + TTL 60s；bump 即整体失效 | 改规则/刷新注册表后缓存失效；TTL 到期重算 | `auth/rbac.service.ts` | R2.3、R3.3 |
| R2.6 | observe 影子模式：越权放行但写 `rbac_would_forbid` 审计；报表统计“若切 enforce 会拦 N 次” | 切 observe 后调用成功且审计出现 would_forbid；切回 enforce 返回 FORBIDDEN | `rbac.service.ts`、`router.service.ts`、`admin/permission.controller.ts`、`admin/stats.controller.ts` | R2.3、R6.4 |
| R2.7 | 两套 Guard 隔离：`ApiKeyGuard`（/mcp）与 `AdminTokenGuard`（/admin/api）；Admin Token `timingSafeEqual`；SSE `?token=` 仅 `/stream` 放行 | 用 API Key 访问 /admin 被拒；Admin Token 不能当 MCP Key；时序安全比较 | `auth/guards/`、`admin/guards/admin-token.guard.ts` | R2.1 |

## M3 · 工具注册表（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R3.1 | `upstream__tool` 命名空间聚合；`fullName → { upstream, originalName, def, enabled, sensitivity }` 映射 | 注册 mock 上游后 `/mcp tools/list` 出现 `mock__echo`；同名工具不冲突 | `gateway/registry.service.ts` | R1.1、R4.1 |
| R3.2 | overrides：描述覆写、单工具下线、工具级 rateQpm；快照与覆写分表 | 下线工具返回 `TOOL_NOT_FOUND`；描述覆写生效；⚠️ 空描述 = 删除 override 回退 raw | `registry.service.ts`、`admin/tool.controller.ts` | R3.1 |
| R3.3 | 快照落库 + `registryVersion` bump；刷新替换该上游旧条目；冷启动 `loadFromSnapshot()` | 刷新后 version 递增；重启后未连上游也能渲染矩阵；快照可查 | `registry.service.ts`、`tool.entity.ts` | R3.1 |
| R3.4 | `listFor(allowedSet)` 供 `tools/list`；与 `tools/call` 共用同一份 allowedSet | list 结果 = 放行集；无权限工具不出现、也调不动 | `registry.service.ts`、`mcp.controller.ts`、`router.service.ts` | R2.3、R3.1 |

## M4 · 上游管理与出站安全（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R4.1 | Client 池：一个上游一个 Client，被所有会话共享；HTTP（Streamable HTTP）与 stdio（SDK StdioClientTransport）两种 transport；SDK 动态 import | HTTP 与 stdio mock 都能探活；工具同步成功 | `gateway/upstream-manager.service.ts` | R1.1、R3.1 |
| R4.2 | 健康检查/重连：30s 周期；指数退避上限 5min；运行态写 `last_status/last_error/last_checked_at`；恢复后自动重连 | 杀掉上游 → down；恢复 → 自动 up；审计/告警 | `upstream-manager.service.ts` | R4.1 |
| R4.3 | stdio crash loop：5min 滑窗 ≥5 次启动失败 → `enabled=0` + `last_error=crash_loop` + 审计 + change_log(auto-disable) + IM | 连续失败后自动下线；变更记录可查；告警一次 | `upstream-manager.service.ts`、`notify/im.service.ts` | R4.2 |
| R4.4 | SSRF：协议限 http/https；blocklist 默认阻断内网/受限段、公网放行；allowlist 只放行配置 CIDR；云元数据永久拒绝；DNS 解析后按实际 IP 判定；禁重定向 | 私网/`169.254.169.254` 被拒；allowlist 空 = 全拒；域名解析到内网被拒 | `gateway/ssrf.ts`、`admin/upstream.controller.ts` | 无 |

## M5 · 传输与会话（5 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R5.1 | `POST /mcp` JSON-RPC 2.0：initialize / ping / tools/list / tools/call / notifications；支持批量；协议 2025-06-18，缺省回落 2025-03-26 | curl initialize 拿到 `Mcp-Session-Id`；批量请求返回数组；未知方法 -32601 | `transport/mcp.controller.ts` | R2.1、R3.4 |
| R5.2 | Bearer 鉴权 + Origin/Host 校验（防 DNS rebinding）；401 带 `WWW-Authenticate`；非法 Origin 403 | 无 Key 401；非法 Origin 403；无 Origin 的非浏览器客户端放行 | `transport/mcp.controller.ts`、`validateOrigin` | R2.1 |
| R5.3 | SessionManager：进程内 Map；TTL 回收（60s 扫描）；maxSessions 上限；caller 随会话固定；删除/排空 | 会话复用；超限返回 -32000；过期被清理；DELETE 后 404 | `transport/session.manager.ts` | R5.1 |
| R5.4 | `GET /mcp` SSE：`text/event-stream`；25s 心跳；`tools/list_changed` 广播给在线会话 | 改工具/规则后收到通知；心跳不断；无 SSE 时广播降级为 no-op | `mcp.controller.ts`、`session.manager.ts`、各 admin controller | R5.3、R3.3 |
| R5.5 | `DELETE /mcp` 终止会话；关闭 SSE 句柄 | 删除后同一 Session 返回 404；连接关闭 | `mcp.controller.ts`、`session.manager.ts` | R5.3 |

## M6 · 治理链（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R6.1 | 令牌桶 key×tool：rate QPM + burst；工具级 rateQpm 覆写；拒绝返回 retryAfterMs；sweep 清 10min 陈旧桶 | 连续 40 次触发 `RATE_LIMITED`；等 retryAfter 恢复；不同 Key/工具互不影响 | `governance/ratelimit.service.ts` | R2.1、R3.2 |
| R6.2 | 三态熔断：closed → 窗口内失败≥5 → open(60s) → half-open(单探针) → 成功回 closed；迁移事件落 `circuit_breaker_events` | 停上游 → open；60s 后 half-open；恢复 → closed；事件可查 | `governance/breaker.service.ts`、`breaker-events.service.ts` | R4.1 |
| R6.3 | 并发信号量：每上游 limit/maxQueue=50；排队记 queueMs；`finally` 无条件 release；stdio effLimit=min(limit,2)；槽泄漏回归 | 单测：有 waiter 时 active 不泄漏、最终归零；队列满返回 `UPSTREAM_BUSY`；未知上游 release 不抛 | `governance/concurrency.service.ts` + test | R4.1 |
| R6.4 | `routeCall()` 固定 6 步：注册表 → RBAC → 限流 → 熔断 → 并发 → 转发；统一错误码；`fail()` 落审计 + metrics；⚠️ `UPSTREAM_BUSY` 补审计 | 单测/e2e：顺序不变量；每个短路错误码正确；审计 requestId 可串联 | `gateway/router.service.ts` | R2.3、R6.1-3、R7.1 |

## M7 · 审计与脱敏（3 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R7.1 | 审计异步攒批：`log()` 只 push 内存；1s/100 条 flush；单事务批量 insert；失败 append `audit-fallback.jsonl`；启动回放；退出强制 flush | 调用后 1–2s 可查；杀进程后 fallback 可回放；退出不丢最后一批 | `governance/audit.service.ts` | R1.1 |
| R7.2 | PII 入库前脱敏：手机/邮箱/身份证/银行卡；递归对象；`args_full` 仅敏感上游、`args_digest` 为 SHA-256 前 16 位；`redacted=1` | 审计中看不到明文；敏感工具全量参数已脱敏；普通工具只存摘要 | `governance/redact.service.ts`、`audit.service.ts` | R7.1 |
| R7.3 | 审计字段完整：requestId/keyId/user/team/role/session/tool/upstream/args/resultOk/errorCode/errorMsg/durationMs/queueMs/sensitive/redacted/callerIp/clientInfo；CSV 导出 | `/admin/api/audit` 多维筛选；详情字段齐全；CSV 上限 10 万行；`error_msg` 只在内网详情可见 | `admin/audit.controller.ts`、`audit.entity.ts` | R7.1、R7.2 |

## M8 · 可观测与告警（6 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R8.1 | prom-client 独立 Registry；`mgw_` 前缀；6 个业务 gauge + tool_call 计数/延时 histogram；`/metrics.prom` | `/metrics.prom` 含 6 个 gauge + `mgw_tool_calls_total` + `_duration_ms_bucket`；`/metrics` JSON 兼容 | `governance/metrics.service.ts`、`admin/system.controller.ts` | R6.4 |
| R8.2 | HTTP 入口埋点：`mgw_http_requests_total{method,route,status}` + duration histogram；route 模板归一化；排除 `/metrics*` `/healthz`；SSE 不计 histogram | 标签无裸 id/hash；`__unmatched__` 归一；监控端点不自反馈 | `governance/metrics.middleware.ts` | R8.1 |
| R8.3 | 熔断事件 SSE：Subject；`@Sse('events/stream')`；25s 心跳；`?token=` 仅 `/stream` | 无 token 401；带 token 200；前端收到 `breaker` 事件；断线自动重连 | `admin/breaker.controller.ts`、`governance/breaker-events.service.ts` | R6.2、R2.7 |
| R8.4 | 备份：cron 默认每日 03:00 Asia/Shanghai + 手动；滚动保留 7 份；下载字节一致；失败行永不删；备份失败 IM 告警 | `/backups/summary` 8 字段；run → list → download 字节一致；change_log 留痕 | `governance/backup.service.ts`、`admin/backup.controller.ts` | R1.4、R8.6 |
| R8.5 | Grafana：11 panel Dashboard JSON + prometheus.yml + 观测 compose 参考；覆盖 QPS/延时/错误率/熔断/运行态 | 导入后能看到全套指标；PromQL 引用 `mgw_*` | `docs/grafana/*` | R8.1、R8.2 |
| R8.6 | IM 告警 9 个方法：circuitOpened/Closed、upstreamRecovered、sessionLimitReached、auditFallbackGrowing、eventLoopSlow、stdioCrashLoop、backupFailed、backupPruneFailed；同 trigger 5min 抑制；webhook fetch | 单测：同 trigger 5min 只发一次；不同 trigger 不受影响；无 webhook 只记日志 | `notify/im.service.ts` | R0.4、R4.3、R8.4 |

## M9 · 管理面（5 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R9.1 | 上游/工具 CRUD：上游增删改查、探活、刷新、凭据加密；工具列表/详情/描述/上下线/限流；⚠️ 上游支持重新启用 | 创建先试连失败不落库；下线可恢复；工具下线后 `TOOL_NOT_FOUND` | `admin/upstream.controller.ts`、`tool.controller.ts`、`gateway/*` | R3.2、R4.1 |
| R9.2 | Key 管理：签发/列表/吊销/轮换；明文只回一次；按 user/role/revoked 筛选；吊销原因 | 签发后可用于 `/mcp`；吊销立即 401；轮换宽限期 | `admin/key.controller.ts`、`auth/apikey.service.ts` | R2.1 |
| R9.3 | 权限治理：角色/规则 CRUD；`PUT rules?dryRun=true`；`POST /permissions/preview`；影响面（受影响 Key、近 7d 调用、lost/gained）；矩阵；一键回滚；observe 开关；⚠️ memo 映射修正 | 预览 = 实际；回滚后规则一致；矩阵与 list 同源；memo 不串行 | `admin/permission.controller.ts`、`auth/rbac.service.ts` | R2.3-6、R9.5 |
| R9.4 | 审计/报表/设置：审计多维筛选、详情、CSV；stats overview/timeseries/p95；settings 白名单 + 即时生效 | 审计/统计有真实数据；p95 不是 AVG；settings 改名后即时生效；⚠️ 导出筛选与查询一致 | `admin/audit.controller.ts`、`stats.controller.ts`、`system.controller.ts` | R7.3、R8.1 |
| R9.5 | 变更留痕：所有治理面写操作记录 actor/actor_ip/target/action/before/after/diff；角色规则可回滚 | 每次写操作有 change_log；回滚来源可查；回滚本身也留痕 | `admin/change-log.service.ts` + 各 controller | R1.1、R9.3 |

## M10 · 前端管理台（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R10.1 | TanStack Router 文件式路由 + 登录守卫 + 懒加载；10 个管理页 + 登录；未登录跳 `/login?redirect=` | 未登录访问任意页跳登录；登录后回原页；刷新不丢登录 | `apps/web/src/routes/*`、`__root.tsx` | R9.2 |
| R10.2 | API 层/query hooks：全仓唯一 fetch；注入 Admin Token + `x-admin-user`；401 登出；CSV/文件下载；资源文件与缓存键 | 页面不拼 URL；401 清理并跳登录；下载带鉴权 | `apps/web/src/api/client.ts` + `api/*.ts` | R10.1 |
| R10.3 | 10 页 + 登录：Dashboard/Upstreams/Tools/Permissions/Keys/Audit/Changes/Reports/Breaker/Backups；加载/空/错误三态；SSE + 60s 兜底；图表 | 每页渲染真实数据；空库有空态；权限预览/回滚/吊销/备份闭环 | `apps/web/src/pages/<page>/index.tsx`、`components/business/*` | R9.*、R10.2 |
| R10.4 | 设计系统：`DESIGN.md` token + Tailwind；Basics/Composites/Business 三层；Storybook play + a11y；响应式；黑白毛玻璃或当前设计语言二选一（开放问题） | `pnpm tokens:check`；组件 story 绿；关键页面 1440/390 宽可用 | `DESIGN.md`、`apps/web/src/components/*`、`.storybook/*` | R10.3 |

## M11 · 验证与交付（4 卡）

| ID | 需求 | 验收 | NestJS / React 落点 | 依赖 / 偏差 |
| --- | --- | --- | --- | --- |
| R11.1 | 五层测试：纯函数（Jest）、Storybook play、服务层（Nest Testing）、路由/契约（Supertest + OpenAPI）、e2e（Playwright）；根 `test:all` | `pnpm test:all` 绿；每层有明确命令；服务层测试无 HTTP 类型 | `apps/api/test/*`、`apps/web/**/*.stories.tsx`、`tests/e2e/*` | 所有 |
| R11.2 | seed/mock：HTTP mock MCP Server（stdio 可选）；seed-dashboard 20 步走真实注册/同步/规则/Key/调用/断言；非直插 DB | Dashboard 6 卡 + 趋势 + Top10 + 高失败率有数据；连续跑幂等 | `scripts/mock-mcp-server.*`、`scripts/seed-dashboard.*` | R4.1、R6.4、R9.* |
| R11.3 | 部署/CI：Docker Compose（api + nginx）；SQLite/backup 卷；Nginx SSE `proxy_buffering off` + 长超时；CI 跑 test:all + 构建 + 一次 smoke | `docker compose up` 可复现；healthcheck 通过；CI 绿 | `deploy/*`、`docker-compose.yml`、`.github/workflows/*` | R11.1 |
| R11.4 | README：定位、架构、取舍、边界、命令、已知缺口；不夸大、不写成生产系统 | README 与实现一致；边界段保留；命令可复制执行 | `README.md`、`CONTEXT.md` | 所有 |

---

## 总计

**12 模块 / 56 卡**：

- M0 6 · M1 4 · M2 7 · M3 4 · M4 4 · M5 5 · M6 4 · M7 3 · M8 6 · M9 5 · M10 4 · M11 4 = 56
- 薄切片建议：`R0.* + R1.1/R1.3 + R2.1/R2.2/R2.3/R2.6/R2.7 + R3.* + R5.* + R6.* + R7.* + R10.1/R10.2 + Dashboard`。
- 全量完成前，不要把 M8 的可观测和 M10 的 10 页当成“最后一次性补齐”；每完成一个后端领域，就顺手接一个页面/一个指标，避免最后堆 10 页。
