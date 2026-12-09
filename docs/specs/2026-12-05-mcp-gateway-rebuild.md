# MCP 工具治理网关 · 重写 spec（源码重推版）

- 状态：Draft，待 owner review
- 日期：2026-12-05
- 参照物：`/Users/zerfei/Documents/project/knowledge/mcp-gateway`（只读）
- 在线文档：https://aibook.mvtable.com/mcp-docs/
- 需求来源：**从参照物源码行为重新推导**，不沿用 `requirements-56.md` 或源项目 `K-重写需求卡.md`

## 问题陈述

Agent / LLM 直接对接企业内部工具时，有五个绕不开的问题：工具散落（每个 Agent 各接 N 个 Server）、权限粗放（拿到 Server 就能调全部工具）、调用不可追溯（谁在何时调了什么没有台账）、凭据与数据外泄（上游 header 明文、错误信息回传内网 IP 和 SQL）、上游抖动拖垮全局（一个上游挂了所有请求白等）。

参照物项目把这些横切治理下沉到一个中间层，对上装成唯一 MCP Server，对下聚合 N 个上游，中间一条固定顺序的治理链。但它有明确缺口：会话/限流/熔断状态全在进程内 Map（多实例即失效）、单管理员令牌、单文件 SQLite、无多租户账号。当前仓库是另一个模板的实例（Workers + Hono + D1），没有治理能力，也没有用户登录。

我要把这个能力**重新实现成自己的项目**：能跑、能讲清「是什么 / 为什么 / 怎么做」、能写进简历、能在面试里被深挖。部署在自己的服务器上，不依赖任何需要绑卡的服务。

## 解决方案

对上唯一 MCP Server（`POST/GET/DELETE /mcp`），对下聚合 N 个上游 MCP Server，中间插一条固定顺序的治理链：**注册表 → RBAC → 限流 → 熔断 → 并发 → 超时转发 → 脱敏/审计**。

后端用 **NestJS + Drizzle + Postgres**，前端用 **Vite + React SPA**，四条通道边界要守住：
- 数据面 `/mcp` 用 **每用户签发的 `mgw_live_` API Key**，
- 控制面 `/api/*` 用 **邮箱验证码/密码登录签发的 JWT**，
- 两条通道代码路径隔离，API Key 进不了管理端，JWT 进不了数据面。
- 管理端的「工具权限角色」与数据面的「RBAC 角色」是两个字段，避免管理员天然拥有全部工具权限。

部署：自有服务器 + Docker Compose（api + postgres + nginx），免费 Let's Encrypt 证书，邮件用 QQ/163 SMTP 授权码。一期状态用进程内 Map（等价参照物），但状态访问收进一个接口，预留 Redis 切换点。

## 用户故事

### 接入与会话

- **US-1** 作为 Agent 客户端，我用一个 Bearer API Key 连接网关，就能访问被授权的全部上游工具，不必知道上游地址。
- **US-2** 作为 Agent 客户端，我 `initialize` 后拿到 `Mcp-Session-Id`，后续请求带上它复用会话；会话建立时绑定 caller，中途不能换 Key 提权。
- **US-3** 作为 Agent 客户端，我 `tools/list` 只看到 RBAC 放行的工具——列得出的就一定调得动。
- **US-4** 作为 Agent 客户端，我 `tools/call` 一次调用会依次经过六道治理闸，任一闸拒绝都返回稳定错误码。
- **US-5** 作为 Agent 客户端，我 `GET /mcp` 收到 SSE 流，每 25s 一条心跳；工具集变化后收到 `notifications/tools/list_changed`。
- **US-6** 作为 Agent 客户端，我 `DELETE /mcp` 终止会话，之后再用该会话 ID 返回 404。
- **US-7** 作为网关运维，我校验 `Origin` 与 `Host`，挡住 DNS rebinding；浏览器客户端只接受白名单来源。

### 治理链（系统的十字路口）

- **US-8** 作为系统，治理链按固定顺序执行：注册表 → RBAC → 令牌桶 → 三态熔断 → 并发信号量 → 超时转发。
- **US-9** 作为系统，每道闸失败都短路并返回各自错误码：无权限不该消耗令牌、被限流不该污染熔断统计、熔断态不该排队等并发槽。
- **US-10** 作为系统，成功、失败、快速失败三条路径都落审计和指标，并发槽在 `finally` 里无条件释放。

### RBAC

- **US-11** 作为管理员，我用通配符规则（如 `crm__customer.*`）配权限，规则按 sort 升序**首条命中即决定**，无命中默认拒绝。
- **US-12** 作为管理员，我在保存规则前看到影响面预览——用待保存的规则直接算出可见工具集，预览即所得且不污染线上状态。
- **US-13** 作为管理员，我把 RBAC 切到 `observe` 影子模式：越权调用照常放行，但记一条 `rbac_would_forbid` 审计，用来量化「切 enforce 会拦下多少」。
- **US-14** 作为系统，`allowedSet` 按注册表版本 + 规则版本 + TTL 缓存，任一版本变化立即整体失效，不必等 TTL。
- **US-15** 作为系统，过长的或疑似 ReDoS 的规则（如 `(a+)+`）在编译前被拒绝。

### API Key 与多用户

- **US-16** 作为用户，我用邮箱验证码登录管理台（也支持密码登录），拿到短时效 JWT 与刷新令牌。
- **US-17** 作为用户，我在管理台签发自己的 `mgw_live_` API Key 用于 MCP 调用；审计里的 user 来自登录态，而不是手填的字符串。
- **US-18** 作为用户，我吊销一个 Key 后立即全链路失效（同实例即时，多实例 ≤2s）。
- **US-19** 作为用户，我轮换 Key 时可以设宽限期，旧 Key 到期前仍可用。
- **US-20** 作为系统，Key 只存 SHA-256，明文只在签发响应出现一次；管理端永不回显哈希。

### 上游与注册表

- **US-21** 作为管理员，我注册一个 HTTP 上游，它的工具以 `upstream__tool` 命名空间聚合到工具目录；一期不做 stdio 上游。
- **US-22** 作为管理员，我覆写工具描述、下线单个工具；下线的工具 `tools/call` 返回 `TOOL_NOT_FOUND`。
- **US-23** 作为系统，出站 URL 经过 SSRF 防护：默认阻断回环/私网/云元数据，DNS 解析后按实际 IP 再校验，禁重定向。
- **US-24** 作为系统，上游健康检查失败后指数退避重连；连续失败达阈值自动 disabled 并告警。

### 审计与脱敏

- **US-25** 作为审计员，我按时间/用户/工具/上游/请求 ID 查调用台账，每条含参数摘要、结果、耗时、是否触敏。
- **US-26** 作为系统，审计异步攒批落单事务；写盘失败 append 到 JSONL，启动时回放。
- **US-27** 作为系统，入库前递归扫描 JSON，四类 PII 正则替换为掩码并打 `redacted` 标记。

### 管理台

- **US-28** 作为管理员，我登录管理台，未登录跳转登录页；登出后令牌失效。
- **US-29** 作为管理员，我在 Dashboard 看工具数、会话数、调用趋势等真实数据（由 seed 产生）。
- **US-30** 作为管理员，我管理上游、工具目录、权限规则、API Key、审计、报表与设置；每次写操作留 before/after 变更记录。

### 可观测与部署

- **US-31** 作为运维，我访问 `/healthz` 与 `/metrics` 看进程、库、上游概览和事件循环延迟。
- **US-32** 作为运维，我用一条 `docker compose up -d` 在一台服务器上拉起全栈，无需任何付费服务。

## 验收标准

- **AC-1** 用 `mgw_live_` Key POST `/mcp` 的 `initialize` 返回 `Mcp-Session-Id` 与协议版本 `2025-06-18`，不支持的 `Origin` 返回 403。〔覆盖 US-1, US-7〕
  - **怎么验**：后台测试断言响应头与状态码；真实页面 BOT-1 用浏览器客户端实际握手。
- **AC-2** 会话的 caller 在 `initialize` 时固定；带旧会话 ID 换一个 Key 调 `tools/call`，权限仍按原 caller 判定。〔覆盖 US-2〕
  - **怎么验**：后台测试构造两个 Key 与同一会话，断言按原 caller 放行/拒绝。
- **AC-3** `tools/list` 返回的工具名集合与 `tools/call` 的放行集合同源：对同一角色，列出的每个工具都可调用，未列出的调用返回 `FORBIDDEN`。〔覆盖 US-3〕
  - **怎么验**：后台测试用同一角色分别调用 list 与 call，断言集合相等；真实页面 BOT-2 在 UI 上核对列表。
- **AC-4** `tools/call` 的治理链六步按序执行，且每步失败有独立错误码；权限失败不消耗令牌、限流失败不触发熔断、熔断失败不占用并发槽。〔覆盖 US-4, US-8, US-9〕
  - **怎么验**：纯函数测试逐步注入失败，断言短路顺序与错误码；后台测试断言失败时下游状态未变。
- **AC-5** 成功、失败、快速失败三条路径都产生一条审计记录，并发槽在异常路径也释放。〔覆盖 US-10〕
  - **怎么验**：后台测试注入上游抛错，断言产出审计且信号量计数归零。
- **AC-6** 通配符规则首条命中决定、默认拒绝；`crm__*` 放行、`crm__secret.*` 在后置 deny 时正确拒绝。〔覆盖 US-11〕
  - **怎么验**：纯函数测试覆盖 allow/deny/无命中三种情况。
- **AC-7** `observe` 模式下越权调用照常到达上游并产生 `rbac_would_forbid` 审计；`enforce` 模式下同一调用返回 `FORBIDDEN`。〔覆盖 US-13〕
  - **怎么验**：纯函数测试切换模式断言放行与拒绝；后台测试断言审计事件类型。
- **AC-8** 规则版本或注册表版本任一变化时 `allowedSet` 缓存整体失效，下一次调用反映新规则。〔覆盖 US-14〕
  - **怎么验**：纯函数测试 bump 版本后断言返回新的放行集。
- **AC-9** 长度 > 200 或含嵌套量词的规则被拒绝，不会进入正则编译。〔覆盖 US-15〕
  - **怎么验**：纯函数测试断言抛错。
- **AC-10** 邮箱验证码登录：发送验证码后，错误码无法登录，正确码登录成功并拿到 JWT；验证码 5 分钟过期且单次使用。〔覆盖 US-16〕
  - **怎么验**：后台测试断言错误码/正确码/过期/复用四种结果；真实页面 BOT-3 完整走一遍。
- **AC-11** 用户签发的 Key 绑定登录用户与角色；吊销后立即失效；轮换在宽限期内旧 Key 仍可用。〔覆盖 US-17, US-18, US-19, US-20〕
  - **怎么验**：后台测试断言 list 不返回哈希、吊销后 verify 返回 null、宽限期内旧 Key 可用。
- **AC-12** `tools/list` 与 `tools/call` 使用同一个 `buildAllowedSet` 实现，不存在两份独立过滤逻辑。〔覆盖 US-3〕
  - **怎么验**：纯函数测试直接对同一函数断言；代码走查确认只存在一处实现。
- **AC-13** 注册 HTTP 上游后工具目录出现 `upstream__tool` 命名空间工具；下线单个工具后调用返回 `TOOL_NOT_FOUND`。〔覆盖 US-21, US-22〕
  - **怎么验**：后台测试注册 mock 上游后断言工具名；真实页面 BOT-4 在 UI 上下线工具并验证。
- **AC-14** 出站 URL 命中私网/回环/云元数据时被拒，DNS 解析到私网的域名也被拒。〔覆盖 US-23〕
  - **怎么验**：纯函数测试喂入各类 IP 与域名断言放行/拒绝。
- **AC-15** 审计攒批落库；写盘失败时落 JSONL，重启后回放成功。〔覆盖 US-26〕
  - **怎么验**：后台测试注入写盘失败与重启，断言回放条目数。
- **AC-16** PII 字段入库前被替换为掩码，`redacted` 标记为 true。〔覆盖 US-27〕
  - **怎么验**：纯函数测试喂入含手机号/邮箱的参数，断言输出掩码。
- **AC-17** 未登录访问管理页跳转登录页；登录后带 JWT 请求；登出后 JWT 失效。〔覆盖 US-28〕
  - **怎么验**：真实页面 BOT-5 完整走一遍；后台测试断言无令牌请求被拒。
- **AC-18** API Key 无法访问 `/api/*`，JWT 无法访问 `/mcp`。〔覆盖 US-16, US-17 的通道隔离〕
  - **怎么验**：后台测试交叉使用两种凭据，断言 401。
- **AC-19** `/healthz` 在库可查询时返回 200，不可查询时返回 503；`/metrics` 含事件循环延迟指标。〔覆盖 US-31〕
  - **怎么验**：后台测试用健康/损坏两种 DB 连接断言状态码。
- **AC-20** `docker compose up -d` 后 `/healthz` 返回 200，前端可访问，无需任何付费服务。〔覆盖 US-32〕
  - **怎么验**：人工走查：在一台干净服务器上按 README 执行一条命令并访问。

### UI/UX 还原度验收（AC-UI）

> 视觉真源：**A · Obsidian Glass**（根 `DESIGN.md`）+ `design-refs/wireframe-*.png`（信息结构）+ `design-refs/hifi-A-dark.png` / `hifi-A-light.png`（样式真源，亮暗两套）。手段固定为 **storybook mcp + chrome-devtools**，结果写进开发完成报告。任一条不通过，功能测试全绿也不能进下一批。

- **AC-UI-1** 应用外壳：左侧栏 248 / 收起 76 + 10 个中文导航；顶栏页面标题 + 健康 chip + 用户菜单（邮箱 + `admin_role`，不是静态的 admin/管理员）+ 退出。〔对照 wireframe 与 hifi-A〕
  - **怎么验**：Storybook `PageShell` 亮/暗 story + chrome-devtools 1440×900 实拍。
- **AC-UI-2** 登录页：邮箱 + 密码 / 邮箱验证码两种登录；发送验证码倒计时；错误态；首次登录强制改密；JWT httpOnly Cookie。**不使用旧线框 S1 的 Admin Token 表单**——Dec 5 spec 的鉴权模型为准。
  - **怎么验**：Storybook `LoginPage` 的 default / code-sent / error / force-change 四个 story + chrome-devtools 对照。
- **AC-UI-3** 权限矩阵 + 影响面预演抽屉：角色列表、规则行（deny/allow、pattern、memo、未保存态）、412/430/7、7d 影响带、gained/lost chips、受影响 Key、应用/回滚；抽屉盖在当前页上，不是新路由。
  - **怎么验**：Storybook `PermissionsPage` / `ImpactPreviewDrawer` 的 play() + chrome-devtools 对照 wireframe S3 与 hifi-A。
- **AC-UI-4** 工具目录影响徽章 + hover 浮层：每行徽章、命中链、近 1h 拦截、跳权限页；浮层只读；上游只出现 HTTP（不出现 stdio）。
  - **怎么验**：Storybook `ToolTable` / `ImpactPopover` 的 play() + chrome-devtools 对照 wireframe S2④ / S3④。
- **AC-UI-5** 六个核心页 + 四个运维页至少各一屏还原：Dashboard / Upstreams / Tools / Permissions / Keys / Audit / Breaker / Reports / Changes / Backups；Backups 不得承诺自动 cron（不在范围内），只展示手动备份 + 历史。
  - **怎么验**：每页一个 story + chrome-devtools 截图；对照 wireframe 对应场景与 hifi-A。
- **AC-UI-6** 亮/暗双主题 token：颜色只走 token、无硬编码 hex；正文对比度 ≥4.5:1；`pnpm tokens:check` 通过；亮色主操作是墨色、暗色是白色。
  - **怎么验**：`pnpm tokens:check` + Storybook 主题切换 story + 两套 chrome-devtools 截图逐项核对。
- **AC-UI-7** 响应式：1440 与 390/320 宽；无横向滚动；移动端 4 tab + 更多；表格转卡片；抽屉全屏化。
  - **怎么验**：chrome-devtools 两档宽度实测，记录 `scrollWidth === viewport width`；对照 wireframe S6 / S7④。
- **AC-UI-8** 可访问性与状态：键盘可达、aria-label、焦点陷阱、状态不只靠颜色、`prefers-reduced-motion`。
  - **怎么验**：Storybook addon-a11y + 键盘走查清单（Tab / Esc / 焦点归还）+ 对比度抽查。
- **AC-UI-9** 范围一致性：仅 HTTP 上游；不做多租户 / SSO / 计费 / Grafana / IM / 备份 cron；数据面 `tool_role` 与控制面 `admin_role` 在界面上不混用。
  - **怎么验**：chrome-devtools 走查十个页面 + 上游表单 + 用户菜单，逐条对照「不在范围内」清单。

## 测试决策

### 接缝

沿用模板五层接缝，但适配 NestJS + Postgres（当前仓库的 Workers/D1 配置需替换）：
- **① 纯函数**（Vitest node 环境）：RBAC 的 `toRegex`/`firstMatch`/`normalizeSort`、令牌桶、脱敏、SSRF 判定、错误码归一化。参照物有 `rbac.service.test.ts`、`concurrency.service.test.ts`。
- **② story 交互**（Storybook `play()` + 真实浏览器）：前端 basics/composites/business 的行为与 a11y。当前仓库已有 story 配置可直接用。
- **③ 服务层**（Vitest + NestJS TestingModule，无 HTTP、无真实 DB）：治理链编排、Key 签发/吊销、审计攒批。好测试的标准：只断言 ServiceResult 与副作用，不起 HTTP server。
- **④ 路由与契约**（NestJS e2e + Supertest + 本地 Postgres）：controller 状态码、OpenAPI 契约与 Zod schema 同源。当前仓库的 `test/openapi.test.ts` 是好先例，但要适配 NestJS 的 Swagger 生成方式。
- **⑤a e2e:bot**（chrome-devtools 在 Docker Compose 栈上逐条跑）：下方 BOT 用例，唯一覆盖对接层的一层。
- **⑤b 主流程回归**（Playwright）：`pnpm e2e:regression`。

### e2e:bot 用例

- **BOT-1** 〔验证 AC-1〕
  - 前置：栈已起，seed 有一个 `mgw_live_` Key 与一个 HTTP 上游；浏览器视口 1280×800。
  - 步骤：1. 打开管理台登录页；2. 用 curl 带 Bearer Key POST `/mcp` 的 `initialize`（浏览器侧观察网络）；3. 检查响应头。
  - 预期：响应含 `Mcp-Session-Id`、`MCP-Protocol-Version: 2025-06-18`；带非法 `Origin` 时返回 403。
  - 截图：初始化响应头。
- **BOT-2** 〔验证 AC-3〕
  - 前置：一个角色只放行 `crm__customer.*`。
  - 步骤：1. 用该 Key `tools/list`；2. 从列表里挑一个工具 `tools/call`；3. 调一个未列出的工具。
  - 预期：列表只含 `crm__customer.*`；列出的可调成功；未列出的返回 `FORBIDDEN`。
  - 截图：工具列表与调用结果。
- **BOT-3** 〔验证 AC-10〕
  - 前置：SMTP 已配置（或测试模式直接读验证码）；栈已起。
  - 步骤：1. 登录页输入邮箱点「发送验证码」；2. 输入错误码；3. 输入正确码；4. 退出后用旧 JWT 访问管理页。
  - 预期：错误码被拒；正确码登录成功；登出后旧 JWT 被拒。
  - 截图：登录成功后的 Dashboard。
- **BOT-4** 〔验证 AC-13〕
  - 前置：管理端 JWT 已登录；有一个 HTTP 上游。
  - 步骤：1. 工具目录页查看命名空间工具；2. 下线一个工具；3. 用 MCP 客户端调用该工具。
  - 预期：目录出现 `upstream__tool`；下线后调用返回 `TOOL_NOT_FOUND`。
  - 截图：下线操作前后对比。
- **BOT-5** 〔验证 AC-17〕
  - 前置：无登录态。
  - 步骤：1. 直接访问 `/`；2. 登录；3. 登出。
  - 预期：未登录跳登录页；登录后进 Dashboard；登出后回登录页且旧 JWT 失效。
  - 截图：跳转登录页与 Dashboard。

### 主流程回归

影响稳定主流程：新增的鉴权中间件会作用于所有 `/api/*` 与 `/mcp` 请求。需要为 `pnpm e2e:regression` 补两条：带合法凭据访问 Dashboard 主流程、带合法 Key 完成一次 `tools/call`。不影响既有 CRUD 语义。

## 实现决策

1. **保留治理链为 `routeCall()` 内显式按序 await**，不做成 NestJS Interceptor；顺序靠一条测试钉住。
2. **四层目录落到 NestJS**：`routes/`=Controller（含 Swagger 声明）、`services/`=Provider（禁止 import HTTP 类型）、`repositories/`=Drizzle 查询返回领域对象、`schemas/`=Zod 契约、`db/schema.ts`=Postgres 表定义（唯一真源）。`ServiceResult` 结果联合表达「没找到」等正常结果。
3. **D1 → Drizzle(pg)**：`db/schema.ts` 从 SQLite dialect 改 Postgres dialect；`db:generate` 生成 SQL migration，应用走 `pnpm db:migrate`（不用 wrangler）。
4. **OpenAPI 从 Zod 生成改成 NestJS Swagger**：需要保证「文档即契约」不退化——用统一的 schema 定义同时产出 DTO 与 Swagger 文档，并用契约测试守住。
5. **状态抽象**：会话/令牌桶/熔断/并发槽收进一个 `GovernanceState` 接口，一期用进程内 Map 实现，二期可换 Redis 实现而不动业务层。
6. **多用户数据模型**：新增 `users` 表（邮箱唯一、密码哈希可空、角色、状态）、`email_codes` 表（哈希、TTL、尝试次数）、`api_keys` 加 `user_id`；角色字段拆成 `tool_role`（数据面）与 `admin_role`（控制面）。
7. **邮件**：Web Crypto PBKDF2 + 每用户 salt；验证码 6 位、SHA-256 存储、5min TTL、单次使用、失败次数上限、恒定时间比较、响应不区分邮箱是否存在；发信走 SMTP 授权码。
8. **登录与首账号**：JWT 存 httpOnly Cookie（浏览器 JS 读不到，抗 XSS；CSRF 用 SameSite=Lax 缓解），API Key 通道继续用 Bearer header；密码登录与邮箱验证码登录都开放。首个 owner 用 `BOOTSTRAP_EMAIL` + `BOOTSTRAP_PASSWORD` 在首次启动时 seed，首次登录强制改密，之后临时密码失效。
9. **前端**：Vite + React SPA + TanStack Router/Query，`api/client.ts` 唯一 fetch，JWT 注入与 401 跳登录；对接层纪律不变。
10. **部署**：`Dockerfile` 多阶段构建 + `docker-compose.yml`（api/postgres/nginx）；Nginx 配置照参照物 `deploy/nginx.conf` 改，`/mcp` 必须 `proxy_buffering off`。

### grilling 后的范围与节奏决策（2026-12-05，覆盖早期假设）

三轮 grilling 后固化：
- **范围**：全量铺满，10 个管理页都做（非主链路优先）。
- **视觉**：重跑 `design-system`（不用模板 Phosphor），亮暗双主题都做；先跑 `product-wireframe` 定信息结构。
- **节奏**：讲义按站写（`docs/course/`），开发按层切（下方 5 批），用 US/AC 编号对齐。
- **页面顺序**：治理核心 6 页（Dashboard / Upstreams / Tools / Permissions / Keys / Audit）优先，运维 4 页（Breaker / Reports / Changes / Backups）后补。
- **测试库**：测试起独立 Docker Postgres，不复用开发库。
- **设计阶段位置**：B1 完成后、B3 之前。

## 涉及层与路径

- **路径**：A（项目初始化，UI 从 0→1）。理由：完整项目重写，前端 10 个管理台页从零搭建，需跑设计阶段（Q2=C 重跑 design-system）。
- **涉及层**：前端组件三层（basics/composites/business）+ 页面与模块 + 对接层；后端 schema/repository/service/route；跨端契约 `packages/shared`；部署文档。
- **设计产物**：B1 后跑 `product-wireframe`（管理台信息结构）→ `design-system`（亮暗双主题，定稿写入根 `DESIGN.md` 取代模板 Phosphor）；阶段 3 完成后回补 spec 的 `AC-UI-n`。**设计阶段位于 B1 完成后、B3 之前**；B1 本身无线框图与高保真图，其输入只含源码行为与在线文档。

### 工单（6 批，B3 拆成 3a/3b/3c；按抽象层横切，讲义按站写，US/AC 编号对齐）

**批次 1：后端地基（数据底座 + 鉴权多用户 + MCP 传输 + 安全网）**

- Goal：交付可独立测试的后端地基，使 AC-1～AC-2、AC-6～AC-12、AC-14～AC-16、AC-18～AC-19 的后端断言全绿。
- 输入：**本次无线框图与高保真图**（B1 为纯后端，设计产物在 B1 后才生成）。参照物源码行为：`router.service.ts`、`rbac.service.ts`、`apikey.service.ts`、`mcp.controller.ts`；在线文档 https://aibook.mvtable.com/mcp-docs/ 。
- 验收标准：AC-1、AC-2、AC-6～AC-12、AC-14～AC-16、AC-18～AC-19 的纯函数/后台断言；BOT-1～BOT-4 的前置数据与 seed 由本批提供。
- 交接物：可运行的 NestJS API + Postgres schema/migrations + seed（含 bootstrap owner） + `GovernanceState` 接口与 Map 实现 + 后端测试套件 + OpenAPI 契约。

**批次 2：后端治理（治理链 + 审计 + 管理面 API）**

- Goal：补齐治理链顺序/审计攒批/管理 REST，使 AC-3～AC-5、AC-13、AC-17 的后端断言全绿。
- 输入：无线框图与高保真图（本批纯后端，不需要）；B1 交接的 API 与 `GovernanceState`。
- 验收标准：AC-3、AC-4、AC-5、AC-13、AC-17 的后台/纯函数断言；BOT-2、BOT-4 的治理行为。
- 交接物：完整治理链 + 管理面 API + 审计/脱敏 + 变更留痕 + `test:all` 后端全绿。

**批次 3a：basics + Storybook 基建**

- Goal：把 A · Obsidian Glass 的 tokens 落进 Tailwind；交付 18 个 basics（Button / IconButton / TextInput / Select / Checkbox / SegmentedControl / Tag / Tooltip / Modal / Drawer / Table / Pagination / FormField / CodeBlock / CopyButton / Divider / UserChip / StatusDot），每个配 story 与 `play()`/a11y 断言；顺手修掉 `apps/web` 的 `routeTree.gen.ts` typecheck 阻塞。
- 输入：`DESIGN.md`（A，组件清单 + 亮暗 token）；`design-refs/hifi-A-dark.png` 与 `design-refs/hifi-A-light.png`（样式真源）；现有 Storybook 配置；`CONTEXT.md` 组件分层。**本批不需要线框图。**
- 验收标准：`pnpm tokens:check` 通过；`pnpm --filter @app/web typecheck` 通过；`pnpm --filter @app/web test:stories`（basics 全部 story）通过；AC-UI-6、AC-UI-8。
- 交接物：18 个 basics + stories + 可跑的 Storybook + `routeTree.gen.ts` 修复 + tokens 在 `apps/web` 生效。

**批次 3b：composites + AppShell**

- Goal：交付 18 个 composites 与 `PageShell` / `SideNav`，每个 story 带 `play()` 与 a11y；外壳信息结构对照 wireframe S2，样式对照 hifi-A。
- 输入：B3a 交接的 basics + Storybook；`DESIGN.md`；`design-refs/wireframe-*.png`（信息结构）；`design-refs/hifi-A-dark.png` / `hifi-A-light.png`（样式真源）。
- 验收标准：`pnpm --filter @app/web test:stories` 全绿；AC-UI-1（外壳）、AC-UI-6、AC-UI-8。
- 交接物：composites + AppShell + stories + 亮暗双主题可切换。

**批次 3c：business 组件**

- Goal：交付 16 个 business 组件（ImpactBadge / ImpactPopover / ImpactPreviewDrawer / RuleRow / RoleList / ToolTable / UpstreamStatusCard / AuditTable / AuditDetailDrawer / ChangeTable / RollbackDialog / BreakerStateCard / BackupSummary / KeyRevealDialog / HealthChip / ReportCard）；组件库在此冻结。
- 执行拆分：**3c-1** 治理/权限 8 个（ImpactBadge / ImpactPopover / ImpactPreviewDrawer / RuleRow / RoleList / ToolTable / HealthChip / UpstreamStatusCard）；**3c-2** 审计/变更/运维 8 个（AuditTable / AuditDetailDrawer / ChangeTable / RollbackDialog / BreakerStateCard / BackupSummary / KeyRevealDialog / ReportCard）。
- 输入：B3b 交接的 composites + AppShell；`DESIGN.md`；`design-refs/wireframe-*.png` 与 `hifi-A-*.png`。
- 验收标准：`pnpm --filter @app/web test:stories` 全绿；AC-UI-3 / AC-UI-4 的组件级断言、AC-UI-6、AC-UI-8。
- 交接物：冻结的组件库（basics / composites / business / AppShell）+ stories + 亮暗双主题可切换。

**批次 4：六个治理核心页 + 登录 + 对接层**

- Goal：拼出 Dashboard / Upstreams / Tools / Permissions / Keys / Audit 六页与登录，使 BOT-1～BOT-5 全绿。
- 执行拆分：**B4a** 基础设施（API client / auth / router / AppShell）+ 登录 + Dashboard + e2e/test:all 修复；**B4b** Upstreams / Tools / Permissions；**B4c** Keys / Audit + BOT-1～BOT-5 回归。
- 前置修复（B4a）：根 `test:all` 加回 `e2e:regression`；Playwright 端口从 8830 挪开（CanvasAgents 占用）；解决 `routeTree.gen.ts` 的 clean checkout 生成策略。否则后续验收不成立。
- 输入：`design-refs/wireframe-*.png` 与 `hifi-A-*.png`；B1/B2 交接的 OpenAPI 契约；B3c 交接的组件库；Dec 5 spec 的多用户鉴权模型（登录页以本 spec 为准，不照旧线框的 Admin Token）。
- 验收标准：AC-17、AC-20；BOT-1～BOT-5；AC-UI-2～AC-UI-5。
- 交接物：六个核心页 + 登录 + 对接层 + e2e 用例 + UI 还原度走查结论。

**批次 5：四个运维页 + 部署 + course/ADR 回写**

- Goal：补 Breaker / Reports / Changes / Backups 四页，完成 Docker Compose 部署与讲义/ADR 定稿。
- 执行拆分：**B5a** Changes / Reports（只读，复用现有 `/api/changes` 与 `/api/stats`）；**B5b** Breaker / Backups + 缺失的后端 API；**B5c** Docker Compose / Nginx + course/ADR + 最终 README。
- 已知 API 缺口：`backups` 表存在但没有 backup 路由；breaker 只有 `/api/breaker-events`，没有 per-upstream state；changes 的筛选/分页需按页面确认；B5b 需补对应 controller/service/repository + 测试。
- 输入：`design-refs/wireframe-*.png` 与 `hifi-A-*.png`；前五批交接的全部产物；B4b/B4c 报告里的 API 缺口清单。
- 验收标准：AC-UI-5（运维页）、AC-UI-7；AC-20 部署断言；course 13 站讲义与 ADR 0003/0004 与实现一致。
- 交接物：可一键部署的全栈 + 13 站讲义 + ADR + 最终 README。

## 不在范围内

1. stdio 上游（一期只做 HTTP 上游）。
2. 多租户隔离、第三方 SSO、计费。
3. Redis / MQ 外部组件（一期进程内状态，仅预留接口）。
4. Grafana / IM 告警 / 备份 cron 等运维附加项（面试讲到「已知缺口」即可）。
5. Cloudflare 任何形态（含 Workers / D1 / Hyperdrive / Email Service）——支付绑定硬约束。
6. 照搬源项目的 52/56 卡清单；本 spec 的需求全部从源码行为重新推导。

## 补充说明

- 旧 spec `docs/legacy/mcp-gateway-rebuild/spec.md`（2026-11-30）基于 SQLite + 单令牌 + 56 卡，与本 spec 冲突，以本 spec 为准。
- 关键风险：NestJS 下保持「文档即契约」需要额外约束力（Swagger 装饰器可能与 Zod schema 漂移），契约测试是必须项而非可选项。
- 关键风险：进程内状态无法多实例；`GovernanceState` 接口是后续扩展的唯一接缝，写实现时不要绕过它直接访问 Map。
- 执行状态：B1/B2/B3a 已完成；B3b/B3c/B4/B5 待执行。路径判定（整体 A）、接缝方案（模板五层适配 NestJS）已确认。
