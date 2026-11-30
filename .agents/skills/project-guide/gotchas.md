# 踩坑日志

技术栈见 [architecture.md](./architecture.md)。

这里每一条都满足同一个准入标准：**上游文档和实际不一致，或者只看文档不会知道**。
纯粹能从官方文档查到的用法不写在这里 —— 那是噪音。

**升级依赖前先扫一遍这一页**，尤其是同时升 Storybook / Vitest / vitest-pool-workers
的时候：这三者的 API 在最近的版本里都动过。

## Storybook

- **TanStack 适配器不需要 TanStack Start。** `@storybook/tanstack-react` 把
  `@tanstack/react-start` 标为 `optional`，只有 `@tanstack/react-router` 和
  `@tanstack/router-core` 是必需 peer。裸看 `peerDependencies` 会误判成必须装 Start。
- **文档要求 Vite ≥ 7、React ≥ 18**，比 npm 上宣称的范围更严。以文档为准。
- **`@storybook/test` 已废弃**（停在 8.6.x）。正确导入路径是 `storybook/test`（无 `@`）。
- **`@storybook/addon-vitest` 是 addon-mcp 的硬 peer**，不是可选项。
- **Storybook 10.3+ 会自动应用 preview 注解**，`.storybook/vitest.setup.ts` 里的
  `setProjectAnnotations` 是多余的，装了反而会收到一条提示要你删掉。
- **跑视觉/还原度审计前必须确认 Storybook 是新构建的**，否则它对着**旧的 CSS** 打分。
  开发服务器会沿用 `apps/web/node_modules/.vite` 的缓存，源码改了、页面上却是旧样式 ——
  而审计脚本读的是页面。

  这条的危害不是"结果不准"，是**结果假绿**：实测把 `Card.selected` 改成整块填充、
  删掉 3px 左边条（违反 `DESIGN.md` 里最要紧的一条纪律），审计照样报满分 100%。

  清 `rm -rf apps/web/node_modules/.vite` 再重启是必要的，但**不保证够** —— 实测在
  缓存已清、Storybook 进程也是新起的情况下，同一处破坏页面上仍是旧样式，而 vitest
  跑的同一个 story 立刻报 `expected '1px' to be '3px'`。开发服务器什么时候真的重算
  样式，不是你能从外面确认的事。

  所以结论不是"清完缓存就能信"，而是：**外部审计脚本不能作为唯一的还原度依据。**
  把每一条守得住的规则写成 story 的 `play()` 断言 —— vitest 每次重新构建，它测的
  一定是当前代码。审计脚本适合做**广度扫描**（一次看很多屏、亮暗双跑），但每次跑之前
  **先证明它会失败**（故意改坏一处再跑），否则那个百分比只是它自己的回声。

## Vitest

- **Vitest 4 的 `browser.provider` 收工厂函数**，不再收字符串：
  `provider: playwright()`，从 `@vitest/browser-playwright` 导入。

## Cloudflare Workers

- **`wrangler types` 已取代 `@cloudflare/workers-types`**，它从 `wrangler.jsonc` 生成
  全局 `Env` 和运行时类型。不要手写 `Env` 接口 —— 改了 binding 就会不同步。
  本项目把 `wrangler types` 挂进了 `typecheck` 前置，避免类型陈旧。
- **`@cloudflare/vitest-pool-workers` 0.21 换了 API**：`defineWorkersConfig` 和
  `./config` 子路径都没了，改成 Vite 插件 `cloudflareTest()`；`singleWorker` 选项移除；
  `ProvidedEnv` 接口也没了，测试专用 binding 要增广 `Cloudflare.Env` 命名空间。
  网上和第三方博客里大量仍在用 `defineWorkersConfig` 的例子，全部失效。
- **`compatibility_date` 升到 2026-08-04 及以后时，必须删掉 `nodejs_compat`** ——
  那之后它成了冗余项，workerd 会直接拒绝启动。本项目停在 `2026-08-01`，所以仍保留该 flag；
  哪天你调这个日期，记得同时删 flag（`wrangler.jsonc` 里那一行上方也写了提醒）。

## Hono + Zod + OpenAPI

- **`@hono/zod-openapi@1.x` 要求 Zod 4**（peer 写的是 `zod: ^4.0.0`），不是 Zod 3。
  Zod 4 已是 `zod` 包的默认导出，不需要 `zod/v4` 子路径。
  注意它的 README **没写**这条 Zod 大版本要求 —— 跟着 README 在 Zod 3 项目里装会直接失败。
- **`z` 要从 `@hono/zod-openapi` 导入**（它重新导出并挂上了 `.openapi()`），不是从 `zod`。
- **`app.doc()` 会输出 OpenAPI 3.0 的 schema 语法，即使你传了 `openapi: "3.1.0"`。**
  可空字段会变成 `nullable: true` —— 那是 3.1 已经删除的关键字，正确写法是
  `type: ["integer", "null"]`。结果是文档版本号写着 3.1 但语义是 3.0，codegen 会把
  可空字段当成非空。**用 `app.doc31()`**，它走 3.1 生成器。
  `test/openapi.test.ts` 里有一条断言专门守这个。
- **Scalar 的导出名是 `Scalar`**；旧例子里的 `apiReference` 已标记 `@deprecated`。
- **Hono 取 ≥ 4.12.34**：该版本修了两个安全问题（`hono/jsx` 的 `memo()` 在 SSR 时
  跨请求泄漏输出、`hono/cors` 的 ReDoS）。本项目锁 `^4.13.1`。
- **Hono app 本身就是 fetch handler**，所以 `app.fetch(request, env)` 直接能在
  Workers vitest pool 里跑，不需要额外适配。

## Drizzle

- **Drizzle 只负责生成 migration，wrangler 负责应用。** 不用 `drizzle-kit push` ——
  保持 wrangler 是唯一的应用者，测试与 E2E 里读 `migrations/` 的路径才不用改。
- **`migrations/meta/`（快照 + journal）必须入库**，drizzle-kit 靠它算出下一次的 diff。
  把它 gitignore 掉，下次 `db:generate` 会重新生成全量建表。

## 本地开发与 E2E

- **Vite 默认绑到 `localhost`，在这台机器上解析为 IPv6 `::1`。** 而就绪探测和
  Playwright 的 baseURL 用的是 `127.0.0.1` —— 结果是服务起来了、但所有请求被拒，
  表现为 boot 静默挂住。`tests/e2e/boot.ts` 里显式 `--host 127.0.0.1`。
- **走公开 API 逐个删上游工具清不掉审计日志**（那是设计如此，它是历史），于是审计日志跨 spec
  累积，断言开始命中多个元素。所以有 `POST /api/test/reset`。

## 主题与 FOUC

- **主题类必须由一段「阻塞式内联 classic script」在首帧前写好。** `.dark` class 策略
  （见 [ADR 0002](../../../docs/adr/0002-dark-mode-class-strategy.md)）把主题交给 JS 决定，
  于是首屏有个窗口期：DOM 已经画了、脚本还没跑，用户会看到一闪的错误主题。
- **这段脚本不能是 `type="module"`。** module 隐含 `defer`，一定在首次绘制之后执行 ——
  加了等于没加，而且症状一模一样（只是闪的时间短一点），很容易误判为「已经修好了」。
  必须是 `<head>` 里的普通内联 `<script>`。
- **Vite 不会动 `<head>` 里的内联 classic script**（不会把它搬走、也不会转成 module），
  所以直接写在 `index.html` 里就是可靠的。
- **代价：`app-theme` 这个 localStorage key 在 `index.html` 与 `theme.ts` 里各写了一份。**
  想 import 共享常量就得让脚本变成 module，而那正是上一条禁止的。两处硬编码是这个
  策略的固有成本，改 key 名时要同时改两处。
- **Storybook 需要等价处理**：它有自己的 `preview-head.html` / decorator 入口，
  不共享 `index.html`。

## 前端样式

- **`truncate` 在 grid / flex 子项里默认失效，除非显式 `min-w-0`。** grid item 与 flex item
  的 `min-width` 初始值是 `auto`（不是 `0`），意思是「不许比内容还窄」—— 于是一条长标题
  会把整列撑开，`overflow: hidden` 永远轮不到触发。
  **失败形态不是报错，是整个页面被静默撑宽出横向滚动条**，而且只在内容够长时才出现，
  短假数据完全看不出来。截断链路上的每一层容器都要给 `min-w-0`，漏一层就前功尽弃。

## 动画 / Radix

- **Radix 现在用单包 `radix-ui`**，不是 `@radix-ui/react-dialog` 这类分包。
  shadcn 的源码是 `import { Dialog as DialogPrimitive } from "radix-ui"`，
  但网上绝大多数示例还停在分包写法。
- **Drawer 不是 Radix** —— Radix 没有 drawer 原语，shadcn 用的是 `vaul`。
- **`motion/react-m` 本身就是 `m` 命名空间**：`import * as m from "motion/react-m"`。
  写成 `import { m } from "motion/react-m"` 会构建失败；`LazyMotion` 要从
  `motion/react` 导入。
- **Motion 默认不尊重 `prefers-reduced-motion`**（默认值是 `"never"`，
  文档里没写这个默认值）。必须显式 `<MotionConfig reducedMotion="user">`。
- **View Transitions API 也不会自动尊重**：即使你没写任何 keyframes，浏览器也会给
  一个默认淡入淡出，要显式静音 `::view-transition-*` 伪元素才真的关掉。
- **React 的 `<ViewTransition>` 还没进 stable**（19.2.8 里没有这个导出，只有
  canary 才有；`Activity` 倒是已经进 stable 了，两者容易混淆）。而且它现在**不带
  `unstable_` 前缀**了 —— 用 `React.unstable_ViewTransition` 的示例已全部失效。
  本项目用的是 TanStack Router 的 `viewTransition`，不依赖 React 这一支。
- **Playwright 的 `reducedMotion` 是 browser context 选项**，要写在
  `use.contextOptions` 里；直接写在 `use` 顶层过不了类型检查。
- **`tailwindcss-animate` 已停更**（2023 年最后发布，且是 Tailwind 3 的 JS 插件形态），
  Tailwind 4 也**没有**内建 enter/exit 工具类。替代品是 `tw-animate-css`。

## 测试写法

- **时钟必须可注入。** 组件内部直接读 `Date.now()`，会让用固定日期的 story 在该日期
  过后**静默停止**测试对应分支 —— 不是变红，是悄悄不再覆盖那条分支。
- **带计数徽标的控件，可访问名会包含计数。** `getByRole("tab", { name: "已完成" })`
  在渲染成「已完成 2」时匹配不到，要用正则。
- **语义不同但文本可能相同的元素，要把区分做进结构**（属性、role、`aria-label`），
  别让测试去猜文本。审计日志的 `data-action` 就是这么来的：工具名本身可能含有
  「删除」二字，靠文本分不出「删除了某条」和「新建了一条名叫会被删除的」。
- **乐观更新会让列表在 E2E 里瞬时出现「双份」行。** 服务端确认的那条已经到了，
  而 `AnimatePresence` 还attach着乐观的那条，行数走 1→2→1。实测这个窗口约 130ms，
  且在首帧后约 250ms 才打开 —— 所以**一次性的计数断言会在窗口打开之前就通过**，
  测试是绿的，缺陷仍在。要断言计数在一段区间内**保持稳定**，而不是取某一瞬间的值。
  `networkidle` 在这里帮不上忙：它等的是网络，而这段重叠发生在渲染侧。
- **`onMutate` 是 async 的**（内部要 `await cancelQueries`），所以乐观补丁比点击晚一个
  microtask，不是同步生效。想证明「乐观」，正确的做法是**挂住那个请求**（route 拦截后
  不放行）再断言 UI 已经变了 —— 只断言「点完就变」证明不了它没等服务器。
- **占位组件骗得过全部测试和还原度审计。** 一个只画了外框、注释里写着"生产环境会挂载
  真实的 X"的容器，渲染得出来、可截图、颜色圆角间距全对 —— 于是 story 全绿、审计满分，
  而产品最核心的那块功能是空的。

  实测：`CanvasLayer` 的注释写着 "An Excalidraw mount in production"，但
  `@excalidraw/excalidraw` **根本没装**，story 里塞的是假方块。1113 条测试全绿、
  还原度 169/169，没有任何一条报警 —— 因为它们**只看渲染结果**，而占位符的渲染结果
  本来就该像那个东西。

  所以验收清单里要有一条**跳出渲染结果**的检查：这个集成依赖真的装了吗（`package.json`
  里有吗）、挂载的是真组件还是占位？注释里的 "in production" 是**未完成**的自我声明，
  不是实现 —— 把它当作上游工具，别当作说明。
