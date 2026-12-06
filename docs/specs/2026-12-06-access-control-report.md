# 访问控制与演示账号 · 完成报告

- 日期：2026-12-06
- Feature 分支：`feature/access-control-roles`
- Worktree：`worktree/feature-access-control-roles`
- Spec：[2026-12-06-access-control.md](./2026-12-06-access-control.md)
- 视觉真源：`design-refs/hifi-v1-users.png`（暗）、`design-refs/hifi-v1-light.png`（亮）；信息结构 `design-refs/wireframe-*.png`

## 1. 结果摘要

| 检查项 | 结果 |
| --- | --- |
| `pnpm test:all` | **通过**（lint、tokens、typecheck、unit、service、api、stories、e2e regression） |
| Shared 纯函数 | 12 用例通过 |
| Web unit | 109 用例通过 |
| API（unit/service/route） | 181 用例通过 |
| Storybook play | 402 用例通过（64 文件） |
| `pnpm e2e:regression` | 11/11 通过 |
| BOT-1～BOT-7 全栈脚本 | **97/97 断言通过** |
| AC-UI-1～AC-UI-9 | 9/9 通过（证据见 §5） |
| Stage 云端发布 | **通过**：GitHub Actions `Deploy stage` → https://mgw-stage.121-89-95-174.sslip.io；`DEMO_MODE=true`，demo 账号已 seed |
| Stage BOT-1 | **32/32 断言通过**（真实云端 + 真实浏览器） |

本任务把控制面从「登录即可写」改为 **owner / admin / viewer** 三档能力矩阵，同时把数据面 Key 绑定到用户与单一 toolRole；两条通道继续隔离。演示账号只在 `DEMO_MODE=true` 时 seed 并出现在登录页。

## 2. 变更摘要

### 后端

- `packages/shared/src/authz.ts`：唯一授权矩阵，`can()` / `canGrantToolRole()`；前端导航与后端 Guard 共用，避免两端漂移。
- `apps/api/src/auth/`：`RolesGuard` + `RequireCapability`；`JwtGuard` 每请求重读用户，角色变更/停用立即生效；`UserService`（邀请、改角色、停用、最后 owner 保护）；`RoleService`（自定义角色）；`ApiKeyService` 的签发/可见性/吊销/轮换归属与 admin 不能授予/保留 `admin` toolRole。
- `apps/api/src/routes/`：`users.controller.ts`、角色 CRUD、`settings/backups` 写权限；`/api/auth/demo` 公开只读提示；demo/服务账号不能改密。
- `apps/api/src/db/schema.ts` + `migrations/0001_milky_terrax.sql`：`users.kind`、`users.is_demo`。
- `apps/api/src/seed.ts`：`DEMO_MODE=true` 时创建 `test@example.com / test123456`（viewer + demo toolRole），否则不创建。

### 前端

- 双区导航（运行 / 治理）与 11 个入口；viewer 无「用户」，admin 治理区只读。
- 新增 Users 页（390px 用户列表 + 详情、邀请 Drawer）、`ForbiddenState`、`RoleBadge`、`DemoAccountCard`；登录页一键填入 demo。
- 403 页面按钮不再被拉伸成整行；邀请 Drawer 在角色选项异步到位时不会清空已填内容。
- Key 页按角色限制签发/轮换/吊销；admin 看到 owner Key 但只读；viewer 只见自己的 Key。

### 测试 / 环境

- `packages/shared` 增加 `dist` 构建（`tsconfig.build.json`）：API 运行时从 `dist` 加载，Vite/Storybook 仍走源码；API / Web 镜像显式构建 shared。
- `tests/e2e/boot.ts` 在 throwaway 栈中默认设置 `DEMO_MODE=1`，与 BOT-1 的前置一致；生产仍默认关闭。

## 3. 本轮发现并修复的问题

1. **viewer 曾拥有 `users:read`**：共享矩阵把用户列表放进了通用读权限，与 AC-6 冲突。已移到 admin-only 的 `ADMIN_READS`，并补矩阵测试。
2. **admin 可轮换 admin-toolRole Key 绕过授权**：轮换会用旧 toolRole 生成新 Key。已加 `canGrantToolRole(role, old.toolRole)` 校验与回归测试。
3. **403 返回按钮在 `sm+` 被拉满整行**：`self-start sm:self-auto` 在列布局里反向覆盖；已改为页面变体固定 `self-start`，story 断言 `align-self`。
4. **邀请 Drawer 的 reset effect 依赖异步 roleOptions**：选项晚到时可能清空正在填写的邀请；已改为仅在 `closed → open` 边沿重置，选项到位只补空值。
5. **BOT-5 审计断言存在时间竞态**：审计写入是批量的，固定 500ms 会偶发读不到；改为轮询，并让审计页按工具过滤后再截图。
6. **API 镜像运行时解析不到 `@app/shared`**：API 新增了共享矩阵导入，但 Docker 运行时只复制了 shared 的 `package.json`，导出指向 TS 源码；stage 部署后 API 无法启动，页面 502。已给 shared 加 build（`dist` + types），Node 走 `dist`、Vite/Storybook 走源码，API/Web 镜像显式构建 shared；本地 e2e 也走同一构建路径。

## 4. BOT 全栈结果

运行方式：`pnpm e2e:boot` 起真实栈（真实 Postgres + Nest API + mock 上游 + Vite preview），Playwright 驱动浏览器与 API；`DEMO_MODE=1`。

| 用例 | 结果 | 关键断言 |
| --- | --- | --- |
| BOT-1 | 通过 | demo 登录；10 个页面均可打开；无任何写按钮；直接 POST `/api/upstreams`、`/api/keys` 均 403；改密 403；Key 页仅自己的 Key（空态）；无 `keyHash` |
| BOT-2 | 通过 | admin 可注册上游、覆写工具、给 viewer 签 Key；改 RBAC / settings / backups 均 403 且无副作用；变更记录有 admin actor；Permissions 页只读 |
| BOT-3 | 通过 | owner 通过 Drawer 邀请 admin2 / viewer2；验证码登录成功；admin Users 只读；admin2 改 RBAC 403；降级后同一 JWT 写 403、刷新后 Users 入口消失 |
| BOT-4 | 通过 | owner 签 admin-toolRole Key；admin 看到全部 Key、owner Key 标只读；admin 吊销/轮换 owner Key 403；viewer2 只见自己的 Key；viewer2 签发/轮换 403、撤销自己的 Key 200 |
| BOT-5 | 通过 | admin toolRole 见全部 12 个工具；restricted 仅 `crm__customer.get/list`；demo Key 仅读工具；未授权调用返回 `FORBIDDEN`；审计记录 keyId / userId / userName / role |
| BOT-6 | 通过 | 新上游 `newup` 对 restricted 默认不可见；owner 加 `newup__*` allow 后可见；admin toolRole 不受规则影响 |
| BOT-7 | 通过 | 停用 restricted 用户后同一 Key 立即 401；重新启用后同一 Key 恢复可用 |
| BOT-1（stage 云端） | 通过 | 真实云端 32/32：登录页 demo 卡、一键填入、10 页只读、无写按钮、直接写 API 403、改密 403、`/users` 403、Key 空态、无 keyHash |

## 5. AC-UI 证据

截图均在 `/tmp/visual/`（临时目录，不提交；命名见括号），测量项为真实浏览器。

| AC | 结果 | 证据 |
| --- | --- | --- |
| AC-UI-1 | 通过 | `owner-users-1440`、`owner-users-invite-1440`、`bot3-users-after-invite-1440`：双区导航 11 入口、Users 激活、390px 列表、64px 行、邀请 Drawer、发送后列表即时出现；`admin-users-1440` 无邀请、只读；viewer 无 Users |
| AC-UI-2 | 通过 | owner/admin/viewer/readonly badge 在顶栏、侧栏、列表与详情一致；readonly 为 dashed Tag；文本与颜色同时存在 |
| AC-UI-3 | 通过 | `demo-users-403-1440-light`、`demo-users-403-1440-dark`、`viewer-users-403-1440-*`：403 卡片 + 错误色左线 + 返回按钮尺寸正常；侧栏无 Users；普通 ErrorBanner 无红左线 |
| AC-UI-4 | 通过 | `login-1440-light-demo`、`login-1440-dark-demo`、`login-390-light-demo`：dashed demo 卡、账号明文、一键填入；DEMO_MODE=false 的 story 不渲染卡片 |
| AC-UI-5 | 通过 | `UserDirectory` empty / loading / error stories 全绿；搜索无结果有清除筛选，加载是 Skeleton，失败保留列表卡 + 重试 |
| AC-UI-6 | 通过 | `pnpm tokens:check` 通过；`owner-users-1440-dark`、`login-1440-dark-demo`、`demo-users-403-1440-dark` 均使用 token；正文对比度按 DESIGN.md 校验 |
| AC-UI-7 | 通过 | 1440 / 390 / 320 视口 `scrollWidth === clientWidth`；md 以下 4 tab + 更多；邀请 Drawer 在 390 全屏；长邮箱截断 + Tooltip |
| AC-UI-8 | 通过 | Storybook addon-a11y；25/25 键盘/ARIA 脚本：焦点进入 Drawer、连续 Tab 15 次不逃逸、Esc 关闭并归还焦点到触发按钮；角色/只读均有文本；e2e 使用 `prefers-reduced-motion: reduce` |
| AC-UI-9 | 通过 | 11 入口 / 双区导航；admin 治理区只读；viewer 无 Users；demo 仅 DEMO_MODE；既有 10 页信息结构未改 |

## 6. 演示账号

```bash
DEMO_MODE=true pnpm e2e:boot   # 本地演示；e2e boot 已默认开启
# 登录页会显示：test@example.com / test123456
```

- 生产默认 `DEMO_MODE=false`：不 seed、不展示、`/api/auth/demo` 只返回 `{ enabled: false }`。
- demo 用户是 viewer + 只读 toolRole；不能改密、不能签 Key、不能写任何资源。
- 如果演示站会接真实数据，必须保持 `DEMO_MODE=false`，或只放 mock 数据。
- Stage 已通过部署 workflow 设置为 `DEMO_MODE=true` 并重新 seed；登录页可直接用 `test@example.com / test123456`。

## 7. Stage / Production / 文档

1. **Stage 已发布**：push `stage` 触发 GitHub Actions `Deploy stage`，在云端主机构建并切换 compose；健康检查通过，地址 https://mgw-stage.121-89-95-174.sslip.io。stage BOT-1 32/32 通过。
2. **Production 未发布**：按流程必须等你人工验收 stage 后，从 `feature/access-control-roles` 合入 `production`；绝不走 `stage → production`。
3. **本机 Docker 与 stage 无关**：stage 由 GitHub Actions 在云端构建；本机 Docker 的 privileged port mapping 错误只影响本地 compose，不阻塞云端发布。
4. **project-guide 已回写**：`backend-architecture.md` 新增「控制面授权：角色与能力矩阵」，`deployment.md` 新增 `DEMO_MODE` 与演示账号安全边界。
