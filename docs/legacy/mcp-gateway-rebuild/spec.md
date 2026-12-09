# MCP 工具治理网关 · 重写 spec（NestJS + React）

- 状态：Draft，待 owner review
- 日期：2026-11-30
- 决策：[ADR 0003 · 后端运行时](../../adr/0003-backend-runtime.md)
- 需求卡：[56 卡需求表](./requirements-56.md)
- 课程：[课程大纲](../../course/README.md)
- 参照物：`/Users/zerfei/Documents/project/knowledge/mcp-gateway`（只读）

## 0. 一句话

把原项目「对上唯一 MCP Server、对下聚合 N 个上游、中间一条固定顺序治理链」的能力，用 **NestJS 后端 + React 管理台 + SQLite(WAL)** 重写一遍；全量 56 卡，先薄切片跑通，再横向铺满，并把它做成一套可讲、可验收的课程。

## 1. 背景与问题

Agent / LLM 直接对接企业内部工具时，常见五类问题：

1. **工具散落**：每个 Agent 要接 N 个 MCP Server，各自维护地址、凭据、超时。
2. **权限粗放**：拿到 Server 的模型能调全部工具，没有角色/工具级收敛。
3. **调用不可追溯**：谁、何时、用哪个 Key、调了什么、参数是否含 PII、成功失败、耗时多少，没有统一台账。
4. **凭据与数据外泄**：上游 header/env 明文散落；错误信息把内网 IP、SQL、路径、Bearer 直接回给模型。
5. **上游抖动拖垮全局**：一个上游挂了，所有请求白等超时；疯狂重试把上游打死；慢上游吃光并发。

原项目把这些横切治理下沉到一个中间层，并用一条**显式编排的治理链**把它们串起来。本次重写保留这条链的语义，但把实现落在当前仓库的 NestJS + React 架构上。

## 2. 目标与非目标

### 2.1 目标

1. **功能全量**：完成 56 卡；最终覆盖 MCP 数据面、Admin 控制面、治理链、审计、可观测、备份、React 管理台、测试与部署。
2. **语义还原**：治理链顺序、RBAC 语义、错误码、审计字段、API 路径、页面流程与原项目一致；允许在明确记录的偏差内修正已知缺陷。
3. **可验收**：每张卡有可执行的验收（Jest/Supertest/curl/Playwright/Storybook），根 `test:all` 可重复跑。
4. **可讲**：每站都能回答「是什么 / 为什么 / 怎么做 / 怎么验收 / 面试怎么讲」。
5. **可演示**：本地一条命令起 NestJS + React + SQLite；seed 后 Dashboard 有真实数据；Docker Compose 可复现。

### 2.2 非目标

1. 不追求生产级高可用：单进程、单 SQLite 文件、单管理员令牌；多实例/租户/SSO 是明确缺口。
2. 不引入 Redis / MQ / PostgreSQL；状态外置只作为面试讨论，不作为本期实现。
3. 不做多租户、计费、复杂账号体系。
4. 不重写原项目的 Vue3 前端；主实现是 React，Vue 仅作为功能参照。
5. 不保留 Cloudflare Workers 部署；Workers/D1 配置归档到 `docs/legacy/workers/`。
6. 不做真正的生产流量验证；数据由 mock/seed 生成。

## 3. 角色与场景

| 角色 | 场景 | 关注点 |
| --- | --- | --- |
| Agent / LLM 客户端 | 通过 `POST /mcp` 握手、列工具、调工具 | 只看到一个入口；工具名稳定；失败可重试 |
| 管理员 | 管理上游、工具、角色、Key、设置、备份 | 改规则前能预览影响；误操作可回滚；凭据不回显 |
| 审计 / 安全 | 查调用台账、导出 CSV、看变更记录 | 谁在何时调了什么；PII 是否脱敏；错误原文只在内网可见 |
| 运维 | 看健康、指标、熔断、备份、告警 | 上游是否连通；限流/熔断是否生效；备份是否成功 |
| 上游 MCP Server | 被网关连接、探活、调工具 | HTTP / stdio；凭据隔离；超时与重连 |

## 4. 领域模型与数据

11 张表，按 7 个实体文件组织（与原项目一致）：

| 实体文件 | 表 | 关键字段 | 说明 |
| --- | --- | --- | --- |
| `identity.entity.ts` | `roles` | name, description, is_builtin, created_at | 内置 intern/support/admin |
| | `role_rules` | role, effect, pattern, sort, memo | 首条命中；deny 组前置 |
| | `api_keys` | key_hash, key_prefix, name, user_name, team, role, expires_at, revoked..., last_used_at | 只存 SHA-256；明文只出现一次 |
| `upstream.entity.ts` | `upstreams` | name, transport, url/headers_enc, command/args_json/env_enc, sensitivity, timeout_ms, concurrency, last_status... | HTTP / stdio；凭据 AES-GCM |
| `tool.entity.ts` | `tools_snapshot` | full_name, upstream, original_name, title, description, input_schema, first/last_seen_at | 注册表快照 |
| | `tool_overrides` | full_name, description, enabled, rate_qpm, cache_ttl_s, note | 管理员覆写，与快照分离 |
| `audit.entity.ts` | `audit_logs` | ts, request_id, event, channel, key_id, user_name, role, tool, upstream, args_digest, args_full, result_ok, error_code/msg, duration_ms, queue_ms, sensitive, redacted, caller_ip, client_info | 只增不改；7 组索引 |
| | `change_logs` | ts, actor, actor_ip, target_type, target_id, action, before_json, after_json, diff_summary | 变更留痕 + 回滚数据源 |
| `setting.entity.ts` | `settings` | key, value, updated_by, updated_at | 13 个内置 key；白名单写入 |
| `breaker-event.entity.ts` | `circuit_breaker_events` | ts, upstream, kind, from_state, to_state, fails, reason | 熔断迁移事件 |
| `backup.entity.ts` | `backups` | ts, filename, abs_path, bytes, duration_ms, trigger, status, error_msg, actor | 备份记录；失败行永不自动删 |

建模纪律：

- 所有时间戳用 **INTEGER epoch ms**；前端统一 `number`，不让时区在链路中漂移。
- 布尔在实体层用 `0/1`，在 API/前端用 `boolean` 或在契约里明确；不混用。
- `audit_logs` 只增不改；`change_logs` 的 `before_json` 是一键回滚的唯一数据源。
- 快照（`tools_snapshot`）与覆写（`tool_overrides`）分表：快照每次刷新被上游覆盖，覆写必须独立存储。

## 5. 核心不变量

1. **对上唯一入口**：所有工具以 `upstream__tool` 暴露；客户端只连 `/mcp`。
2. **治理链固定顺序**：注册表 → RBAC → 限流 → 熔断 → 并发 → 转发；顺序不可调换。
3. **可见即可调**：`tools/list` 与 `tools/call` 共用同一份 `buildAllowedSet()` 结果。
4. **默认拒绝**：RBAC 无规则命中即拒绝；规则未预热时也按拒绝处理（fail-closed）。
5. **两条通道隔离**：`/mcp` 用 API Key；`/admin/api/*` 用 Admin Token；代码路径不共享。
6. **版本化缓存**：`allowedSet` 缓存同时含 `registryVersion` + `rulesVersion` + TTL；任一版本变化即整体失效。
7. **审计先入队、后落库**：主链只 push 内存队列；flush 失败写 fallback 并可回放。
8. **原文只进审计**：给模型的错误必须经过 `safeMessage`；原始错误（含堆栈）只进 `audit_logs.error_msg`。
9. **变更可回滚**：所有治理面写操作进 `change_logs`，带 before/after；角色规则支持一键回滚。

## 6. 主链路

### 6.1 一次 `tools/call`

```
POST /mcp
  → validateOrigin()
  → ApiKeyService.verify(Bearer)
  → SessionManager.get/create（caller 随会话固定）
  → dispatch('tools/call')
  → GatewayRouter.routeCall(name, args, caller, ctx)
      1. registry.get(fullName)                  → TOOL_NOT_FOUND
      2. rbac.buildAllowedSet(role, all, ver)     → FORBIDDEN / observe 放行
      3. rateLimit.take(keyId, tool)              → RATE_LIMITED
      4. breaker.isOpen(upstream)                 → UPSTREAM_DOWN
      5. concurrency.acquire(upstream, limit, 50) → UPSTREAM_BUSY
      6. upstream.callTool(originalName, args, timeout)
         → breaker.onSuccess / onFailure
         → metrics.recordToolCall
         → audit.log(tool_call)
      finally concurrency.release(upstream)
  → 响应 { jsonrpc, id, result: { content, isError } }
  → 审计攒批 flush → SQLite(WAL)
```

关键语义：

- 工具业务失败用 `result.isError: true`，不是 JSON-RPC `error`；让模型能改参数重试。
- 协议级错误用 JSON-RPC `error`：`-32001` 未授权、`-32002` 需要会话、`-32601` 方法不存在。
- 错误码固定：`TOOL_NOT_FOUND`、`FORBIDDEN`、`RATE_LIMITED`、`UPSTREAM_DOWN`、`UPSTREAM_BUSY`、`UPSTREAM_TIMEOUT`、`UPSTREAM_ERROR`。
- **偏差**：原项目 `UPSTREAM_BUSY` 不落审计；重写将补一条 `event=tool_call, errorCode=UPSTREAM_BUSY` 审计，作为已知缺陷修正。课程里保留“原实现为什么看不见”的复盘。

### 6.2 一次 Admin 写操作

```
PUT /admin/api/roles/:name/rules
  → AdminTokenGuard（timingSafeEqual；SSE 的 ?token= 仅对 /stream 开放）
  → Zod DTO 校验
  → PermissionController.saveRules(dryRun?)
      → RbacService.normalizeSort（deny 组前置）
      → buildPreview（gained/lost/affectedKeys/近 7d 命中）
      → dryRun：只返回 preview
      → 落库：事务整体替换
      → bumpRulesVersion() → loadRules()
      → ChangeLogService.record(before/after)
      → SessionManager.broadcastListChanged()
  → { ok, preview }
```

### 6.3 启动与退出

```
main.ts
  → NestFactory.create(AppModule, { rawBody? })
  → enableShutdownHooks()
  → BootstrapService:
      1) 加载 settings（DEFAULT_SETTINGS 打底）
      2) 灌限流默认值 / 审计开关 / rbac.mode
      3) registry.loadFromSnapshot()
      4) rbac.loadAllRules()
      5) connectAll()（失败不阻断启动；健康检查重连）
  → listen(MGW_HOST:MGW_PORT)

SIGTERM/SIGINT:
  → 停止 cron / 健康检查
  → audit.flush()
  → upstream.disconnectAll()
  → dataSource.destroy()
```

## 7. 功能需求

按 12 个模块 / 56 卡组织；逐卡验收见 [requirements-56.md](./requirements-56.md)。

| 模块 | 卡数 | 核心产出 |
| --- | --- | --- |
| M0 骨架与启动 | 6 | NestJS 装配、三级配置、health、错误体、日志、safeMessage、优雅退出 |
| M1 数据底座 | 4 | 11 表 / 7 实体文件、审计索引、seed、WAL + `db.backup()` |
| M2 鉴权与权限 | 7 | API Key、AES-GCM、RBAC、ReDoS、双版本缓存、observe、两套 Guard |
| M3 工具注册表 | 4 | 命名空间、覆写、快照/版本、listFor |
| M4 上游与 SSRF | 4 | HTTP/stdio Client 池、健康检查/重连、crash loop、SSRF |
| M5 传输与会话 | 5 | JSON-RPC、Bearer/Origin、Session、SSE、DELETE |
| M6 治理链 | 4 | 令牌桶、三态熔断、并发信号量、routeCall |
| M7 审计与脱敏 | 3 | 异步攒批/fallback、PII、审计字段 |
| M8 可观测与告警 | 6 | Prometheus、HTTP 埋点、熔断 SSE、备份、Grafana、IM |
| M9 管理面 | 5 | 上游/工具/权限/Key/审计/报表/设置/熔断/备份 REST、变更留痕 |
| M10 前端管理台 | 4 | 路由/守卫、API 层/query hooks、10 页 + 登录、设计系统 |
| M11 验证与交付 | 4 | 五层测试、seed/mock、Docker/Nginx/CI、README |

## 8. 非功能需求

| 维度 | 要求 | 验收 |
| --- | --- | --- |
| 安全 | Key 只存 SHA-256；上游凭据 AES-256-GCM；Admin Token timingSafeEqual；RBAC 默认拒绝 + ReDoS 防护；SSRF 阻断内网/云元数据；stdio env 白名单；PII 入库前脱敏；错误净化 | 安全单测 + curl + DB dump 不含明文 |
| 可靠 | 审计异步攒批 + fallback 回放；熔断 + 并发 + 超时；备份 + 恢复；优雅退出 flush | 故障注入测试 + 备份恢复演练 |
| 可观测 | 审计逐条可查；`/healthz`、`/metrics`、`/metrics.prom`；熔断事件 SSE；变更留痕 | 指标断言 + 页面验证 |
| 可维护 | NestJS 模块边界；service 不碰 HTTP；repository 只碰 DB；React 组件三层；全仓唯一 fetch；单文件 ≤500 行 | lint/typecheck/架构测试 |
| 性能 | allowedSet 缓存；审计攒批；令牌桶 sweep；审计索引；分页 | 单测 + 压测脚本 |
| 可部署 | Docker Compose：NestJS + Nginx；SQLite 卷；SSE 关闭 buffering；健康检查 | 一键起栈 + smoke |

## 9. 验收标准与测试接缝

### 9.1 五层测试映射

| 层 | 后端（NestJS） | 前端（React） | 命令（目标） |
| --- | --- | --- | --- |
| ① 纯函数 | RBAC 正则/首条命中、令牌桶、熔断状态机、并发信号量、safeMessage、redact | 格式化、纯展示工具 | `pnpm test:unit` |
| ② 组件/页面 | — | Storybook `play()` + a11y | `pnpm test:stories` |
| ③ 服务层 | RBAC、ApiKey、Router、Audit、Stats、Permission（无 HTTP 类型） | — | `pnpm test:service` |
| ④ 路由/契约 | Jest + Supertest + OpenAPI 断言；MCP JSON-RPC | — | `pnpm test:api` |
| ⑤ e2e | 真实 NestJS + SQLite + React；Playwright | 登录→各页→操作→断言 | `pnpm e2e:regression` |

### 9.2 新增「顺序不变量」测试（原项目 smoke 没覆盖）

1. RBAC 拒绝不得消耗限流令牌：先发无权限请求，再发合法请求，令牌桶不应减少。
2. 被限流不得增加熔断失败计数：连续触发 `RATE_LIMITED` 后，熔断仍为 closed。
3. 熔断 open 不得进入并发队列：熔断态请求直接返回 `UPSTREAM_DOWN`，`active` 不增加。
4. 并发槽守恒：任意成功/超时/异常路径后 `active` 归零；有 waiter 时释放不泄漏。
5. `UPSTREAM_BUSY` 必须落审计（本重写的偏差修正）。
6. 审计 `requestId` 能串联 `rbac_would_forbid` 与 `tool_call`。

### 9.3 已知缺陷修正（与原项目的明确偏差）

| # | 原问题 | 重写处理 | 验收 |
| --- | --- | --- | --- |
| 1 | `UPSTREAM_BUSY` 不落审计 | 补 `event=tool_call` 审计 + 指标 | 并发满时审计可查 |
| 2 | 工具描述“留空恢复原始描述”不成立 | 空字符串 = 删除 override、回退 raw | 保存空描述后列表显示 raw |
| 3 | 上游软下线后无法从 UI 恢复 | 增加“重新启用”或改硬删除 | 下线上游可恢复 |
| 4 | 规则 memo 可能错位 | 前端发规范顺序，或后端按对象映射 | 保存后 memo 不串行 |
| 5 | 审计导出筛选与查询不一致 | 导出支持同一组筛选，或 UI 明确提示 | 导出结果 = 当前筛选 |
| 6 | `MGW_ALLOWED_ORIGINS` 为空时反射任意 Origin | 空 = 只允许同源，或显式配置才放行 | 非法 Origin 403 |

### 9.4 UI/UX 还原度验收（AC-UI）

> 功能断言全绿证明不了「长得对」。本组验收以线框全景图（画布 S1–S7）与 **A · Obsidian Glass** 高保真图为唯一视觉真源；手段固定为 `chrome-devtools` + storybook mcp，结果写进开发完成报告。任一条不通过，功能测试全绿也不能合 develop。

| 编号 | 验什么 | 怎么验 |
| --- | --- | --- |
| AC-UI-1 | 应用外壳：左侧栏 248/76 + 10 个中文导航；顶栏页面标题 + 健康 chip + 刷新 + admin/退出 | Storybook `PageShell` 亮/暗两套 story + chrome-devtools 1440×900 实拍 |
| AC-UI-2 | 权限矩阵：角色列表、规则行（deny/allow、pattern、memo、未保存态）、强制/影子与规则/矩阵切换 | Storybook `PermissionsPage` 的 default / dirty / empty 三个 story + chrome-devtools 对照线框 S3① |
| AC-UI-3 | 影响面预演抽屉：412/430/7、7d 影响带、gained/lost chips、受影响 Key、应用/回滚；抽屉盖在当前页上，不是新路由 | Storybook `ImpactPreviewDrawer` 的 play() 断言「抽屉在原页之上、关闭后未保存规则仍在」+ chrome-devtools 对照高保真图 |
| AC-UI-4 | 工具目录影响徽章 + hover 浮层：每行徽章、命中链、近 1h 拦截、跳权限页；浮层只读 | Storybook `ToolTable` / `ImpactPopover` 的 play() + chrome-devtools 对照线框 S2④ / S3④ |
| AC-UI-5 | 其余页面至少一屏还原：审计、变更、报表、熔断、备份、上游、Key、登录 | 每页一个 story + chrome-devtools 截图；对照线框对应场景 |
| AC-UI-6 | 亮/暗两套 token：颜色只走 token、无硬编码 hex；正文对比度 ≥4.5:1；`pnpm tokens:check` 通过 | `pnpm tokens:check` + Storybook 主题切换 story + 两套 chrome-devtools 截图逐项核对 |
| AC-UI-7 | 响应式：1440 与 390/320 宽；无横向滚动；移动端 4 tab + 更多；表格转卡片；抽屉全屏化 | chrome-devtools 两档宽度实测，记录 `scrollWidth === viewport width`；对照线框 S6 / S7④ |
| AC-UI-8 | 可访问性与状态：键盘可达、aria-label、焦点陷阱、状态不只靠颜色、`prefers-reduced-motion` | Storybook addon-a11y + 键盘走查清单（Tab / Esc / 焦点归还）+ 对比度抽查 |

**验收产物**：开发完成报告必须附 `AC-UI-1..8` 的逐条结论（通过 / 不通过 + 证据 story 名或截图）；还原度走查发现的每一处不符，都要写「改了什么」或「为什么判定设计有问题、停下来报告」。

## 10. 里程碑

| 里程碑 | 范围 | 产出 | 预计 |
| --- | --- | --- | --- |
| **S0 规格** | 本文档 + 56 卡 + 课程大纲 + ADR | 可 review 的文档与画布 | 本轮 |
| **S1 薄切片** | M0 + M1 + M2 核心 + M3 + M5 + M6 + M7 + Dashboard | 一条真实端到端：mock 上游 → tools/list → tools/call → 治理链 → 审计 → Dashboard | 12–16h |
| **S2 核心管理面** | M4 + M9 + Keys/Tools/Permissions/Audit 页面 | 可演示的管理闭环 | 12–16h |
| **S3 全量** | M8 + M10 其余页面 + M11 | 56 卡全量、Docker/CI、Grafana | 20–30h |

合计约 50–70h，按每次 2–3h 拆分。

## 11. 风险与开放问题

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 前端 10 页重写量大 | 进度 | 先做 Dashboard + Upstreams + Permissions 三页；其余按模块补 |
| `better-sqlite3` 原生编译 | 环境 | 文档写明 Xcode CLT / build-essential；CI 用 Node 22 |
| 后端规范仍是 Workers 版 | 后续 agent 写错 | 本 spec review 后立即改 `project-guide` 与 `backend-slice` |
| 全量 56 卡范围大 | 半途而废 | 薄切片优先；每站可独立演示 |
| SSE 在 Nginx 下被缓冲/截断 | 前端实时失败 | `proxy_buffering off` + 长超时 + 心跳 |
| 安全修正引入行为变化 | 与原项目不一致 | 在偏差表记录；课程保留“原实现 vs 修正”对照 |
| 共享包被塞运行时依赖 | 前端/后端耦合 | `packages/shared` 只放类型；Zod 留后端 |

开放问题（需要在对应站开始前定）：

1. **已定（2026-12-05）设计系统：A · Obsidian Glass** —— 暗色玻璃 + 白色行动（亮色主题为墨色主操作），写入根 `DESIGN.md`，`pnpm tokens` 已同步；组件行为原语用 Radix UI，不引入 Ant Design / MUI。
2. 图表：手写 SVG（原项目做法）还是引入轻量图表库？建议先手写，保持零依赖；复杂报表再评估。
3. Mock 上游：只做 HTTP mock，还是同时保留 stdio mock？建议 HTTP 为主，stdio 作为 Station 3 的加分项。
4. CI：GitHub Actions 还是本地脚本？建议 GitHub Actions：`pnpm test:all` + Docker 构建 + 一次 smoke。
5. 部署目标：本地 Docker Compose / 单台 VPS systemd；先 Docker，systemd 作为运维章节。
6. 是否恢复工作区被删的 `docs/重写需求卡.md` 与两个 ADR？本 spec 已替代 56 卡；旧 ADR 可按需恢复。

## 12. 项目规范更新计划（待 owner 确认后执行）

你已同意「project-guide 改成 NestJS 版」。具体改动如下，**先列出，不在本轮直接改**：

| 文件 | 改什么 | 为什么 |
| --- | --- | --- |
| `.agents/skills/project-guide/architecture.md` | 技术栈、目录、运行命令从 Workers/Hono/D1 改为 NestJS/React/SQLite | 总览必须与代码一致 |
| `backend-architecture.md` | 四层 `routes/services/repositories/schemas` 改为 NestJS `controller/service/repository/entity/schema`；加模块边界、TypeORM、SQLite、Jest | 后端规范是“文档即契约”的核心 |
| `testing.md` | Workers pool/D1 测试改为 Jest/Supertest + React Vitest/Storybook/Playwright；保留五层思想 | 测试命令与分层要对齐 |
| `deployment.md` | Wrangler/D1 改为 Docker Compose + Nginx + SQLite 卷 + systemd；保留 staging/production 流程 | 部署必须可执行 |
| `operations.md` | 发布后观察、日志、回滚、SQLite 备份恢复 | 原文档偏 Cloudflare |
| `gotchas.md` | 增加 better-sqlite3 原生编译、Nest raw req/res、SSE buffering、TypeORM synchronize、pnpm workspace | 新栈的坑 |
| `ai-native-workflow.md` | 阶段 4 的 backend-slice 路径、命令、部署核实改为 NestJS/React | 流程要能跑 |
| `.agents/skills/backend-slice/SKILL.md` | 改写为 NestJS 垂直切片：entity → migration → Zod DTO → repository → service → controller → tests | 否则 agent 会按 Hono 写 |
| `CONTEXT.md` / `README.md` | 技术栈、命令、目录、边界 | 入口文档 |
| `DESIGN.md` | 从 Todo 示例改为网关管理台设计系统（Station 9 前完成） | 前端 token 真源 |
| `docs/legacy/workers/` | 归档 `wrangler*.jsonc`、D1 migration、Workers 测试脚本 | 保留证据，不碍主路径 |

## 13. 附录：原项目证据坐标

- 主链：[router.service.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/gateway/router.service.ts:26-L210)
- MCP 入口：[mcp.controller.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/transport/mcp.controller.ts:66-L229)
- RBAC：[rbac.service.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/auth/rbac.service.ts:55-L179)
- 审计：[audit.service.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/governance/audit.service.ts:35-L174)
- 上游/SSRF：[upstream-manager.service.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/gateway/upstream-manager.service.ts:30-L438) · [ssrf.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/backend/src/gateway/ssrf.ts:38-L212)
- 前端：[router/index.ts](/Users/zerfei/Documents/project/knowledge/mcp-gateway/frontend/src/router/index.ts:8-L54)
- 课程素材：[项目学习讲义.md](/Users/zerfei/Documents/project/knowledge/mcp-gateway/docs/项目学习讲义.md) · [A–K 学习资料](/Users/zerfei/Documents/project/knowledge/mcp-gateway/docs/learning/)
