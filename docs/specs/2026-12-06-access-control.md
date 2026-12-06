# 访问控制与演示账号 · spec

- 状态：Draft，待 owner review
- 日期：2026-12-06
- 需求来源：2026-12-06 grilling（用户提出「任何登录用户都能改数据」「Key 的权限是什么」「我绑定的工具别人会不会看到」三个疑问）
- 相关：[重写 spec](./2026-12-05-mcp-gateway-rebuild.md) · [ADR 0003](../adr/0003-backend-runtime.md) · [ADR 0004](../adr/0004-no-cloudflare.md)
- 术语：沿用 [CONTEXT.md](../../CONTEXT.md)；控制面角色叫 `adminRole`（owner / admin / viewer），数据面角色叫 `toolRole`（intern / support / admin / restricted / 自定义）。

## 问题陈述

这个网关已经能登录、接上游、调工具，但权限只写在界面上，没有真正执行：

- **任何登录用户都能改数据。** 所有 `/api/*` 只挂了登录校验，没有角色校验。viewer 也能注册/下线上游、覆写工具、改 RBAC 规则、改设置、手动备份、签发 Key。
- **Key 的权限没有边界。** 任何登录用户都能给自己签一个 `toolRole=admin` 的 Key，拿到全部工具；`revoke` / `rotate` 只按 id 操作，不校验归属，任何登录用户能吊销/轮换别人的 Key。
- **没有用户管理。** 只有 seed 出来的账号，owner 不能邀请同事、改角色、停用用户；想给别人看项目，只能把主账号给出去。
- **演示账号不安全。** seed 里的 `restricted@example.com` 是固定密码，而且因为没做权限校验，它现在能改所有东西。
- **角色变更不即时。** 角色写在 JWT 里，改角色后最多 2 小时才生效；停用用户也不能立即断掉 Key。

用户想要的产品形态是：**单租户的 MCP 工具治理网关** —— 全公司一套共享工具目录，控制面分 owner / admin / viewer，数据面用 Key + toolRole，两条线分离；对外能拿出一个只读演示账号，不担心别人改坏数据。

## 解决方案

把「界面上的角色」变成「服务端执行的权限」，并把控制面和数据面的身份彻底分开：

- **控制面三角色。** owner 管人 + 策略（用户、角色、RBAC、设置、备份）；admin 管运行（上游、工具、Key、审计），策略页只读；viewer 全站 10 页只读，不能自签 Key。
- **一份授权矩阵。** 放在共享契约包，后端 Guard 和前端导航共用，避免两边各写一套、逐渐漂移。
- **数据面 Key。** Key 绑定一个用户和一个 toolRole；owner/admin 签发；admin 不能授予 `admin` toolRole；吊销/轮换校验归属；admin 能看全部 Key，但 owner 的 Key 只读。
- **用户管理。** 新增「用户」页：owner 按邮箱邀请、改角色、停用/启用；admin 只读用户列表（用于签 Key）；最后一个 owner 不能被降级或停用；服务账号只能持 Key、不能登录。
- **即时生效。** 每次请求从数据库读当前用户和角色，不信 JWT 里的旧角色；停用用户立即断掉其所有 Key。
- **演示账号。** `DEMO_MODE=true` 时 seed `test@example.com / test123456`，viewer 角色、只读工具角色，登录页直接展示；生产默认关闭。
- **共享目录不变。** 仍是单租户共享工具目录；新工具默认 deny，owner 在权限矩阵里授权后才出现在 `tools/list`。私有工具/多租户不在本次范围。

## 用户故事

### 控制面角色

- **US-1** 作为 owner，我想要在控制台拥有全部权限，以便管理整个网关和团队。
- **US-2** 作为 admin，我想要管理上游、工具、Key 和审计，但不能改用户、角色、RBAC、设置和备份，以便日常运维不越权。
- **US-3** 作为 viewer，我想要以只读方式查看全部 10 个控制台页面，以便审计或演示；任何写操作都不可用。
- **US-4** 作为 viewer，我想要在直接访问只读页面时看到数据，在尝试无权限操作时看到明确的「无权限」提示，而不是白屏或静默失败。

### 用户与角色管理

- **US-5** 作为 owner，我想要按邮箱邀请新用户，设置控制面角色和默认数据面角色，以便团队能登录；受邀用户用邮箱验证码登录，不需要初始密码。
- **US-6** 作为 owner，我想要修改用户角色、停用/启用用户，以便人员变动时权限跟着变；最后一个 owner 不能被降级或停用。
- **US-7** 作为 admin，我想要只读查看用户列表，以便给用户签发 Key，但不能邀请、改角色或停用用户。
- **US-8** 作为 owner，我想要创建和删除自定义角色，并编辑内置角色的规则；内置角色不可删除。
- **US-9** 作为 owner，我想要编辑 RBAC 规则、预览影响面、回滚；admin 只能只读查看，viewer 看不到写操作。
- **US-10** 作为 owner，我想要修改系统设置和手动备份；admin 只读，viewer 不可写。
- **US-11** 作为任意登录用户，我希望角色变更或停用立即生效，不需要等 JWT 过期或重新登录。
- **US-12** 作为 owner，我想要创建服务账号（不能登录、只能持有 Key），以便共享 Key 绑定到非个人身份，审计仍可追溯。
- **US-13** 作为 owner/admin，我希望用户、角色、Key、设置、备份的每次写操作都留下变更记录，以便事后追责。

### 数据面 Key

- **US-14** 作为 owner/admin，我想要为某个用户签发一个绑定该用户和单个 toolRole 的 Key，明文只显示一次，以便 Agent 安全接入。
- **US-15** 作为 owner，我想要授予任意 toolRole（含 admin）；作为 admin，我只能授予非 admin 的 toolRole，以便控制全权 Key 的发放。
- **US-16** 作为 admin，我想要看到全部 Key（包括其他用户和 viewer 的 Key），但 owner 的 Key 对我只读，以便运维排障又不能锁死所有者。
- **US-17** 作为 viewer，我不能自己签发 Key；如果管理员给我签了一个只读 Key，我可以撤销它，但不能轮换或签发。
- **US-18** 作为 owner/admin，我想要在吊销/轮换 Key 时校验归属，不能操作不属于自己权限范围的 Key，以便修复 IDOR。
- **US-19** 作为 owner/admin，我想要在停用用户时立即让其所有 Key 失效，以便离职或泄漏时快速止损。
- **US-20** 作为 Agent 调用方，我希望 `tools/list` 和 `tools/call` 都只按 Key 的 toolRole 判定，不受用户 adminRole 影响，以便控制面和数据面彻底分离。
- **US-21** 作为 owner，我希望新注册的上游工具默认对所有角色不可见，必须显式授权后才出现在 `tools/list`，以便治理链默认拒绝。
- **US-22** 作为审计员，我希望每次 MCP 调用都记录 keyId、userId、userName、toolRole；共享 Key 绑定服务账号时也能追溯到账号。
- **US-23** 作为 viewer，我希望在 Key 页只看到自己的 Key，上游 URL/请求头等敏感字段按角色脱敏。

### 演示账号

- **US-24** 作为项目 owner，我想要在登录页展示一个只读演示账号（test@example.com / test123456），以便把项目给外部的人看。
- **US-25** 作为演示访客，我用该账号登录后能看到全部 10 个页面，但任何写操作都被隐藏/拒绝，也不能改密码或签 Key。
- **US-26** 作为运维，我想要用 `DEMO_MODE` 控制演示账号是否 seed、登录页是否展示，以便生产环境默认不留后门。

### 安全与兼容

- **US-27** 作为系统，未登录访问 `/api/*` 返回 401，已登录但无权限返回 403，错误形状与现有 `ApiError` 一致。
- **US-28** 作为系统，API Key 不能访问 `/api/*`，JWT 不能访问 `/mcp`，两条通道继续隔离。
- **US-29** 作为开发者，我希望授权矩阵只有一份（共享契约包），后端 Guard 和前端导航都用它，避免两端漂移。
- **US-30** 作为现有用户，我希望这次改造不破坏已有登录、工具调用、审计、报表等主流程。

## 验收标准

### 控制面权限矩阵

- **AC-1** 每个 `/api/*` 端点按能力矩阵返回：未登录 401；viewer 的写请求 403；admin 的 owner-only 写请求 403；owner 全部通过；读请求按设计 200。〔覆盖 US-1, US-2, US-3, US-27〕
  - **怎么验**：后台测试用 owner / admin / viewer 三个真实登录态跑数据驱动矩阵；真实页面 BOT-1 验证 viewer 页面无写按钮且直接请求返回 403。
- **AC-2** admin 可以注册/下线上游、覆写工具、签发/吊销/轮换非 owner 的 Key；不能改用户、角色、RBAC、设置、备份；被拒请求返回 403 且不产生副作用。〔覆盖 US-2, US-9, US-10〕
  - **怎么验**：后台测试逐端点断言 200/403，并查数据库/变更记录确认被拒请求没写入；组件测试渲染 admin 的 Permissions / 设置 / 备份只读态；真实页面 BOT-2 在 admin 控制台核对。
- **AC-3** viewer 能读取 10 个页面的数据；所有写端点 403；UI 不渲染写按钮；直接访问只读页正常，访问无权限操作显示「无权限」。〔覆盖 US-3, US-4〕
  - **怎么验**：后台测试 GET 200 / 写 403；组件测试渲染 viewer 的 PageShell 与各页操作区；真实页面 BOT-1 实操。

### 用户与角色管理

- **AC-4** owner 邀请用户：创建 active 用户，列表可查；该用户用邮箱验证码能登录；重复邮箱 409；非法角色 400；服务账号不能被密码/验证码登录。〔覆盖 US-5, US-12〕
  - **怎么验**：后台测试（真实 Postgres + 测试模式验证码）；真实页面 BOT-3 走一遍邀请和登录。
- **AC-5** owner 改角色/停用：PATCH 生效；停用后该用户登录被拒；最后一个 owner 不能被降级/停用；存在第二个 owner 时可以。〔覆盖 US-6, US-11〕
  - **怎么验**：服务层测试最后 owner 规则；后台测试真实请求；真实页面 BOT-3 验证角色即时生效。
- **AC-6** admin 只能 GET `/api/users`；POST/PATCH 403；viewer GET `/api/users` 403。〔覆盖 US-7〕
  - **怎么验**：后台测试三种角色的 200/403；真实页面 BOT-3 验证 admin 的 Users 页只读、viewer 看不到 Users 页。
- **AC-7** owner 可以创建/删除自定义角色；内置角色删除被拒；角色名重复 409；仍被 Key 引用的角色删除被拒。〔覆盖 US-8〕
  - **怎么验**：后台测试 + 服务层测试。
- **AC-8** RBAC 保存/预览/回滚 owner 可写；admin 写 403、读 200；viewer 写 403。〔覆盖 US-9〕
  - **怎么验**：后台测试 200/403；现有 RBAC 服务测试保持通过；真实页面 BOT-2 验证 admin 的 Permissions 只读态，BOT-6 验证 owner 保存规则。
- **AC-9** 设置 PUT 与备份 POST owner 200；admin 403；viewer 403；GET 按角色 200。〔覆盖 US-10〕
  - **怎么验**：后台测试；备份测试写到临时目录，避免污染 checkout；真实页面 BOT-2 验证 admin 的设置/备份只读态。
- **AC-10** 角色变更/停用后，同一 JWT 的下一个请求立即按新角色判定，不需要重新登录。〔覆盖 US-11〕
  - **怎么验**：后台测试：owner 登录 → 改该用户角色 → 同一 cookie 请求写端点 403；真实页面 BOT-3 刷新后按钮消失。
- **AC-11** 用户/角色/Key/设置/备份的写操作都写入变更记录（actor、target、before/after）。〔覆盖 US-13〕
  - **怎么验**：后台测试抽查每类写操作产生变更记录；现有 changes API 测试保持。
- **AC-12** 服务账号：owner 创建 type=service；不能登录；owner/admin 能给它签 Key；审计记录该账号。〔覆盖 US-12, US-22〕
  - **怎么验**：后台测试登录 401 + 签 Key + MCP 调用审计；服务层测试。

### Key 管理

- **AC-13** owner/admin 签发 Key：请求带 userId + toolRole；返回 raw 一次；列表无 hash；toolRole 不存在 400；userId 不存在 404；admin 给 admin toolRole 403；owner 可以。〔覆盖 US-14, US-15〕
  - **怎么验**：后台测试 + 服务层测试；真实页面 BOT-4 验证 owner/admin 签发 Key、admin 不能授予 admin toolRole。
- **AC-14** Key 可见性：owner 返回全部；admin 返回全部但 owner 的 Key 标记不可管理；viewer 只返回自己的；响应不含 keyHash。〔覆盖 US-16, US-23〕
  - **怎么验**：后台测试三种角色 + 断言无 keyHash；真实页面 BOT-4 验证 admin 的 Key 列表和 owner Key 只读。
- **AC-15** 吊销/轮换归属：admin 不能吊销/轮换 owner 的 Key（403）；admin 可以吊销/轮换 admin/viewer/service 的 Key；用户可撤销自己的 Key；viewer 轮换 403；不存在 404。〔覆盖 US-17, US-18〕
  - **怎么验**：后台测试 + 服务层测试；真实页面 BOT-4 验证 admin 吊销 owner Key 403、viewer 撤销自己的 Key。
- **AC-16** 停用用户后，该用户所有 Key 的 MCP 调用立即 401；重新启用后同一 Key 恢复可用（未被吊销时）。〔覆盖 US-19〕
  - **怎么验**：后台测试：签 Key → `tools/list` 成功 → owner 停用 → 同 Key 401；服务层测试缓存失效；真实页面 BOT-7。
- **AC-17** 数据面隔离：adminRole=owner 的用户用 toolRole=restricted 的 Key，`tools/list` 只返回 restricted 允许的工具；viewer 的只读 Key 只能调读工具；admin toolRole Key 返回全部。〔覆盖 US-20〕
  - **怎么验**：后台测试 / MCP 路由测试（复用现有 mcp 测试）；真实页面 BOT-5。
- **AC-18** 新工具默认 deny：admin 注册新上游后，restricted Key 的 `tools/list` 不含新工具；owner 加 allow 规则后出现；admin toolRole 因 `allow *` 立即可见。〔覆盖 US-21〕
  - **怎么验**：后台测试（真实 MCP 调用）+ 真实页面 BOT-6。
- **AC-19** 审计：每次 MCP 调用有 keyId、userId、userName、toolRole；服务账号 Key 的 userName 是服务账号邮箱。〔覆盖 US-22〕
  - **怎么验**：后台测试查审计表 / 审计 API；真实页面 BOT-5 调一次后看审计页。

### 演示账号

- **AC-20** `DEMO_MODE=true` 时 seed 创建 test@example.com / test123456（viewer + demo toolRole）；`DEMO_MODE=false` 时不创建；登录页的 demo 提示只在 true 时出现。〔覆盖 US-24, US-26〕
  - **怎么验**：服务层/配置测试（seed 两次 + 查用户）；组件测试 LoginPage；真实页面 BOT-1。
- **AC-21** demo/viewer 账号不能改密、不能签发 Key、不能写任何资源；服务端 403/412；UI 隐藏。〔覆盖 US-25〕
  - **怎么验**：后台测试 + 组件测试 + 真实页面 BOT-1。
- **AC-22** viewer 在 Key 页只看到自己的 Key；上游 URL/请求头按角色脱敏；审计参数保持脱敏。〔覆盖 US-23〕
  - **怎么验**：后台测试 viewer 响应 + 组件测试 + 真实页面 BOT-1 目视。

### 安全与兼容

- **AC-23** 错误语义：未登录 401，无权限 403，body 符合 `{ error, reason }` / `ApiError`；前端 401 跳登录、403 显示提示。〔覆盖 US-27〕
  - **怎么验**：后台测试 + 组件测试。
- **AC-24** 跨通道隔离：API Key 调 `/api/*` 401；JWT 调 `/mcp` 401；现有交叉用例继续通过。〔覆盖 US-28〕
  - **怎么验**：后台测试（已有交叉用例）。
- **AC-25** 授权矩阵单一来源：后端 Guard 和前端导航都调用共享契约包的 `can()`；纯函数测试覆盖角色 × 动作矩阵。〔覆盖 US-29〕
  - **怎么验**：纯函数测试 + 代码走查。
- **AC-26** 主流程回归：登录、Dashboard、工具目录、权限矩阵、Key、审计在 owner 下保持可用；`pnpm test:all` 全绿；`pnpm e2e:regression` 通过。〔覆盖 US-30〕
  - **怎么验**：后台测试 + Playwright 主流程回归。

### UI/UX 还原度验收（AC-UI）

> 视觉真源：**V1 · Glass Ledger**（暗色默认，亮色复用同一套 token）。信息结构真源：`design-refs/wireframe-s1-login.png`、`wireframe-s2-users.png`、`wireframe-s3-deactivate.png`、`wireframe-s4-readonly.png`、`wireframe-s5-states.png`、`wireframe-s6-roles.png`、`wireframe-mobile.png`；样式真源：`design-refs/hifi-v1-users.png`（暗）与 `hifi-v1-light.png`（亮）。手段固定为 Storybook MCP + chrome-devtools，结果写进开发完成报告。

- **AC-UI-1** Users 页信息结构：双区导航（运行 / 治理）、11 个入口、Users 激活；390px 用户列表 + 弹性详情、64px 行高、邮箱截断 + Tooltip；owner 显示「邀请用户」与行操作，admin 只读且无邀请，viewer 无 Users 入口；邀请用右侧 Drawer，发送后列表即时更新。〔覆盖 US-3, US-4, US-5, US-7〕
  - **怎么验**：组件测试检查 `UserDirectory` / `InviteUserDrawer` 的 owner/admin/readonly 三种渲染与 Drawer 开合；真实页面 BOT-3 走一遍 owner 邀请；chrome-devtools 对照 `hifi-v1-users.png` 与 `wireframe-s2-users.png` 逐项核对。
- **AC-UI-2** 角色 / 只读 badge：`RoleBadge` 的 owner/admin/viewer/readonly 四变体为 1px outline capsule；owner 白/墨、admin 次要色、viewer 置灰、readonly 用 `Tag.readonly` dashed；颜色只做辅助，文本同时出现；顶栏 UserChip、侧栏角色、列表与详情一致。〔覆盖 US-3, US-4, US-6〕
  - **怎么验**：组件测试检查四个变体的文本/边框/对比度；chrome-devtools 对照 `hifi-v1-users.png`（暗）与 `hifi-v1-light.png`（亮）核对。
- **AC-UI-3** 403 态：viewer 直访 `/users` 显示 `ForbiddenState`（图标 + 标题 + 解释 + 返回仪表盘），侧栏不出现 Users；错误色左线只在 403 使用，不污染普通错误条。〔覆盖 US-3, US-4〕
  - **怎么验**：组件测试检查 `ForbiddenState` 的 page/panel 两变体；真实页面 BOT-1 以 test 账号直访 `/users` 核对；chrome-devtools 对照 `wireframe-s4-readonly.png`。
- **AC-UI-4** 登录页 demo 卡：`DemoAccountCard` 显示 `test@example.com / test123456` 与「填入」；只在 `DEMO_MODE=true` 时出现；dashed 边框区别于正式登录卡；亮暗两套都可读。〔覆盖 US-24, US-25, US-26〕
  - **怎么验**：组件测试 `LoginPage` 的 demo-enabled / demo-disabled 两个 story；真实页面 BOT-1 核对卡片与一键填入；chrome-devtools 对照 `wireframe-s1-login.png`。
- **AC-UI-5** 空 / 加载 / 错误：搜索无结果显示 EmptyState（文案 + 清除筛选）；加载显示 Skeleton 行；失败显示 ErrorBanner + 重试，保留页面结构；三者都不出现白屏。〔覆盖 US-4, US-7〕
  - **怎么验**：组件测试 `UserDirectory` 的 empty / loading / error 三个 story；chrome-devtools 对照 `wireframe-s5-states.png`。
- **AC-UI-6** 主题与 token：V1 亮暗两套都走 §1 token；不硬编码 hex；正文对比度 ≥4.5:1；`pnpm tokens:check` 通过；角色/只读/403 在亮暗下都可辨。〔覆盖 US-3, US-4〕
  - **怎么验**：`pnpm tokens:check` + 组件测试的主题切换 story + chrome-devtools 亮暗两套截图抽查。
- **AC-UI-7** 响应式：1440 与 390/320 宽；双区 rail 在 `md` 以下折叠为 4 tab + 更多；邀请 Drawer 在窄屏全屏化；列表转卡片；无横向滚动；长邮箱不撑破布局。〔覆盖 US-23〕
  - **怎么验**：Storybook `PageShell` / `UserDirectory` 的 responsive story；chrome-devtools 两档宽度实测 `scrollWidth === viewport width`；对照 `wireframe-mobile.png`。
- **AC-UI-8** 可访问性：键盘可达、aria-label、Drawer 焦点陷阱与 Esc、状态不只靠颜色、`prefers-reduced-motion`；角色/只读文本被读屏朗读。〔覆盖 US-4, US-6〕
  - **怎么验**：Storybook addon-a11y + 键盘走查清单（Tab / Esc / 焦点归还）+ chrome-devtools 抽查。
- **AC-UI-9** 范围一致性：11 个入口、双区导航；admin 治理区只读；viewer 无 Users；demo 卡只在 DEMO_MODE；没有引入多租户或第二套视觉系统；不改治理链与既有 10 页的信息结构。〔覆盖 US-1, US-2, US-3, US-26〕
  - **怎么验**：chrome-devtools 走查 Users / Permissions / Keys / 登录页 + 代码走查 `can()` 与导航过滤；对照 `wireframe-s4-readonly.png` 与 `wireframe-s6-roles.png`。

## 测试决策

### 接缝

沿用项目现有五层，不引入新框架。每条 AC 用哪种测试写在 AC 的「怎么验」里，这里只定接缝和先例。

- **① 纯函数**：共享契约包的 `can(role, action)`、`canGrantToolRole(actorRole, targetToolRole)` 矩阵。
  - 先例：`apps/api/src/auth/rbac-core.test.ts`（纯规则函数，node 环境）。
  - 好测试：只断言角色 × 动作的布尔结果和 Key 授予规则，不测 Guard 内部实现。
- **② 组件测试**：Storybook `play()` + 真实浏览器，测角色化导航、操作显隐、Users 页、403 态、登录页 demo 卡。
  - 先例：`PageShell.stories.tsx`、`UserChip.stories.tsx` 的 play/a11y 断言。
  - 好测试：断言用户看得见/点得到的 DOM 状态和提示，不测组件内部 state。
- **③ 服务层**：Nest `TestingModule` + 假 repository，测用户邀请/改角色/停用/最后 owner、Key 签发/吊销/轮换/归属、缓存失效。
  - 先例：`apps/api/test/apikey-service.test.ts`、`apps/api/test/rbac-service.test.ts`。
  - 好测试：只断言 `ServiceResult` 和副作用调用，不起 HTTP server。
- **④ 路由 / 契约（主接缝）**：真实 `AppModule` + Supertest + 一次性 Postgres，跑三个真实角色的 401/403 矩阵、用户/角色/Key 端点、MCP 数据面。
  - 先例：`apps/api/test/test-app.ts`、`keys-api.test.ts`、`admin-api.test.ts`、`mcp-api.test.ts`。
  - 好测试：断言状态码、响应体、数据库/审计的最终状态；不 mock Guard。
- **⑤a e2e:bot**：`pnpm e2e:boot` 起真实本地栈，chrome-devtools 逐条执行下方 BOT-1～BOT-7。
- **⑤b 主流程回归**：`pnpm e2e:regression`，Playwright 跑现有主流程。

### e2e:bot 用例

- **BOT-1** 〔验证 AC-1, AC-3, AC-20, AC-21, AC-22〕
  - 前置：`pnpm e2e:boot` 起的真实栈，`DEMO_MODE=true`，seed 已创建 test@example.com；浏览器视口 1280×800；未登录。
  - 步骤：1. 打开登录页，确认 demo 卡片显示 test@example.com / test123456；2. 点「填入」并登录；3. 依次打开 10 个导航页；4. 在 Dashboard / Tools / Permissions / Keys / Backups 页找写按钮；5. 用浏览器 console 或 curl 直接 POST `/api/upstreams`、POST `/api/keys`；6. 尝试修改密码。
  - 预期：登录成功；10 页均可打开；所有写按钮隐藏或禁用；直接请求返回 403；改密返回 403/412；Key 页只有自己的 Key（空态）；无白屏。
  - 截图：登录页 demo 卡、Dashboard 只读态、直接请求 403。
- **BOT-2** 〔验证 AC-2, AC-8, AC-9〕
  - 前置：owner 已邀请 `admin@example.com` 为 admin（或测试 setup 已创建）；以 admin 登录；栈已起。
  - 步骤：1. 打开 Permissions 页，确认规则/角色只读；2. 打开设置/备份，确认只读；3. 在 Upstreams 注册一个 mock 上游；4. 在 Tools 覆写一个工具；5. 在 Keys 给 viewer 签一个 restricted Key；6. 直接 PUT `/api/roles/:name/rules` 和 PUT `/api/settings/:key`。
  - 预期：上游注册、工具覆写、Key 签发成功；Permissions/设置/备份无写按钮；直接 PUT 返回 403；变更记录里有 admin 的操作。
  - 截图：admin 的 Permissions 只读态、上游注册成功、403 响应。
- **BOT-3** 〔验证 AC-4, AC-5, AC-6, AC-10〕
  - 前置：owner 登录；邮件验证码在测试模式下直接返回 devCode；栈已起。
  - 步骤：1. 打开 Users 页，邀请 `viewer2@example.com`，角色 viewer；2. 退出，用该邮箱验证码登录，确认只读；3. 重新登录 owner，邀请 `admin2@example.com` 为 admin；4. 用 admin2 登录，尝试改 RBAC；5. owner 把 admin2 降为 viewer；6. admin2 不重新登录，直接 POST `/api/upstreams`；7. 刷新页面看导航和按钮。
  - 预期：邀请成功；验证码登录成功；admin2 改 RBAC 403；降级后同一 JWT 的写请求 403；刷新后 admin 专属页面/按钮消失。
  - 截图：Users 页、邀请成功、admin2 403、降级后只读。
- **BOT-4** 〔验证 AC-13, AC-14, AC-15〕
  - 前置：owner、admin2、viewer2 三个账号；至少一个 owner Key、一个 admin Key、一个 viewer Key；栈已起。
  - 步骤：1. owner 登录 Keys 页，给 admin2 签一个 `support` Key；2. admin2 登录，Keys 页看到全部 Key，尝试吊销 owner 的 Key；3. admin2 给 viewer2 签一个 `restricted` Key；4. viewer2 登录 Keys 页，确认只看到自己的 Key，尝试签发/轮换；5. viewer2 撤销自己的 Key。
  - 预期：owner 签发成功；admin2 吊销 owner Key 403；admin2 给 viewer 签 Key 成功；viewer 只看到自己的 Key；viewer 签发/轮换 403；viewer 撤销自己的 Key 成功。
  - 截图：admin 的 Key 列表（owner Key 只读）、403、viewer 的 Key 页。
- **BOT-5** 〔验证 AC-17, AC-19〕
  - 前置：三个 Key：owner 的 admin toolRole Key、restricted toolRole Key、viewer 的只读 Key；mock 上游已 seed；栈已起。
  - 步骤：1. 用 admin toolRole Key POST `/mcp` initialize + `tools/list`；2. 用 restricted Key `tools/list`；3. 用 viewer Key `tools/list`；4. 用 restricted Key 调一个未授权工具；5. 打开审计页查看这几条调用。
  - 预期：admin Key 看到全部工具；restricted Key 只看到 `crm__customer.*`；viewer Key 只看到读工具；未授权调用返回 `FORBIDDEN`；审计记录 keyId / userId / userName / toolRole。
  - 截图：三个 `tools/list` 结果、FORBIDDEN、审计详情。
- **BOT-6** 〔验证 AC-18〕
  - 前置：admin 登录；mock 上游 `newup`；restricted Key；栈已起。
  - 步骤：1. admin 注册 `newup` 上游（带 `read.echo` 工具）；2. 用 restricted Key `tools/list`；3. owner 登录 Permissions 页，给 restricted 角色加 `newup__*` allow 规则；4. 再用 restricted Key `tools/list`；5. 用 admin toolRole Key `tools/list`。
  - 预期：注册后 restricted Key 看不到 `newup__read.echo`；owner 授权后出现；admin toolRole Key 因 `allow *` 立即可见。
  - 截图：注册前后 `tools/list`、权限矩阵保存、授权后 `tools/list`。
- **BOT-7** 〔验证 AC-16〕
  - 前置：restricted 用户与其 Key；`tools/list` 先用该 Key 成功一次；栈已起。
  - 步骤：1. owner 在 Users 页停用 restricted 用户；2. 不重新登录，直接用同一 Key `tools/list`；3. owner 重新启用该用户；4. 再用同一 Key `tools/list`。
  - 预期：停用后立即 401；重新启用后同一 Key 恢复可用（未被吊销时）；全程无缓存导致的旧权限。
  - 截图：停用前成功、停用后 401、启用后恢复。

### 主流程回归

- **影响**：会。登录/会话、所有 `/api/*` 的 Guard、前端 Shell/导航、Keys 页、Permissions 页、seed 都会被改动。
- **要不要补 e2e:regression**：要。现有主流程（登录 → Dashboard → 工具目录 → 权限矩阵 → Key → 审计）在 owner 下必须继续通过；不改治理链顺序，不改 `/mcp` 六步治理语义。
- **跑法**：`pnpm test:all` + `pnpm e2e:regression`；stage 上按同样流程用 chrome-devtools 再走一遍。

## 实现决策

1. **单源授权矩阵。** 共享契约包导出 `AdminRole`、`AdminAction`、`can(role, action)`、`canGrantToolRole(actorRole, targetToolRole)`，零运行时依赖。后端 `RolesGuard` 和前端导航/操作显隐都调用它；矩阵只写一份。
2. **Guard 顺序与角色新鲜度。** `JwtGuard` 校验 JWT 后从数据库加载当前用户；用户不存在或 `status !== active` 返回 401；把最新的 `adminRole` / `status` 挂到请求上。`RolesGuard` 读路由上的能力元数据并调用 `can()`。**授权不使用 JWT 里的旧角色**，所以改角色/停用立即生效。
3. **能力动作。** 定义一组细粒度动作，例如 `users:read`、`users:write`、`roles:write`、`rbac:write`、`settings:write`、`backups:write`、`upstreams:write`、`tools:write`、`keys:issue`、`keys:revoke`、`keys:rotate`、`audit:read`。owner 拥有全部；admin 拥有运行类 + 读；viewer 只有读。具体矩阵在共享契约包里以数据表形式存在，测试逐个断言。
4. **Schema 变更（加法）。** `users` 增加 `kind`（`human` / `service`，默认 `human`）与 `is_demo`（0/1，默认 0）。`api_keys` 已经绑定 `user_id` 和 `tool_role`，不加新列；admin 视图通过 join 用户邮箱展示。`roles` / `change_logs` 不改。migration 只做加法，不删列、不改名。
5. **用户管理 API。** `GET /api/users`（owner/admin）返回 id/email/adminRole/toolRole/kind/status/createdAt，不含密码哈希；`POST /api/users`（owner）按邮箱 + 控制面角色 + 默认 toolRole + kind 创建，重复邮箱 409，非法角色 400，不设初始密码，用户用邮箱验证码登录；`PATCH /api/users/:id`（owner）改角色/toolRole/状态；不做物理删除，停用代替。停用会清掉该用户所有 Key 的缓存。最后一个 active owner 不能被降级/停用。
6. **角色管理 API。** `GET /api/roles` 所有登录用户；`POST /api/roles` 与 `DELETE /api/roles/:name` 仅 owner；内置角色不可删；仍被 Key 引用的角色不可删。RBAC 规则的保存/预览/回滚仅 owner；admin/viewer 只读。
7. **Key 管理 API。** `POST /api/keys` 仅 owner/admin；参数含 `userId`（默认自己）、`name`、`toolRole`、`expiresInDays`；目标用户必须 active，toolRole 必须存在；admin 不能授予 `admin` toolRole，owner 可以；viewer 403。`GET /api/keys`：owner/admin 返回全部，viewer 只返回自己的；管理端视图带 `userEmail`、`userId`、`toolRole`、`canManage`，永不返回哈希。`revoke` / `rotate` 在服务层校验归属：owner 可操作任何 Key；admin 可操作非 owner 用户的 Key；viewer 只能撤销自己的 Key，不能轮换。
8. **Key 缓存失效。** 吊销、轮换、停用用户时同步清掉 `ApiKeyService` 的 hash→id 与 id→caller 缓存；MCP 的 `verify` 仍然每次检查用户状态。停用用户后，同一 Key 立即 401；重新启用且 Key 未吊销时恢复可用。
9. **演示模式。** 配置读取 `DEMO_MODE`（默认 false）。`GET /api/auth/demo` 公开返回 `{ enabled, email, password }`；只有 `DEMO_MODE=true` 才返回凭据，否则 `{ enabled: false }`。seed 在 `DEMO_MODE=true` 时创建 `test@example.com / test123456`：`adminRole=viewer`、`toolRole=demo`、`kind=human`、`is_demo=1`；demo 角色规则只 allow 读工具（`*__get_*`、`*__list_*`、`*__search`、`wiki__*`），deny 写/删/财务。demo 用户不能改密、不能签 Key。登录页拉 `/api/auth/demo`，enabled 时显示卡片和一键填入。
10. **viewer 脱敏。** viewer 的 `GET /api/upstreams` 不返回 URL / 请求头（或整段掩码）；Key 列表只返回自己的；审计参数继续走现有脱敏。admin/owner 返回完整视图。
11. **403 体验。** 前端封装 `ApiRequestError`：401 跳登录；403 显示统一「无权限」提示；直接访问无权限路由显示 `ForbiddenState`。所有写操作按钮由 `can()` 控制显隐/禁用；收到 403 时使 session 查询失效，刷新角色后再渲染。
12. **变更记录。** 用户邀请/改角色/停用、角色 CRUD、Key 签发/吊销/轮换、设置、备份都写 `change_logs`，带 actor、target、action、before/after；不在 service 里直接写 SQL，走现有变更记录服务。
13. **兼容与测试影响。** 现有 `keys-api.test.ts` 用 `restricted@example.com`（viewer）登录后签 Key，新规则下会 403；改成 owner/admin 登录，并保留 viewer 的 403 断言。`admin-api.test.ts` 已用 owner token，基本不动。`restricted@example.com` 继续作为数据面测试账号，不作为公开演示账号。测试用的 admin 账号由测试 setup 创建（或 owner 在 BOT 前置里邀请），不进入生产 seed。
14. **API 契约。** 401/403 继续用现有 `ApiError` 形状；403 的 `reason` 用 `forbidden`。`GET /api/keys` 的管理端视图新增 `userEmail` / `canManage`；`GET /api/users` 新增；`GET /api/auth/demo` 新增公开端点。OpenAPI 由 Zod DTO 派生，路由测试断言 `/openapi.json` 可用。
15. **迁移与回填。** 新增 `users.kind` / `users.is_demo` 后，现有用户回填 `human` / `0`；migration 走 `db:generate` + `db:migrate`，不手写 SQL，不用 `drizzle-kit push`。
16. **ADR。** 建议新开 `0005-access-control-roles.md`，记录「控制面 adminRole 与数据面 toolRole 分离、Key 绑定用户 + 单 toolRole」的决策；本 spec 落地后补。

## 涉及层与路径

- **路径**：**B（新增页面）**。理由：新增「用户」页，属于新页面/新模块；现有 basics/composites/business 组件基本能复用，`DESIGN.md` 只需要在出现新组件时更新变动部分。后端是权限与 Key 的既有层改造，不走 UI 设计。
- **涉及层**：
  - 跨端契约：`packages/shared` 的授权矩阵、角色/动作类型、Key 授予规则。
  - 后端：表定义（users 加 kind/is_demo）、repositories（用户/角色/Key 查询）、服务层（用户、角色、Key、认证）、路由层（users/roles/keys/admin/settings/backups/auth）、Zod DTO。
  - 前端：Users 页（新模块）、角色化 PageShell/导航、Permissions 只读态、Keys 作用域、登录页 demo 卡、403 态；对接层新增 users/demo 查询。
  - 测试：纯函数、服务层、路由/契约、Storybook、BOT、回归。
- **设计产物**：需要 `product-wireframe` 画 Users 页 + 角色化导航 + 403 态；`design-system` 只在新增组件（例如角色标签、ForbiddenState）时更新 `DESIGN.md` 的 components 清单。阶段 3 完成后回补 `AC-UI-n`（Users 页信息结构、角色化导航、403 态、登录页 demo 卡、亮暗两套、窄屏）。

### 工单

**批次 1：后端权限地基与安全修复**

- Goal：服务端强制三角色能力矩阵，修复 Key 提权 / IDOR / JWT 角色过期，交付用户 / 角色 / Key 管理 API 与迁移；所有后端 AC 绿。
- 输入：本 spec；现有认证、仓储、路由、表定义与五层测试先例；**本次无线框图与高保真图**（本批纯后端）。
- 验收标准：AC-1、AC-2、AC-4～AC-19、AC-23～AC-25；纯函数测试、服务层测试、路由 / 契约测试全绿。
- 交接物：强制执行的 API + 加法 migration + seed 变更 + 共享授权矩阵 + 更新后的后端测试 + OpenAPI 契约。

**批次 2：Users 页与角色化 UI**

- Goal：新增 Users 页（owner 写、admin 只读），角色化导航与操作显隐，Permissions 只读态，Keys 作用域，403 态，登录页 demo 卡（不含 seed）。
- 输入：`design-refs/wireframe-s1-login.png`、`wireframe-s2-users.png`、`wireframe-s3-deactivate.png`、`wireframe-s4-readonly.png`、`wireframe-s5-states.png`、`wireframe-s6-roles.png`、`wireframe-mobile.png`（信息结构）；`design-refs/hifi-v1-users.png`（暗）与 `hifi-v1-light.png`（亮，样式真源）；批次 1 的 OpenAPI / 契约；现有组件库与 stories。
- 验收标准：AC-3、AC-4、AC-5、AC-6、AC-7、AC-8、AC-9、AC-10、AC-13～AC-15、AC-20（UI 部分）、AC-21（UI 部分）、AC-22、AC-23，以及 AC-UI-1～AC-UI-9 的组件/Storybook 检查；组件测试全绿。BOT-1～BOT-7 的全栈执行留在批次 3。
- 交接物：Users 页 + 角色化 PageShell / 导航 + 只读态 + 403 态 + 登录 demo 卡 + 对接层 + stories + AC-UI 初查结论（逐条列出通过/未通过）。

**批次 3：演示账号与全栈验收**

- Goal：`DEMO_MODE` seed、登录页展示、全栈 BOT 与主流程回归，交付可演示版本。
- 输入：批次 1/2 的产物；`pnpm e2e:boot`；`DEMO_MODE=true` 的本地 / 演示环境。
- 验收标准：AC-20、AC-21、BOT-1～BOT-7；`pnpm test:all` + `pnpm e2e:regression` 全绿。
- 交接物：demo-ready 构建 + 开发完成报告（含 BOT 结果与还原度走查结论）+ 演示账号说明。

## 不在范围内

1. 多租户隔离、私有工具空间、用户级 ACL（用自定义角色替代）。
2. 第三方 SSO / OAuth / LDAP / SCIM、组织 / 团队管理。
3. 计费 / 订阅 / 用量账单。
4. 审计字段级权限（viewer 看脱敏数据即可）。
5. 服务账号的独立管理页、自助轮换、过期策略（v1 只做类型 + Key 绑定）。
6. 自动备份 cron、IM 告警、Grafana、2FA、密码策略。
7. 前端实时推送角色变化（刷新或下一次请求生效）。
8. 改变 `/mcp` 六步治理链的顺序或语义。
9. 改变现有 `stage → production` 的发布流程（沿用 `ai-native-workflow`）。

## 补充说明

- **风险：登录页展示演示密码 = 公开只读账号。** `DEMO_MODE` 默认关闭；生产不 seed 演示账号；如果环境会接真实数据，必须关掉。演示站如果公开可访问，建议只放 mock 数据。
- **风险：每请求读 DB。** `JwtGuard` 从数据库取当前用户会增加一次索引查询；换来角色即时生效。后续如果成为瓶颈，可加 session version 缓存，但不能退回「只信 JWT」。
- **风险：admin 不能改 RBAC。** 新工具接入后要等 owner 授权才可见，这是治理设计，不是缺陷；如果团队接受不了，可把 `rbac:write` 放进 admin 能力矩阵，但会弱化职责分离。
- **风险：现有测试会红。** `keys-api.test.ts` 目前用 viewer 登录签 Key，改造后必须改成 owner/admin；这是一次有意的行为变更，不是回归。
- **风险：`restricted@example.com` 仍是固定密码。** 改造后它只有 viewer 权限、不能写，但仍不建议公开；公开演示用 `test@example.com`。
- **建议 ADR。** 新开 `0005-access-control-roles.md` 记录本次的角色/Key 决策；本文的实现决策可直接作为 ADR 的输入。
- **路径 B 的设计回补。** 已完成：`AC-UI-1～AC-UI-9` 见上；视觉真源为 `design-refs/hifi-v1-users.png`（暗）与 `hifi-v1-light.png`（亮），信息结构为 `design-refs/wireframe-*.png`。选定 V1 · Glass Ledger 已写回根 `DESIGN.md`。
- **待定（review 时可调）**：viewer 的上游地址脱敏粒度（整段隐藏 vs 保留域名）；服务账号是否第一批就进 Users 页（默认进，范围很小）。
