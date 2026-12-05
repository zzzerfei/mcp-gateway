# ADR 0004 · 放弃 Cloudflare：支付绑定硬约束

- 状态：已接受
- 日期：2026-12-05
- 决策者：项目 owner
- 相关：[ADR 0003](./0003-backend-runtime.md) · [重写 spec](../specs/2026-12-05-mcp-gateway-rebuild.md)

## 1. 背景

重写项目的技术选型一度在「自有服务器」与「Cloudflare」之间反复。模板本身是 Cloudflare Workers + Hono + D1 架构，仓库里已有三份 wrangler 配置与 `deploy:*` 脚本。中间曾认真评估过 **Cloudflare + Hyperdrive 接 Postgres + Resend 发信** 的混合方案，并确认技术上完全可行：

- Hyperdrive 可让 Workers 连接任意 Postgres（含自建），Free 计划可用，自带连接池与查询缓存；`wrangler dev` 有 `localConnectionString` 可先连本地 Docker Postgres。
- Resend / Cloudflare Email Service 可在 Worker 里用 fetch 发验证码邮件。
- Durable Objects 可承载会话/限流/熔断状态，且强一致、可水平扩展。

## 2. 决策

**彻底不用 Cloudflare 的任何形态**（Workers / D1 / Hyperdrive / Email Service / Pages），部署在用户自己的云服务器。

## 3. 理由

用户无法完成需要绑定支付方式的海外服务注册/开通——这是**硬约束，不是偏好**。Cloudflare 的 Hyperdrive、Email Service 发送、Resend 自定义域名等能力都落在这个约束内。既然技术可行性成立但账号侧过不去，继续沿 Cloudflare 路线只会卡在部署环节。

因此改用：自有服务器 + Node 常驻进程 + Drizzle(pg) + Postgres + Nginx + Docker Compose；邮件用 QQ/163 免费 SMTP 授权码；TLS 用免费 Let's Encrypt。全程无付费服务、无绑卡依赖。

## 4. 备选方案

| 方案 | 技术可行性 | 阻塞点 | 结论 |
| --- | --- | --- | --- |
| A. Cloudflare Workers + D1 | 可行 | 支付绑定 | 放弃 |
| B. Cloudflare Workers + Hyperdrive(自建 Postgres) | 可行 | 支付绑定 | 放弃 |
| C. Cloudflare Worker 只做 CDN，治理 API 留自有服务器 | 可行 | 仍依赖 Cloudflare 账户 | 放弃 |
| **D. 全部自有服务器（本决策）** | 可行 | 无 | **采用** |

## 5. 后果

### 正面
1. 无绑卡依赖，部署链路完全可控。
2. 与参照物运行时一致（Node 常驻进程），治理链的进程内状态语义可直接迁移。
3. 面试能讲完整的决策演进：「先选 Workers → 发现支付约束 → 改 Postgres 自有服务器」，比一路正确更真实。

### 负面
1. 失去 Serverless / 边缘叙事；运维责任回到自己（进程守护、TLS、备份）。
2. 模板的 wrangler 配置与 `deploy:*` 脚本作废，需改写为 Docker Compose 部署。
3. 多实例扩展需自己引入 Redis（Cloudflare 原本用 Durable Objects 解决）。

### 中性
- 模板的代码分层（routes/services/repositories/schemas/db）与研发流程与运行时无关，全部保留。
- 先前调研的 Hyperdrive / Resend / Durable Objects 结论保留在本 ADR 作为「如果约束解除」的备选记录。

## 6. 复审条件

Cloudflare 的支付绑定问题解决，且明确要求迁移到边缘运行时——此时重新评估，可能推翻本 ADR 并新建后续 ADR。
