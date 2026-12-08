# MCP 工具治理网关 · Upstreams 补全 spec

- 状态：Draft，待 owner review
- 日期：2026-12-07
- 路径：B（新增组件：HeadersEditor、StatusDot unknown）
- 前序：2026-12-07 grilling（健康三轴、headers 生命周期、测试连接、页面结构已确认）
- 相关：[access-control spec](./2026-12-06-access-control.md)（控制面权限口径）、[usage.md](../../docs/usage.md)（上游接入说明）

## 问题陈述

上游页目前只能填名称、地址和数据等级。带鉴权的上游只能在 API / curl 里注册，控制台没有 headers 输入；`GET /api/upstreams` 虽然返回了 `hasHeaders`，前端类型没接、页面也没显示；`lastError` / `lastCheckedAt` 已入库但从未返回。操作员看不到“这台上游为什么不可用”，也看不到“它到底有没有配凭据”。

刷新路径还有一个真 bug：`POST /api/upstreams` 在编辑时用 `dto.headers ?? {}` 去拉 `tools/list`，没有读取已加密存储的 headers。带鉴权的上游只要从控制台点一次“刷新工具”就会 401，等于控制台不能管理这类上游。

健康状态也不可信：`lastStatus` 只在 `healthCheck` 里置 `up`，而 `healthCheck` 只被 `down` 的探活调用；注册成功不会置 `up`，所以新上游永远显示“未探测”。同时，`down` 在列表里显示成“降级”，Dashboard 的“熔断上游”却数的是 `lastStatus=down`，真正的 breaker 状态在另一个接口里、上游页根本没读。三个概念被混着叫“健康”。

另外三个小但会伤人的问题：

- “测试连接”目前就是 upsert，点一下就会替换工具快照，没有“只测不存”。
- reserved headers（`Accept` / `Content-Type` / `Mcp-Session-Id` / `Host`）现在是静默过滤，用户填了会被悄悄丢掉，连接失败也看不出原因。
- 清除凭据走不通：`POST /api/upstreams` 先 `tools/list` 成功才写库，而上游要求鉴权时清空 headers 后必然 401——凭据泄露后最需要的“清除”反而永远保存不了。

## 解决方案

把上游页补成一条完整的凭据与健康管理闭环：

- **注册 / 编辑**：`HeadersEditor` 支持多行 key/value、增删、密码遮罩；编辑已有凭据时显式选择“保持不变 / 替换 / 清除”；origin（协议 + 主机 + 端口）变化时强制重填或清除；reserved / 重复 / 非法 header 在前后端都拒绝。
- **测试连接**：新增 `POST /api/upstreams/test`，只拉 `tools/list`、不写快照、不写 `change_log`；表单可以先测再保存；同名同 URL 时顺带更新健康状态。
- **清除凭据**：`headers: {}` 时允许“保存但不验证”，写空凭据、返回 warning、保留工具快照并把健康标 `down`；UI 二次确认。
- **健康状态**：拆成三条轴（`enabled` / `lastStatus` / breaker），UI 组合成「健康 / 降级 / 熔断 / 已下线 / 未探测」；注册和测试成功后立即置 `up`；`unknown` / `down` 每 30 秒探活、`up` 每 5 分钟；工具调用只影响 breaker，不影响健康；失败错误经 `safeMessage` 后入库。
- **展示**：列表显示复合状态、凭据徽章、最近探测；点行打开详情抽屉，集中放可用性、breaker 连续失败、`hasHeaders` 和脱敏错误；抽屉只读，动作只留“测试连接”“编辑”，下线/恢复仍在行操作。页面每 30 秒刷新一次。
- **口径**：Dashboard 的“熔断上游”改用 breaker open；`StatusDot` 新增 `unknown`，不再用“已下线”的灰点冒充“未探测”。

## 用户故事

### 凭据与注册

- **US-1** 作为操作员，我想要在控制台注册 HTTP 上游时填写多个 headers，以便不用切到 curl 就能接带鉴权的上游。
- **US-2** 作为操作员，我想要看到上游是否已配置凭据、但看不到凭据值，以便确认配置存在又不暴露 secret。
- **US-3** 作为操作员，我想要在编辑已配置凭据的上游时显式选择“保持不变 / 替换 / 清除”，以便不会误删或误覆盖凭据。
- **US-4** 作为操作员，我想要在把 URL 换到另一个 origin 时被强制重填或清除凭据，以便 A 公司的 token 不会被发给 B 公司。
- **US-5** 作为操作员，我想要 headers 编辑器支持增删行、密码遮罩和显示/隐藏，以便安全地录入长 token。
- **US-6** 作为操作员，我想要 headers 输入即时校验 reserved、字符集、重复和大小限制，以便在保存前就知道哪一条不合法。
- **US-7** 作为操作员，我想要在清除凭据时即使上游随后无法通过鉴权也能保存，以便泄露的 token 一定能被移除。
- **US-8** 作为操作员，我想要在清除凭据前看到确认和后果说明，以便知道这台上游可能立即不可用。
- **US-9** 作为操作员，我想要在“保持凭据”模式下刷新上游时复用已存 headers，以便带鉴权的上游也能从控制台刷新工具。
- **US-10** 作为操作员，我想要注册成功后上游立即显示为可用、注册失败不污染已有上游的健康，以便新上游不会永远停在“未探测”。

### 测试连接

- **US-11** 作为操作员，我想要在表单里“测试连接”且不写工具快照，以便先验证 URL / headers 再决定保存。
- **US-12** 作为操作员，我想要测试结果显示工具数量和耗时，以便判断连接质量。
- **US-13** 作为操作员，我想要测试使用表单当前 headers 并遵守 origin 变化规则，以便测试结果和即将保存的配置一致。
- **US-14** 作为操作员，我想要行内“刷新工具”拉取最新 `tools/list` 并替换快照，而“测试连接”不替换，以便区分“同步目录”和“只验证”。

### 健康与状态

- **US-15** 作为操作员，我想要列表显示复合状态「健康 / 降级 / 熔断 / 已下线 / 未探测」，以便一眼判断上游能不能用。
- **US-16** 作为操作员，我想要看到最近一次探测时间，以便知道状态有多新。
- **US-17** 作为操作员，我想要看到脱敏后的最近错误，以便定位问题又不泄露 secret / 内网地址。
- **US-18** 作为操作员，我想要注册/测试成功后状态立即更新、定时探活持续刷新 unknown / down / up，以便不用手动刷新就能看到真实状态。
- **US-19** 作为操作员，我想要工具调用失败只影响 breaker、不影响健康轴，以便单个工具的业务错误不会把整台上游标成不可用。
- **US-20** 作为操作员，我想要 Dashboard 的“熔断上游”只统计 breaker open，以便它不再把 `down` 误报成熔断。
- **US-21** 作为操作员，我想要上游页每 30 秒自动刷新健康与熔断数据，以便打开页面就能看到接近实时的状态。
- **US-22** 作为操作员，我想要详情抽屉集中显示可用性、breaker、凭据和错误，以便不用来回跳页面就能诊断。
- **US-23** 作为只读查看者，我想要看到上游状态和脱敏错误、但看不到任何写操作，以便只读监控。

### API、安全与契约

- **US-24** 作为 API 调用方，我想要 `GET /api/upstreams` 返回 `lastError` / `lastCheckedAt` / `hasHeaders`，以便控制台和脚本一次拿到健康读模型。
- **US-25** 作为 API 调用方，我想要 `POST /api/upstreams/test` 返回工具数量与耗时、且不写快照或 `change_log`，以便安全地验证候选上游。
- **US-26** 作为 API 调用方，我想要 `POST /api/upstreams` 在省略 headers 时复用已存 headers、在 origin 变化时拒绝“保持”，以便刷新不用重传 secret、也不会把凭据发到新目标。
- **US-27** 作为安全审查者，我想要 `lastError` 入库前过 `safeMessage`、原始错误只进日志/审计，以便 token / IP / 路径不通过控制面读出去。
- **US-28** 作为操作员，我想要 reserved headers 在注册和测试时返回 400，以便不会出现“填了但被静默丢掉”的情况。

### UI/UX 与文档

- **US-29** 作为键盘 / 读屏用户，我想要 headers 编辑器、测试按钮和抽屉完全可操作且有可访问名称，以便不用鼠标也能管理上游。
- **US-30** 作为窄屏用户，我想要上游列表转卡片、抽屉全屏、没有横向滚动，以便在手机上查看健康状态。
- **US-31** 作为亮 / 暗主题用户，我想要新增组件走 token、两套主题一致，以便控制台视觉不分裂。
- **US-32** 作为维护者，我想要 `CONTEXT.md` / `backend-architecture.md` / `DESIGN.md` / `usage.md` 与本次实现同步，以便术语和架构不漂移。
- **US-33** 作为操作员，我想要知道 stage 的 mock 上游会因为真实探活变成 `down` / 已下线，以便不把真实状态误判成回归。

## 验收标准

### 凭据与注册

- **AC-1** 创建上游时可以提交任意非 reserved headers；保存后 `GET /api/upstreams` 只返回 `hasHeaders: true`，响应中不出现任何 header 值。〔覆盖 US-1, US-2〕
  - **怎么验**：后台测试（路由/契约）用 strict upstream 注册带 token 的上游，断言 `hasHeaders` 为 true 且响应 JSON 不含 token；真实页面 BOT-1 填两个 header 保存后看到“已配置”徽章，抽屉里没有值。
- **AC-2** 编辑时省略 headers（保持模式）且 origin 未变，服务端用已加密存储的 headers 拉取 `tools/list`，带鉴权的上游刷新成功。〔覆盖 US-3, US-9, US-26〕
  - **怎么验**：后台测试（服务层/路由）用 strict upstream 注册带 token 的上游，再发一次只带 name/url/sensitivity 的注册请求，断言返回工具数正确、strict upstream 收到的 Authorization 仍是原 token；真实页面 BOT-2 点“刷新工具”不重填凭据也成功。
- **AC-3** 编辑时选择“替换”会写入新 headers；选择“清除”会写 `headers_enc = null`，响应带 warning，`hasHeaders` 变 false。〔覆盖 US-3, US-7〕
  - **怎么验**：后台测试（服务层/路由）断言两种写入后的数据库列与响应；组件测试覆盖 HeadersEditor 三态切换；真实页面 BOT-3 走一遍替换与清除。
- **AC-4** 编辑时 origin（协议 + 主机 + 端口）变化且选择“保持”返回 400；选择“替换”或“清除”则允许保存。〔覆盖 US-4, US-26〕
  - **怎么验**：后台测试（路由）构造 origin 变化，断言 400 文案；组件测试检查“保持不变”被禁用并有提示；真实页面 BOT-4 改 origin 时看到提示，选择替换后保存成功。
- **AC-5** HeadersEditor 支持添加 / 删除行、密码遮罩、逐行显示 / 隐藏、空态说明；删除后焦点落在相邻行或“添加 header”。〔覆盖 US-5〕
  - **怎么验**：组件测试（story play）添加两行、删除一行、断言输入框 `type=password`，点显示后变 `type=text`；空态断言提示文字；AC-UI 补充视觉与键盘走查。
- **AC-6** headers 校验同时生效：reserved 返回 400、key 只接受 RFC token 字符、value 拒绝 CR/LF、key 大小写不敏感去重、最多 20 条 / 总值 16KB、空 value 允许但 UI 提示。〔覆盖 US-6, US-28〕
  - **怎么验**：纯函数测试覆盖校验函数；后台测试（路由/契约）逐个非法输入断言 400 与字段错误；组件测试断言行内错误；真实页面 BOT-7 输入 `Accept` 与大小写重复的 `Authorization` 看到行内错误。
- **AC-7** 清除凭据时即使 `tools/list` 因 401 失败也保存配置：写 null、返回 warning、保留工具快照、健康标 `down`；UI 有二次确认。〔覆盖 US-7, US-8〕
  - **怎么验**：后台测试（服务层/路由）用 strict upstream 清空 headers，断言 `headers_enc` 为 null、响应 warning、`lastStatus=down`、快照仍在；组件测试断言确认对话框；真实页面 BOT-5 走一遍。
- **AC-8** 注册成功置 `lastStatus=up`、清空 `lastError`、更新 `lastCheckedAt`；注册失败不改变已有上游的 `lastStatus` / `lastCheckedAt`。〔覆盖 US-10, US-18〕
  - **怎么验**：后台测试（服务层/路由）分别断言成功与失败后的上游行；真实页面 BOT-1 保存成功后列表立即显示“健康”。

### 测试连接

- **AC-9** `POST /api/upstreams/test` 返回 `{ ok, tools, latencyMs }`，不写工具快照、不写 `change_log`；需要 `upstreams:write`，viewer 返回 403。〔覆盖 US-11, US-12, US-25〕
  - **怎么验**：后台测试（路由/契约）断言响应字段、快照与 change_log 不变、viewer 403；OpenAPI 断言路径存在；真实页面 BOT-6 表单点“测试连接”看到“2 个工具 · xx ms”。
- **AC-10** 测试使用表单当前 headers；同名、同 URL 时更新 `lastStatus` / `lastError` / `lastCheckedAt`，失败映射 403 / 502；不同 URL 不更新已存上游。〔覆盖 US-13, US-18〕
  - **怎么验**：后台测试（路由）用 strict upstream 正确 / 错误 token 测试，断言状态迁移与错误码；真实页面 BOT-6 测试成功后抽屉状态变“健康”。
- **AC-11** 行内“刷新工具”替换工具快照；“测试连接”只读，不替换快照。〔覆盖 US-14〕
  - **怎么验**：后台测试（路由）对比两种操作后的 `tools_snapshot`；真实页面 BOT-2 与 BOT-6 分别检查行内刷新、表单测试的按钮与结果。

### 健康与状态

- **AC-12** 复合状态优先级正确：已下线 → 熔断（breaker open）→ 降级（breaker half-open 或 `lastStatus=down`）→ 未探测（`unknown`）→ 健康。〔覆盖 US-15〕
  - **怎么验**：纯函数测试覆盖所有输入组合；组件测试渲染五种状态与文案；真实页面 BOT-8 在抽屉里看到与列表一致的复合状态。
- **AC-13** 列表与抽屉显示最近探测时间和脱敏错误；响应和页面源码中不出现原始错误里的 token / IP / 路径。〔覆盖 US-16, US-17, US-27〕
  - **怎么验**：后台测试（路由）注入含 IP / token 的错误，断言 `lastError` 是 `safeMessage` 结果且不含敏感串；组件测试渲染时间与错误文本；真实页面 BOT-5 / BOT-8 检查错误文案不含 `Bearer` 或 IP。
- **AC-14** 定时探活：`unknown` / `down` 每 30 秒、`up` 每 5 分钟；成功清空 `lastError`，失败写 `safeMessage`；连续 5 次失败自动软下线；已下线上游不参与探活；探活不重叠。〔覆盖 US-18〕
  - **怎么验**：后台测试（服务层）注入假时钟与 fake client，断言调用节奏、状态迁移、`lastCheckedAt`、自动软下线与跳过禁用上游；真实页面 BOT-10 等待轮询看到时间更新（探活本身由服务层覆盖）。
- **AC-15** 工具调用成功或失败只更新 breaker 与审计，不写 `lastStatus` / `lastError` / `lastCheckedAt`。〔覆盖 US-19〕
  - **怎么验**：后台测试（服务层/路由）调用工具成功与失败各一次，断言 breaker 状态变化、上游行不变；纯函数 / 服务层测试。
- **AC-16** Dashboard 的“熔断上游”只统计 `breaker.state === "open"`；half-open 不计入。〔覆盖 US-20〕
  - **怎么验**：纯函数测试 `breakerUpstreamCount`；组件测试 `StatsPanel` 显示；真实页面 BOT-8 对照上游抽屉的 breaker 状态（不单独造 open 事件的 BOT）。
- **AC-17** 上游页每 30 秒重新请求上游与 breaker 数据；测试 / 刷新 / 编辑 mutation 成功后立即失效并重新请求。〔覆盖 US-21〕
  - **怎么验**：组件测试（React Query 配置 / fake timers）断言轮询与失效；真实页面 BOT-10 等待约 35 秒看到新的 `/api/upstreams` 请求与“最近探测”变化。
- **AC-18** 详情抽屉显示 URL、传输、数据等级、复合状态、`lastCheckedAt`、`lastError`、`hasHeaders`、breaker 状态 / 连续失败 / 阈值；动作只有“测试连接”“编辑”，下线/恢复只在行操作；viewer 无写动作。〔覆盖 US-22, US-23〕
  - **怎么验**：组件测试（story）断言字段与按钮；viewer story 断言无测试/编辑；真实页面 BOT-8 打开抽屉走查，BOT-9 用 viewer 验证只读。
- **AC-19** `StatusDot` 新增 `unknown`（灰点 + “未探测”），五种状态都有文字；亮暗两套、窄屏、键盘与读屏可用。〔覆盖 US-15, US-29, US-30, US-31〕
  - **怎么验**：组件测试（story + addon-a11y）断言标签与对比度；AC-UI 用 chrome-devtools 在亮/暗、1440/390 宽度下逐条核对。

### API、安全与契约

- **AC-20** `GET /api/upstreams` 返回 `lastError: string`、`lastCheckedAt: number | null`、`hasHeaders: boolean`，`lastStatus` 为 `unknown | up | down`；OpenAPI 描述该响应；前端类型与之对齐。〔覆盖 US-24〕
  - **怎么验**：后台测试（路由/契约）断言字段、类型与 `/openapi.json` schema；前端 typecheck；真实页面 BOT-1 / BOT-8 消费这些字段。
- **AC-21** reserved headers 名单（`accept` / `content-type` / `mcp-session-id` / `host`）在 `@app/shared` 只有一份；API 400 与 UI 行内错误使用同一份名单。〔覆盖 US-28〕
  - **怎么验**：纯函数测试共享常量与校验函数；后台测试（路由）断言 400；组件测试断言同一名单触发同样的行内错误。
- **AC-22** `lastError` 入库前过 `safeMessage` 并截 300 字；原始错误只进服务端日志 / 审计，不出现在 `GET /api/upstreams` 或 `POST /api/upstreams/test` 的响应。〔覆盖 US-27〕
  - **怎么验**：后台测试（路由）注入 Bearer / IP / 路径，断言数据库与响应都不含原串；服务层测试 `safeMessage` 边界。
- **AC-23** viewer 可以读上游列表与抽屉，但 `POST /api/upstreams/test`、`POST /api/upstreams`、删除都返回 403；UI 不渲染写按钮。〔覆盖 US-23, US-25〕
  - **怎么验**：后台测试（路由）viewer 逐个写接口断言 403；组件测试 viewer story 断言无写操作；真实页面 BOT-9 用 demo 账号检查。

### 文档与运维

- **AC-24** `CONTEXT.md` / `backend-architecture.md` / `DESIGN.md` / `usage.md` 与实现同步：健康术语改成三轴 + 复合状态，SDK 上游客户端与探活有说明，组件清单含 `HeadersEditor` / `unknown`，usage 里“表单还没有 headers”这句不再出现。〔覆盖 US-32〕
  - **怎么验**：人工走查（逐份文档 diff review），并对照组件 / 路由测试的术语；`docs/usage.md` 的旧句子用 grep 确认已消失。
- **AC-25** stage 的 mock 上游因真实探活变 `down` / 已下线这件事写进 spec 与开发完成报告，不被当作本需求的回归。〔覆盖 US-33〕
  - **怎么验**：人工走查（stage 观察 + 开发完成报告的“已知影响”一节）；不新增自动化断言。

### UI/UX 还原度验收（AC-UI）

> 视觉真源：`design-refs/wireframe-s1..s6.png`（Phase 2 方案 A 信息结构）与 `design-refs/hifi-v2-page.png`、`design-refs/hifi-v2-edit.png`（Phase 3 **V2 · Signal Grid** 高保真图）。手段固定为 `chrome-devtools` + storybook mcp，逐条走查并截图。

- **AC-UI-1** 上游页的信息结构与线框方案 A 一致：248px 侧栏 + 64px 顶栏 + 页面头 + 5 个汇总卡 + 工具条 + 表格（名称/传输/状态/凭据/工具/最近探测/操作）；长名称截断；1440 与 390 宽度下结构正确。〔覆盖 US-22, US-29, US-30〕
  - **怎么验**：组件测试检查列与空/错/加载态；chrome-devtools 在 1440×900 与 390×844 对照 Phase 2 线框 S1/S2/S6，量 `scrollWidth === viewport width`；截图写进开发完成报告。
- **AC-UI-2** 复合状态按 V2 信号表达：5 种状态（健康/降级/熔断/已下线/未探测）都有 3px 左轨 + filled chip（status 1 级底 + 6 级字）+ 文本；颜色不是唯一信号；亮暗两套都成立。〔覆盖 US-15, US-29, US-31〕
  - **怎么验**：组件测试断言 5 种状态的文本与 `data-status`；chrome-devtools 对照 `upstreams-v2-page.png` 的表格区，亮/暗各截一张；用对比度工具抽查 chip 文本 ≥4.5:1。
- **AC-UI-3** HeadersEditor 与 V2 紧凑弹窗一致：多行 key/value、密码遮罩、显示/隐藏；保持/替换/清除三态；origin 变化时「保持不变」禁用；reserved/重复/非法字符行内错误；测试成功/失败结果可见。〔覆盖 US-5, US-6, US-7, US-8, US-29, US-31〕
  - **怎么验**：组件测试覆盖三态、遮罩、错误与禁用；chrome-devtools 对照 `upstreams-v2-edit.png` 在亮/暗各走一遍；键盘 Tab 到每一行、Esc 关闭、焦点归还触发按钮。
- **AC-UI-4** 详情抽屉与 V2 信号版一致：桌面右侧 430px、移动全屏；URL/凭据/breaker 5 点时间线/最近错误；动作只有「测试连接」「编辑」，下线/恢复不出现；抽屉盖在列表上而不是独立页。〔覆盖 US-22, US-23, US-29, US-30〕
  - **怎么验**：组件测试断言字段、时间线 5 点与动作；chrome-devtools 在 1440 与 390 各打开一次，确认底下列表边缘仍可见、Esc 关闭、焦点回到行。
- **AC-UI-5** 空态 / 骨架 / 错误 / 长文本四态齐全：空态有图标 + 解释 + 「新增上游」CTA；加载是表格骨架不是 spinner；错误是 `ErrorBanner` + 重试；长上游名 `…` + Tooltip 全称。〔覆盖 US-16, US-17, US-30〕
  - **怎么验**：Storybook 的 empty / loading / error / long-text stories 逐个 `play()`；chrome-devtools 在 390 宽度截空态与长文本；Tooltip 用 hover 验证全称。
- **AC-UI-6** V2 密度与细节：表格行高 50px、表头 30px、汇总数字 24px、弹窗 10px 圆角、segmented active 用 info 下划线、状态轨 3px、breaker 时间线 5×18×4px；与高保真图逐项一致。〔覆盖 US-15, US-22, US-31〕
  - **怎么验**：组件测试断言关键尺寸/类名；chrome-devtools 用取色/量距对照 `upstreams-v2-page.png` 与 `upstreams-v2-edit.png`；不硬编码 hex，全部走 token。
- **AC-UI-7** 可访问性与主题：键盘可达、aria-label、焦点陷阱/归还、状态不只靠颜色、`prefers-reduced-motion`；亮暗两套 token 不漂移，`pnpm tokens:check` 通过。〔覆盖 US-29, US-31, US-32〕
  - **怎么验**：Storybook addon-a11y + 键盘走查清单；`pnpm tokens:check`；亮/暗各跑一次 axe 抽查，正文对比度 ≥4.5:1。

## 测试决策

### 接缝

- **① 纯函数（node）**：复合状态映射、headers 校验、Dashboard breaker 计数、`safeMessage` 边界。先例：`apps/web/src/pages/upstreams/upstream-list/compute.test.ts`、`packages/shared/src/authz.test.ts`。好测试只断言输入 → 输出，不 mock React。
- **② 组件 / 页面（Storybook play + addon-a11y）**：HeadersEditor 三态与错误、上游列表 / 卡片、详情抽屉、StatusDot 五态、viewer 只读。先例：`apps/web/src/components/basics/TextInput/TextInput.stories.tsx`、`apps/web/src/pages/keys/key-list/KeysPanel.stories.tsx`。好测试走用户操作与可访问名称，不查 className。
- **③ 服务层（无 HTTP）**：健康状态迁移、已存 headers 复用、origin guard、清除凭据语义、探活节奏 / 自动软下线、`lastError` 脱敏。先例：`apps/api/test/breaker-service.test.ts`、`apps/api/test/governance-services.test.ts`。好测试用 fake client / 假时钟，不碰真实网络。
- **④ 路由与契约（真实 AppModule + Postgres + OpenAPI）**：`GET /api/upstreams` 字段、`POST /api/upstreams/test`、400/403/502、viewer 403、`/openapi.json` schema。先例：`apps/api/test/admin-api.test.ts`（含 `strict-upstream.ts`）、`apps/api/test/breaker-api.test.ts`、`apps/api/test/authz-api.test.ts`。好测试跑真实 HTTP 与真实库，断言外部契约。
- **⑤a e2e:bot（真实全栈）**：下面 BOT-1 到 BOT-10，在 `pnpm e2e:boot` 的栈上用 chrome-devtools 逐条执行。好测试从用户操作开始，检查页面文本 / DOM / 网络请求，不直接调内部函数。
- **AC-UI**：阶段 3 定稿后，用 chrome-devtools + storybook mcp 对照线框 / 高保真图逐条走查；它补的是功能测试证明不了的“长得对不对”。

### e2e:bot 用例

本节假设 `pnpm e2e:boot` 额外启动一个要求 `Authorization: Bearer e2e-token` 的 strict upstream，并在启动输出里打印 `STRICT_UPSTREAM_URL`；BOT 步骤里的 `<strict-url>` 用它。Owner 账号用 boot 输出的 bootstrap 凭据；viewer 用 `DEMO_MODE=1` 的 `test@example.com / test123456`。

- **BOT-1** 〔验证 AC-1, AC-8, AC-20〕
  - 前置：`pnpm e2e:boot` 已起；owner 登录；视口 1440×900。
  - 步骤：1. 进入「上游服务」→「新增上游」。2. 名称填 `strict-e2e`，地址填 `<strict-url>`。3. 在 headers 添加 `Authorization` = `Bearer e2e-token`。4. 点「测试连接」，确认成功。5. 点「注册并同步工具」。
  - 预期：出现“已注册 · 2 个工具”；列表行显示「健康」和「已配置」；打开抽屉看到 URL、最近探测、`hasHeaders=已配置`，页面源码不含 `e2e-token`。
  - 截图：保存后的列表行、抽屉详情各一张。
- **BOT-2** 〔验证 AC-2, AC-11〕
  - 前置：BOT-1 完成。
  - 步骤：1. 在 `strict-e2e` 行点「刷新工具」。2. 不填写任何 header。
  - 预期：出现“已刷新 · 2 个工具”；状态仍为「健康」；没有 401 / 鉴权错误。
  - 截图：刷新成功 toast 与列表行。
- **BOT-3** 〔验证 AC-3, AC-7〕
  - 前置：BOT-1 完成。
  - 步骤：1. 编辑 `strict-e2e`，确认默认是「保持不变」。2. 保存。3. 再次编辑，切到「替换」，重新填入同一个 header 并保存。4. 再次编辑，切到「清除」，在确认框点确认并保存。
  - 预期：保持 / 替换都成功；清除时出现“已清除凭据，连接未验证”的 warning；徽章变「未配置」；状态变为「降级」（strict upstream 拒绝无凭据请求）。
  - 截图：三态切换、清除确认框、清除后的行状态。
- **BOT-4** 〔验证 AC-4〕
  - 前置：BOT-1 完成，`strict-e2e` 仍有 headers。
  - 步骤：1. 编辑 `strict-e2e`，把 URL 主机从 `127.0.0.1` 改成 `localhost`（同端口，同服务）。2. 观察 headers 区域。3. 选择「替换」，填入同一 token，保存。
  - 预期：「保持不变」被禁用并提示“origin 已变化，请重填或清除”；选择替换后可保存；刷新工具仍成功。
  - 截图：origin 变化提示、保存成功后的列表行。
- **BOT-5** 〔验证 AC-7, AC-13〕
  - 前置：BOT-4 后 `strict-e2e` 仍有 headers。
  - 步骤：1. 编辑并选择「清除」。2. 在确认框确认。3. 保存。
  - 预期：出现 warning；`hasHeaders` 变 false；状态「降级」；抽屉里的 `lastError` 是可读的脱敏文案，不含 `Bearer`、`e2e-token` 或 IP。
  - 截图：清除后的抽屉错误区。
- **BOT-6** 〔验证 AC-9, AC-10, AC-11, AC-13〕
  - 前置：owner 登录；尚未保存新上游。
  - 步骤：1. 「新增上游」，名称 `strict-test`，地址 `<strict-url>`，填正确 token。2. 点「测试连接」。3. 把 token 改成错误值，再点「测试连接」。4. 不保存，返回列表。
  - 预期：第一次显示“2 个工具 · <耗时>”；第二次显示可读错误（401 / 上游不可达），且不含 token；列表中没有 `strict-test`（测试未保存）。
  - 截图：成功与失败两次测试结果。
- **BOT-7** 〔验证 AC-6, AC-21〕
  - 前置：owner 登录；新增上游表单打开。
  - 步骤：1. 添加 header `Accept` = `application/json`，观察行内错误。2. 再添加 `Authorization` 与 `authorization` 两行，观察重复错误。3. 尝试保存。
  - 预期：`Accept` 行显示“该 header 由传输层管理”；重复 key 显示“header 名重复”；保存被阻止且焦点落到第一个错误行。
  - 截图：两类行内错误。
- **BOT-8** 〔验证 AC-12, AC-16, AC-18〕
  - 前置：BOT-1 的 `strict-e2e` 存在；owner 登录。
  - 步骤：1. 点行内「详情」。2. 检查抽屉字段与按钮。3. 点「测试连接」。4. 按 Esc 关闭抽屉。
  - 预期：抽屉显示 URL、状态、最近探测、凭据、breaker 状态 / 连续失败 / 阈值、最近错误；动作只有「测试连接」「编辑」；无「下线」；Esc 关闭后焦点回到「详情」按钮；Dashboard 的“熔断上游”数字与 breaker 页 open 数一致。
  - 截图：抽屉全景、Dashboard 熔断卡片。
- **BOT-9** 〔验证 AC-19, AC-23〕
  - 前置：`DEMO_MODE=1` 的 e2e 栈；退出 owner，用 `test@example.com / test123456` 登录。
  - 步骤：1. 进入「上游服务」。2. 打开任一行抽屉。3. 检查页面与抽屉的操作。
  - 预期：能看到列表、复合状态和抽屉详情；没有「新增上游」「编辑」「测试连接」「下线」；直接写接口返回 403（由后台测试覆盖，本 BOT 只查 UI）。
  - 截图：viewer 的上游页与抽屉。
- **BOT-10** 〔验证 AC-14, AC-17〕
  - 前置：owner 登录；上游页打开；`strict-e2e` 状态为「健康」。
  - 步骤：1. 记下「最近探测」时间。2. 等待约 35 秒，不手动刷新。3. 再记一次时间。
  - 预期：页面自动发出新的 `/api/upstreams` 请求；「最近探测」时间更新；状态保持「健康」。
  - 截图：等待前后的「最近探测」。

### 主流程回归

这次改动会影响上游页、Dashboard 和工具目录的读模型，因为它们共用 `useUpstreams`；同时 Dashboard 的“熔断上游”从 `lastStatus=down` 改为 breaker open，现有断言可能失效。

- 需要跑 `pnpm e2e:regression`。
- 现有回归里如果断言了种子 mock 上游的 `lastStatus=unknown` / “未探测”，改成稳定断言（存在、名称、数量）或按真实探活结果断言；如果断言了“熔断上游 = down 数”，改为 breaker open 数。
- 不新增专用回归用例；现有的页面加载与导航回归覆盖上游页 / Dashboard 的读路径。BOT-1 到 BOT-10 覆盖本需求的新流程。

## 实现决策

**数据与契约**

- 不做 migration：`upstreams.last_status` / `last_error` / `last_checked_at` / `headers_enc` 已存在。
- `GET /api/upstreams` 响应新增 `lastError` / `lastCheckedAt`；`lastStatus` 收成 `unknown | up | down` 联合类型；`hasHeaders` 已存在，前端类型补齐。OpenAPI 增加响应 DTO，路由测试断言 `/openapi.json`。
- 新增 `POST /api/upstreams/test`：body `{ name?, url, headers? }`，返回 `{ ok, tools, latencyMs }`；`upstreams:write`；不写快照 / `change_log`；同名且 URL 完全相同时才更新上游健康（origin 相同只是“复用已存 headers”的条件）。
- `POST /api/upstreams`：
  - `headers` 省略且 origin 未变：解密已存 headers，用它拉 `tools/list`。
  - `headers` 省略且 origin 变化且已存 headers：400，提示重填或清除。
  - `headers: {}`：用无 headers 拉 `tools/list`；失败也保存 `headers_enc = null`，返回 warning，健康标 `down`，保留旧快照。
  - `headers` 有值：用新 headers 拉 `tools/list`；失败则 4xx/5xx 且不写库。
  - 成功：置 `lastStatus=up`、清空 `lastError`、更新 `lastCheckedAt`；失败：不改变已有上游健康。
  - `change_log` 只记录 `hasHeaders` 前后值，不记录任何 header 值。
- `lastError` 在写入前过 `safeMessage` 并截 300 字；原始错误只写服务端日志 / 审计。
- `@app/shared` 新增 reserved headers 名单与 header 校验纯函数；API Zod schema 与前端表单共用同一份，避免两端漂移。

**健康探活**

- `UpstreamManagerService` 扩展探活：`unknown` / `down` 每 30 秒、`up` 每 5 分钟；跳过 `enabled=false`；用一个 in-flight 标记防止重叠。
- 探活先用 `client.ping()`；如果上游返回 method-not-found，回退 `tools.list()`；超时 / 连接失败视为失败。
- 成功：`lastStatus=up`、清空 `lastError`、更新 `lastCheckedAt`；失败：`lastStatus=down`、写入 `safeMessage`、更新 `lastCheckedAt`，并沿用现有退避与连续 5 次自动软下线。
- 注册成功 / 测试连接（同名同 URL）也走同一状态写入；工具调用不再写健康字段，只更新 breaker 和审计。

**复合状态**

- Business 层的纯函数，输入 `enabled`、`lastStatus`、`breaker.state`，输出 `offline | breaker | degraded | unknown | healthy`：

```ts
if (!enabled) return "offline";
if (breaker === "open") return "breaker";
if (breaker === "half-open" || lastStatus === "down") return "degraded";
if (lastStatus === "unknown") return "unknown";
return "healthy";
```

- `StatusDot` 新增 `unknown` 状态：灰点 + “未探测”；`DESIGN.md` 同步组件清单。
- Dashboard 的“熔断上游”改用 `useBreakerState()`，只数 `state === "open"`；`useUpstreams` 不再被当作 breaker 信号。

**前端**

- `useUpstreams` 与 `useBreakerState` 都加 `refetchInterval: 30_000`；测试 / 刷新 / 编辑 mutation 成功后立即 invalidate 上游、工具、健康、breaker、变更记录、统计。
- 上游模块并行查询上游、工具、breaker 三个数据源，按 upstream 名合并；breaker 查询失败时只降级复合状态显示，不阻塞列表。
- 新增 Business 层 `HeadersEditor`：行式 key/value、添加 / 删除、密码遮罩、显示 / 隐藏、reserved / 重复 / 非法字符行内错误、空态说明；编辑态支持“保持不变 / 替换 / 清除”，origin 变化时禁用“保持不变”。
- 表单状态包含 `headersMode: "keep" | "replace" | "clear"`；创建态按 `replace` 处理；清除时弹二次确认。表单内放“测试连接”按钮（不进 FormModal 的提交 footer，避免改提交语义），结果显示工具数与耗时或安全错误。
- 上游列表：状态列用复合状态；加“凭据”徽章（已配置 / 未配置）；“最近探测”用小字；行操作把“测试并刷新”改名为“刷新工具”，新增“详情”按钮；下线 / 恢复仍走行操作与确认弹窗。
- 详情抽屉复用 `SidePanelDetail`：显示 URL、传输、数据等级、复合状态、`lastCheckedAt`、`lastError`、`hasHeaders`、breaker 状态 / 连续失败 / 阈值；动作只有“测试连接”“编辑”。
- 移动端卡片显示复合状态与凭据徽章；抽屉全屏；不新增横向滚动。

**测试设施**

- `pnpm e2e:boot` 额外启动 strict upstream（要求 `Authorization: Bearer e2e-token`，暴露 2 个工具），启动输出打印 `STRICT_UPSTREAM_URL`，供 BOT-1..10 使用。
- 现有 `startStrictUpstream` 测试夹具复用；路由测试覆盖 headers 复用、origin guard、清除语义、测试接口。
- `pnpm test:all` 通过；BOT-1..10 在 e2e:bot 逐条执行；AC-UI 在阶段 3 定稿后回补并走查。

**文档**

- `CONTEXT.md`：把“上游健康度分档 = 健康 / 降级 / 熔断”改成三轴 + 复合状态的定义，并明确“已下线不算降级、熔断是运行态、探活结果不是熔断”。
- `backend-architecture.md`：补官方 SDK 上游客户端（`Client` + `StreamableHTTPClientTransport`、headers 注入、SSRF、session 重建）与健康探活 / `lastError` 的说明。
- `DESIGN.md`：组件清单加 `HeadersEditor`（Business）与 `StatusDot unknown`；设计 token 不变。
- `docs/usage.md`：修正“当前管理台的 Upstreams 表单还没有 headers 输入框”这句；补一句控制台已支持 headers 与测试连接。

## 涉及层与路径

- **路径 B**：新增 Business 层 `HeadersEditor`，并给 `StatusDot` 增加 `unknown` 状态；不是路径 C 的“只改老页面、无新组件”。因此阶段 3 要跑 `product-wireframe`（上游页的信息结构 + 三态编辑器 + 抽屉）与 `design-system`（只更新变动部分），定稿后补 `AC-UI`；阶段 4 的 Engineer 要调 `storybook-ui`、`backend-slice`、`page-integration`。
- **涉及层**：
  - 跨端契约：`@app/shared` 的 reserved headers 名单与校验纯函数。
  - 后端：`schemas`（headers / test DTO、校验）、`services`（上游管理 / 健康探活、注册与测试语义）、`routes`（admin 控制器、test 接口、Swagger 响应）、`repositories`（状态字段读写；无表结构变更）。
  - 前端：Basics（`StatusDot unknown`）、Business（`HeadersEditor`、复合状态/抽屉内容）、Pages/Modules（上游页、表单、抽屉、轮询）、API 层（类型、query hooks、test mutation）。
  - 文档：`CONTEXT.md` / `backend-architecture.md` / `DESIGN.md` / `usage.md`。
- **设计产物**：Phase 2 方案 A 线框（S1–S6）与 Phase 3 **V2 · Signal Grid** 高保真图已定稿；`DESIGN.md` 已更新 §7（`HeadersEditor`、`UpstreamDetailDrawer`、`CredentialsBadge`、`StatusDot unknown`、`Tag.signal`、`Table row-signal`）。产物导出到 `design-refs/`：`wireframe-s1..s6.png`、`hifi-v2-page.png`、`hifi-v2-edit.png`、`design-v2-signal-grid.md`。`AC-UI-1..7` 已回补。

### 工单

**批次 1：后端契约与健康语义**

- Goal：让 API 支持 headers 生命周期、测试连接、健康探活与脱敏错误；补齐共享校验。
- 输入：本 spec；现有 `strict-upstream.ts` 测试夹具；无需设计产物。
- 验收标准：AC-1、AC-2、AC-3、AC-4、AC-6、AC-7、AC-8、AC-9、AC-10、AC-14、AC-15、AC-20、AC-21、AC-22 的后台测试部分通过；`pnpm --filter @app/api test`、typecheck、build 通过。
- 交接物：稳定的 API 契约与 DTO、`@app/shared` reserved 名单/校验函数、strict upstream 测试夹具、e2e:boot 的 strict upstream 启动能力。

**批次 2：组件与故事**

- Goal：先做 `StatusDot unknown`、`HeadersEditor`、复合状态与抽屉的业务组件，并配 story / a11y。
- 输入：`design-refs/wireframe-s1..s6.png`（信息结构）、`design-refs/hifi-v2-page.png` 与 `design-refs/hifi-v2-edit.png`（V2 亮/暗视觉）、`design-refs/design-v2-signal-grid.md`（token/组件增量）、`DESIGN.md` §7；没有设计产物时不得开始本批。
- 验收标准：AC-5、AC-12（组件部分）、AC-13（组件部分）、AC-18（组件部分）、AC-19 通过；`pnpm test:stories` 与 a11y 通过；AC-UI 待阶段 3 定稿后回补。
- 交接物：可复用的 `HeadersEditor`、复合状态展示、抽屉内容组件与 stories；组件 props 契约。

**批次 3：页面拼装与对接**

- Goal：把组件拼成上游页，接上三个查询与 test mutation，跑通 BOT 与还原度验收。
- 输入：批次 1 的 API、批次 2 的组件、`design-refs/`（线框 s1..s6 + V2 高保真图 + 设计增量）。
- 验收标准：AC-11、AC-13（页面部分）、AC-17、AC-18（页面部分）、AC-23、BOT-1..BOT-10、AC-UI-1..n 通过；`pnpm test:all` 通过；`pnpm e2e:regression` 通过。
- 交接物：完整上游页、开发完成报告（含 BOT 结果与 AC-UI 走查结论）、文档更新。

## 不在范围内

- Agent Connect 完整闭环（选工具 → 建最小权限角色 → 签发 Key → 生成 `.mcp.json` / Inspector 片段）。
- 常驻 mock 服务与 seed/demo 清理（stage 的 mock 上游会先变 `down` / 已下线，这是真实状态；下一个 spec 处理）。
- 监听或定期刷新上游 `tools/list_changed`。
- production 首次发布、TLS、旧数据迁移、回滚演练。
- OAuth 上游、动态客户端注册、按用户 token。
- 数据库 migration（本次字段已存在）。
- 单独的凭据删除接口（`DELETE /api/upstreams/:name/headers`）；本次采用“清除时保存但不验证”。
- 测试连接的审计事件；它不改变配置，只记录服务端日志。
- 新的 ADR（健康三轴写进 `CONTEXT.md` 与 spec；如果以后有人问“为什么健康不等于熔断”，再补 ADR）。

## 补充说明

- **stage 的 mock 上游会变差**：新探活会每 30 秒探测 `unknown` 的 crm / wiki / finance；它们指向容器内不可达的 `127.0.0.1:8788`，连续 5 次失败后会自动软下线。这是真实状态，不是本 spec 的回归；demo 清理 spec 会用常驻 mock 修复。
- **探活与测试的区分**：探活是 `ping`（method-not-found 回退 `tools/list`），每 30 秒 / 5 分钟；测试连接始终是 `tools/list`，因为它要验证工具目录，且不写快照。
- **自动软下线**：沿用现有连续 5 次失败后 `enabled=false`；恢复走行内“重新启用”，它会重新连接并刷新快照。探活跳过已下线上游，避免重复计数。
- **breaker 是进程内状态**：API 重启后 breaker 回到 closed；复合状态可能短暂显示“健康”，直到下一次失败或探活。这是单实例前提的一部分，不在本次改变。
- **`lastError` 是展示字段**：入库前 `safeMessage`、截 300 字；原始错误只进日志 / 审计。`lastCheckedAt` 是最后一次探活 / 测试 / 注册成功的时间，不是每次工具调用时间。
- **30 秒轮询的影响**：`useUpstreams` 被 Dashboard、工具目录和上游页共用；轮询会让这些页面每 30 秒重新请求一次。单实例管理台可接受；如果以后页面变多，再收窄到上游页专用查询。
- **reserved headers 名单**：`accept` / `content-type` / `mcp-session-id` / `host`；名单放 `@app/shared`，以后新增由传输层管理的 header 时只改一处。
- **e2e strict upstream**：BOT-1..10 依赖 `pnpm e2e:boot` 启动的 strict upstream；它不在生产 compose 里，只存在于测试栈。实现时复用 `startStrictUpstream` 夹具，避免新增一套 mock 协议实现。
- **风险**：路径 B 多一个设计阶段；`StatusDot` 新增状态会改 Basics 和 `DESIGN.md`；30 秒轮询与探活会增加日志/请求量；现有回归里依赖 `lastStatus=unknown` 或“熔断 = down”的断言需要同步修正。
- **待定**：无。AC-UI-1..n 待阶段 3 线框 / 高保真定稿后回补。
