# 使用指南：从第一次调用到日常接入

> 这份文档只解决一件事：**栈已经跑起来之后，怎么真正调用网关一次**。
> 启动步骤见 [README「本地开发」](../README.md#本地开发)；分层与设计见
> [.agents/skills/project-guide/](../.agents/skills/project-guide/SKILL.md)。

## 0. 最短路径

```bash
# 1) 栈已起：API :8787、mock 上游 :8788、Web :5173
# 2) 登录控制台 → Keys → 签发一把 restricted Key
# 3) 用 curl 走 initialize → tools/list → tools/call
```

预期结果：`tools/list` 只返回该 Key 有权限的 2 个工具；调用
`crm__customer.list` 返回 `mock ok`；调用 `finance__refund` 返回
`isError: true`（无权调用）。最后去审计页能看到这两条记录。

## 1. 前提：三个进程

| 进程 | 地址 | 作用 |
| --- | --- | --- |
| API | `http://127.0.0.1:8787` | `/mcp` 数据面、`/api/*` 控制面、`/docs` Swagger |
| mock 上游 | `http://127.0.0.1:8788` | seed 的 demo 上游，提供 6 个工具 |
| Web | `http://127.0.0.1:5173` | 管理台（看工具、审计、签发 Key） |

确认栈是健康的：

```bash
curl -fsS http://127.0.0.1:8787/api/health   # {"ok":true,"db":"ok"}
curl -fsS http://127.0.0.1:8787/docs         # Swagger UI
```

两个容易忘的前提：

- API 必须 `build` 后 `start`，不能用 `pnpm dev:api`（`tsx` 不生成 decorator
  metadata，Nest DI 会报 undefined dependency）。
- mock 上游要单独起：`pnpm --filter @app/api mock:upstream`。

## 2. 拿一把 Key

数据面只认 `Authorization: Bearer mgw_live_...`，**不认控制台的登录 Cookie**。
Key 以 SHA-256 存储，明文只在签发时出现一次。

### 2.1 从 seed 输出里拿（仅首次）

首次执行 `pnpm db:seed` 时，终端会打印 owner 和 restricted 两把 Key 的明文。
之后再跑 seed 不会重新打印（用户已存在，seed 不会重建 Key）。

### 2.2 从控制台签发（推荐）

1. 打开 `http://127.0.0.1:5173`，用 `BOOTSTRAP_EMAIL` / `BOOTSTRAP_PASSWORD`
   登录（默认 `owner@example.com` / `change-me-on-first-login`）。
2. 首次登录会被强制要求改密；改完才能进控制台（未改密时除改密/登出/me
   外的接口会返回 `412`）。
3. 进入 **Keys** → **签发 Key**。
4. 选择**数据面角色**：
   - `restricted`：只有 `crm__customer.get` / `crm__customer.list`，适合演示最小权限；
   - `admin`：全部 6 个工具，适合看完整效果。
5. 明文只显示一次；关掉弹窗后列表里只剩前缀。丢了就重新签发一把，并吊销旧的。

> `demo` 账号（`DEMO_MODE=1` 时 seed）是控制台的只读 viewer，**不能签发 Key**。
> 它的数据面角色能看到 3 个只读工具，适合登录后看页面，不适合作为签发入口。

## 3. 用 curl 走完一次 JSON-RPC

```bash
export BASE=http://127.0.0.1:8787
export KEY=mgw_live_...   # 换成你刚签发的
```

### 3.1 initialize：换一个会话

```bash
curl -i -sS "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-06-18",
      "clientInfo": { "name": "curl-demo", "version": "0.1" }
    }
  }'
```

应看到：

- HTTP 200；
- 响应头 `Mcp-Session-Id: <uuid>` 和 `MCP-Protocol-Version: 2025-06-18`；
- body 里的 `result.serverInfo.name` 是 `mcp-gateway`。

把 session 记下来：

```bash
export SESSION=<粘贴 Mcp-Session-Id>
```

协议上客户端随后要发一条通知；网关不强制，但真实 MCP 客户端都会发：

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION" \
  -d '{"jsonrpc":"2.0","method":"notifications/initialized"}'
# 202
```

### 3.2 tools/list：可见即可调

```bash
curl -sS "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
```

- `restricted` Key → 2 个工具：`crm__customer.get`、`crm__customer.list`；
- `admin` Key → 6 个（再加 `crm__secret.token`、`crm__delete_record`、
  `wiki__search`、`finance__refund`）。

这个集合和 `tools/call` 的 RBAC 判定走同一个函数，不会出现“列表里有、调用却被拒”。

### 3.3 tools/call：允许

```bash
curl -sS "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"crm__customer.list","arguments":{}}}'
```

应返回：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "content": [{ "type": "text", "text": "mock ok" }],
    "isError": false
  }
}
```

`mock ok` 来自 mock 上游，说明请求确实穿过了网关的治理链
（RBAC → 限流 → 熔断 → 并发 → 转发）。

### 3.4 tools/call：拒绝

把工具名换成 `finance__refund`：

```bash
curl -sS "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION" \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"finance__refund","arguments":{}}}'
```

`restricted` Key 下应返回：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "content": [{ "type": "text", "text": "[FORBIDDEN] 无权调用该工具" }],
    "isError": true
  }
}
```

MCP 层用 `isError: true` 表达业务错误；审计里的 `errorCode` 是 `FORBIDDEN`。
这条记录会出现在审计页，和成功调用排在一起。

## 4. 用真实 MCP 客户端接入

### 4.1 MCP Inspector（最快看到工具）

```bash
npx @modelcontextprotocol/inspector
```

- Transport：`Streamable HTTP`
- URL：`http://127.0.0.1:8787/mcp`
- Header：`Authorization: Bearer mgw_live_...`
- Connect → List Tools → 选一个工具 → Call

如果 Inspector 报 403，可能是它带了浏览器 `Origin`；把该 origin 加进
`ALLOWED_ORIGINS`，或改用直连 curl / Claude Code。

### 4.2 Claude Code

在仓库根放一个 `.mcp.json`（或用自己的 local scope）：

```json
{
  "mcpServers": {
    "mcp-gateway": {
      "type": "http",
      "url": "http://127.0.0.1:8787/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_GATEWAY_KEY}"
      }
    }
  }
}
```

```bash
export MCP_GATEWAY_KEY=mgw_live_...
claude
```

进入 Claude Code 后执行 `/mcp`，应能看到 `mcp-gateway`。让它调用
`crm__customer.list`，请求就会经过网关，审计页同步出现一条 `tool_call`。

> 不要把真实 Key 写进会被提交的文件。用环境变量或本地 scope；
> `.mcp.json` 里只放 `${MCP_GATEWAY_KEY}`。

### 4.3 其他客户端

任何支持 Streamable HTTP 的 MCP 客户端都可以接：URL
`http://127.0.0.1:8787/mcp`，加 `Authorization: Bearer <key>` 头即可。

## 5. 调用之后看什么

- **工具目录 `/tools`**：看到全量工具快照、所属上游、敏感标记和 RBAC 影响面。
  数据面上的 `tools/list` 会按当前 Key 的角色过滤，只返回有权限的那部分。
- **审计 `/audit`**：每条调用都有谁、何时、哪把 Key、哪个工具、耗时、结果、
  是否触敏/脱敏。成功调用是 `resultOk: true`，被拒是 `errorCode: FORBIDDEN`。
- **仪表盘 `/`**：调用量、错误率、上游状态。
- **Keys `/keys`**：查看前缀、吊销、轮换。明文不会再次出现。

## 6. 常见卡点

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `401` | Key 缺失、拼错、已吊销，或用了控制台 Cookie | 用 `Authorization: Bearer mgw_live_...`；重新签发一把 |
| `403` | `Origin` / `Host` 不在允许列表 | 直连 `127.0.0.1:8787`；或配置 `ALLOWED_ORIGINS` / `PUBLIC_ORIGIN` |
| `404` + `Session not found` | 会话过期或 API 重启（会话在进程内） | 重新 `initialize` |
| `tools/list` 为空 | 当前角色没有任何 allow 规则 | 去 Permissions 页检查；规则改完立即生效 |
| 调工具返回 `UPSTREAM_DOWN` | mock 上游没起，或注册的上游 URL 不对 | `pnpm --filter @app/api mock:upstream` |
| 调工具返回 `UPSTREAM_ERROR` / 被 SSRF 拦住 | seed 时没带 `MOCK_UPSTREAM_ORIGIN`，设置里没有回环例外 | Settings 页把 `127.0.0.1/32` 加进 `outbound.allowPrivateCidrs`，或重建库后带环境变量重新 seed |
| 控制台登录后一直跳改密 | bootstrap owner 首次登录 | 按提示改密；未改密时接口返回 `412` |
| 签发 Key 返回 `403` | 当前账号没有 `keys:issue` | 用 owner / admin 账号 |

## 7. seed 默认角色速查

以下只描述 seed 的默认值，实际以 Permissions 页为准：

| 角色 | `tools/list` | 说明 |
| --- | --- | --- |
| `restricted` | 2 | `crm__customer.get`、`crm__customer.list` |
| `admin` | 6 | 全部工具（`*__drop_*` 被 deny） |
| `demo`（`DEMO_MODE=1`） | 3 | `crm__customer.get/list` + `wiki__search`，只读 |

> 旧库里 `demo` 角色如果还只能看到 `wiki__search`，说明 seed 规则是旧版；
> 重跑一次 `DEMO_MODE=1 pnpm db:seed` 即可更新（seed 会重建该角色的规则）。

## 8. 接真实上游（官方 SDK 客户端）

> 这一节讲「网关 → 上游 MCP Server」；「agent → 网关」见第 4 节。

网关的上游客户端现在用官方 `@modelcontextprotocol/sdk` 的 `Client` +
`StreamableHTTPClientTransport`，所以能处理真实上游要求的东西：

- `initialize` 握手与 `Mcp-Session-Id`；
- 上游鉴权头（加密存 `upstreams.headers_enc`，调用时解密注入）；
- `Accept: application/json, text/event-stream` 与 SSE 响应；
- session 过期/上游重启时重建一次；
- 每次请求仍过网关的 SSRF 检查，redirect 关闭。

### 8.1 注册公开上游（以 Microsoft Learn 为例）

公开、无鉴权的上游不需要 `headers`，控制台 Upstreams 页填 name/url 即可；
也可以直接调管理 API（需要 owner/admin 会话）：

```json
POST /api/upstreams
{
  "name": "mslearn",
  "url": "https://learn.microsoft.com/api/mcp",
  "sensitivity": "normal"
}
```

成功后返回 `{ "name": "mslearn", "tools": 3 }`，工具会以
`mslearn__microsoft_docs_search`、`mslearn__microsoft_code_sample_search`、
`mslearn__microsoft_docs_fetch` 出现在 Tools 页。

### 8.2 注册带鉴权的上游

在注册体里加 `headers`（只写字段，不会回显）：

```json
{
  "name": "internal-crm",
  "url": "https://crm.example.com/mcp",
  "sensitivity": "high",
  "headers": { "Authorization": "Bearer <上游自己的 token>" }
}
```

`GET /api/upstreams` 只返回 `hasHeaders: true/false`，不会返回明文；
`headers` 用 `ENCRYPTION_SECRET` 加密后存库，轮换这个 secret 会让旧 headers 无法解密。

> 管理台的 Upstreams 表单已支持 headers 编辑与「测试连接」。编辑已存凭据时可选
> 「保持不变 / 替换 / 清除」；如果修改后的 URL 换了 protocol、host 或 port，
> 「保持不变」会被禁用，必须重填或清除。测试连接只验证，不写入工具快照。

### 8.3 agent 侧接入 stage

第 4 节的 `.mcp.json` 换成 stage 地址即可：

```json
{
  "mcpServers": {
    "mgw-stage": {
      "type": "http",
      "url": "https://mgw-stage.121-89-95-174.sslip.io/mcp",
      "headers": { "Authorization": "Bearer ${MCP_GATEWAY_KEY}" }
    }
  }
}
```

```bash
export MCP_GATEWAY_KEY=mgw_live_...   # 网关签发的数据面 Key，不是上游 token
claude
```

Key 的 `toolRole` 决定能看到哪些工具：`restricted` 只放行 `crm__customer.*`；
要调 `mslearn__*` 需要用 admin 角色，或在 Permissions 页给该角色加 `mslearn__*`。
agent 永远看不到上游 token。

### 8.4 stage 实测结果与已知限制

- Microsoft Learn 注册成功，3 个工具；`mslearn__microsoft_docs_search`
  通过网关返回真实文档结果，审计 `resultOk: true`、`upstream: mslearn`。
- Cloudflare Docs 对裸 POST 返回 406（缺 `Accept`）；官方 SDK 直连能列出工具，
  因为它会自动带 `Accept: application/json, text/event-stream`。
- DeepWiki 从 stage **宿主**可访问，但 API 容器内 `ETIMEDOUT`；这是容器网络路径问题，
  不是网关协议问题。
- stage 的 seed 上游（crm/wiki/finance）仍指向 `127.0.0.1:8788`，且
  `outbound.allowPrivateCidrs=[]`，所以这三个工具的 `tools/call` 仍会
  `UPSTREAM_ERROR`；接真实上游不受影响。

## 延伸阅读

- [backend-architecture.md](../.agents/skills/project-guide/backend-architecture.md) —— 四层与治理链；
- [testing.md](../.agents/skills/project-guide/testing.md) —— 五层测试怎么跑；
- [operations.md](../.agents/skills/project-guide/operations.md) —— 上线后观察与排障。
