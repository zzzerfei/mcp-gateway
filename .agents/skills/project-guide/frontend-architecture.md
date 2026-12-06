# 前端架构

后端见 [backend-architecture.md](./backend-architecture.md)，总览见
[architecture.md](./architecture.md)。

## 一条主线

**数据从上往下流，只在对接层进来。**

```
routes/                            拥有 URL —— 把 URL 解析成状态
   ↓
pages/<page>/index.tsx             页面：布局，把各模块的对接层拼起来
   ↓
pages/<page>/<module>/index.tsx    模块的对接层 —— 唯一取数处
   ↓
pages/<page>/<module>/X.tsx        模块的展示：全部靠 props
   ↓
components/business/               懂领域，不取数
   ↓
components/composites/             组合模式，不懂领域
   ↓
components/basics/                 最小单元，不懂领域
```

箭头只有一个方向。下层永远不知道上层的存在，也不知道数据从哪来 —— 守住这一条，
每一层都能在 Storybook 里用纯 props 渲染出任意状态。

## 目录

```
apps/web/src/
├── components/
│   ├── basics/
│   │   └── Button/
│   │       ├── Button.tsx              主逻辑
│   │       ├── Button.stories.tsx      Storybook 文档 + play() 测试
│   │       ├── tools.ts                （可选）纯工具
│   │       └── …                       超过 500 行会被 lint 拦下，拆到多个文件
│   ├── composites/  EmptyState · ErrorBanner · InlineCreateForm
│   └── business/    ToolEntry · ToolStats · UpstreamFilterBar
├── pages/
│   ├── governance-dashboard/                 多模块页面
│   │   ├── index.tsx                   布局：拼装各模块的对接层
│   │   ├── index.stories.tsx           整页预览（mock，见下方取舍）
│   │   ├── stats-panel/
│   │   │   ├── StatsPanel.tsx          展示，靠 props
│   │   │   ├── StatsPanel.stories.tsx  只 mock 数据，不接 api
│   │   │   └── index.tsx               本模块的对接层，调 api
│   │   ├── upstream-list/                  同上
│   │   └── activity-feed/              同上（用的是另一个接口）
│   └── about/                          单模块页面：不拆模块目录
│       ├── AboutPage.tsx
│       ├── index.tsx                   对接层（很薄）
│       └── index.stories.tsx
├── api/          client.ts（唯一 fetch）+ <domain>.ts（query hooks + 缓存键）
├── routes/       __root.tsx · index.tsx · about.tsx（文件式路由）
├── mocks/        story 固定数据（时间戳写死，避免随时钟漂移）
└── styles.css    Tailwind @theme 设计令牌
```

## 组件：一组件一文件夹

每个组件独占一个目录，`Button/Button.tsx` 挨着 `Button.stories.tsx`。
理由：改组件时 story 就在眼前不容易忘同步；组件长大时可以就地加 `tools.ts`
或再拆文件，而不用动整棵树。**单文件超过 500 行会被 Biome 报错**（不是建议，是拦截）。

跨文件夹引用走全路径：`../ToolEntry/ToolEntry.tsx`。

## 每层的判定标准

### Basics
**判定**：换一个完全不同的产品（记账、CRM），能否原样复用？
**禁止**：出现领域词汇；import `@app/shared`；任何取数。
**要求**：用原生可交互元素（真的 `<input type=checkbox>`，不是 styled div）——
键盘激活、焦点环、无障碍树都是免费的。图标按钮必须有 `aria-label`。

#### 什么时候自己写，什么时候包 Radix

Basics 层默认**自己写** —— 原生元素已经给了键盘行为和无障碍语义，包一层只是多一个依赖。
但有一类组件自己写几乎必然写出无障碍缺陷，那类应当用 **Radix 无样式原语**提供交互逻辑，
样式仍然自己用 Tailwind 写（即 shadcn/ui 的做法）。

**需要 Radix 的信号**（命中任意一条）：

- 焦点陷阱（打开后 Tab 不能跑到背景去）、关闭后焦点要还回触发元素
- `aria-*` 状态机（`aria-expanded` / `aria-controls` / `role="listbox"` 之类的联动）
- 键盘导航：方向键、Home/End、Type-ahead 首字母跳转
- Portal + 浮层定位（避开视口边缘、跟随滚动）
- 滚动锁定、点击外部关闭、Esc 关闭

典型属于这一类的：**Select、Modal/Dialog、Popover、Tooltip、Dropdown、Tabs、
Accordion、Checkbox、Switch**。

**自己写就够的**：Button、Input、Card、Alert、Badge —— 原生元素或纯展示，
包一层反而增加抽象。

#### 拿不准的时候：查 shadcn/ui

**判断标准就是"shadcn 用没用"**，与它保持一致即可：

```bash
curl -s https://ui.shadcn.com/r/styles/new-york-v4/<组件名>.json | jq .dependencies
```

依赖里有 `radix-ui` 就跟着包，没有就自己写。三个查的时候会踩到的点：

- **用单包 `radix-ui`，不是 `@radix-ui/react-*` 分包。**
  shadcn 现在写的是 `import { Dialog as DialogPrimitive } from "radix-ui"`。
  网上绝大多数示例还停在分包写法，照抄会装一堆用不上的包。
- **Drawer 是例外，它用 `vaul` 不是 Radix** —— Radix 没有 drawer 原语。
  真要做抽屉时装 `vaul`，别硬用 Dialog 拼。
- **`button` / `badge` 的依赖里也有 `radix-ui`，但那只是 `Slot`**（`asChild` 组合模式），
  不是交互原语。所以别只看依赖表有没有 radix —— 要看它用的是行为原语还是 `Slot`。

包出来的组件放**哪一层**：带交互逻辑的原语封装（Modal、Select）算 **Basics**，
它们不含领域知识；把它们组合成"确认删除对话框"这种才是 Composites 或 Business。

### Composites
**判定**：一个记账应用能否原样复用？
**技巧**：领域规则用 props 注入，不要内建。`InlineCreateForm` 收一个 `validate`
回调，所以它既能校验工具名也能校验别的 —— 规则由调用者从 `@app/shared` 传进来。

### Business
**最容易被破坏的一层。** 可以 import `@app/shared` 的类型、可以知道什么叫"逾期"，
但**不可以取数**。`ToolStats` 是刻意留的反面样板提示：本能反应是给它塞一个
`useQuery` 自己拉数据 —— 架构明确禁止。它接收 `upstreams` 并推导，所以能渲染任意状态。

纯聚合逻辑（`summarize`）与组件分开导出，这样它能在 node 环境做单测（`.test.ts`），
不必起浏览器。**分界**：算术与领域规则归 `.test.ts`，「有没有真的渲染出来 /
无障碍属性对不对」归 story `play()`，两边不要测同一个数值。
组件里没有可抽离的纯逻辑时就不写 `.test.ts` —— 详见
[testing.md](./testing.md)。

**时钟必须可注入。** `ToolEntry`、`ToolStats`、`AuditFeed` 都收可选的 `now`。
"逾期"和相对时间依赖当前时间，组件内部直接读 `Date.now()` 会让用固定日期的 story
在那个日期过去之后**静默停止**测试对应分支 —— 这个坑真实踩到过。

## 模块：页面的切片

**一个模块 = 一个独立的数据源 + 一个对接层。** 它分成两半：

- `X.tsx` —— 展示，全部靠 props，不取数
- `index.tsx` —— 本模块的**对接层**，唯一允许 fetch 的文件

这个拆分是模块既能在 Storybook 里预览任意状态、又是页面上真实独立加载的一块的原因。

### 什么时候拆模块

**看有几个独立数据源。** `governance-dashboard` 有三个（列表、统计、审计日志 ——
审计日志走的是另一个接口），所以拆三个模块目录。`about` 一个都没有，所以**不拆**。

模块目录是给"多数据源、或多个团队级切片"的页面用的，**不是默认结构**。
大型桌面页面容易长到十几个模块，那时候把所有对接逻辑塞进一个页面文件才是灾难 ——
模块化解决的正是这个。

### 独立数据源换来什么

审计日志挂了不会拖垮列表：三个模块各自 loading、各自 error、各自 retry。
`index.stories.tsx` 的 `ActivityFailedButListStillUsable` 就在测这件事。

## 页面

`pages/<page>/index.tsx` 只做**布局** —— 把各模块的对接层摆进网格。它自己不取数。
跨模块的关注点（共享布局状态、slot 插槽嵌入、模块间通讯）也归它。

### 页面没有 story

曾经有过：`index.stories.tsx` 用各模块的展示组件把布局**重新拼一遍**，好在接口还不
存在时就能预览整页。它的代价写在当时的注释里 —— **布局表达了两次**，改 `index.tsx`
的网格要同步改 story。

后来发现更贵的一半不是布局，是**数据**。那份预览要求它的 mock 数据形状是自己编的，
而真实形状属于 api，两者之间必然有一层转换 —— 而那层转换是 story 和 api 测试都覆盖
不到的地方：两边都绿，错在中间。

所以现在页面**不出 story**。组件三层的 story 照旧（那是组件的正确性），页面的正确性
由 E2E 加一次对着真实应用的 UI 走查来验（见 `page-integration`）。页面的形状跟着 api
的形状长 —— 而**接页面才是第一次真正看到 api 长什么样**，这也是模块边界到那一步才
定得准的原因。

## 对接层

职责四件事：读路由状态 → 调 query hooks → 映射成展示组件的 props → 传回调。
**除了渲染一个展示组件，不写任何 JSX。** 出现条件渲染就说明逻辑放错层了，应该下移。

它薄到不需要自己的单测：展示由 Storybook 覆盖，接口由真实 Postgres 覆盖，
**对接层本身由 E2E 覆盖** —— 这是 E2E 这一层存在的主要理由。

## 数据流的具体接线

`api/client.ts` 是**唯一** `fetch` 的地方，把所有非 2xx 归一化成 `ApiRequestError`。
没有这一层，每个调用点都得自己判断"这是 JSON 还是一张 HTML 错误页"。

每个域一个 `api/<domain>.ts`（`upstreams` / `tools` / `audit` / `permissions`…），
缓存键与失效策略跟 query hooks 放在一起。缓存键集中定义 —— 散落的字符串字面量会让失效
**静默失效**。mutation 的 `onSuccess` 只失效它真正影响的那些前缀：例如工具覆写会同时
失效 `tools`、`health`、`permissions`、`changes`；漏掉一个，那一屏就会静默落后。

组件永远不 import `api/`。这条边界靠目录约定守，不靠人记。

## 样式

Tailwind v4，通过 Vite 插件接入 —— **没有** `postcss.config.js`，**没有**
`tailwind.config.js`。设计令牌落在 `styles.css` 的 `@theme` 块里，
`--color-primary-6` 会自动生成 `bg-primary-6` / `text-primary-6` 等工具类。
改一个令牌，上面所有层跟着变。

**但 `@theme` 不是真源，`DESIGN.md` 才是。** 那个块由 `pnpm tokens` 从项目根的
`DESIGN.md` front matter 生成，标记注释之间的内容**不要手改** —— `pnpm tokens:check`
（挂在 `test:all` 里）会在两者漂移时让构建失败。要改颜色/圆角/间距，改 `DESIGN.md`
然后跑 `pnpm tokens`。

命名遵循 `DESIGN.md` 的语义槽：`primary` / `secondary` / `neutral` / `status`，
色阶是 Ant 风格的 **6=常态、5=Hover、7=Active、1=浅底**。
**不要再造与既有语义重复的名字**（比如另立一套 `brand-*`）—— 同一语义槽两个名字，
改主题时只会改到一半，而且不报错。

间距有两套并存且互不冲突：数字档（`p-4`、`gap-3`）来自 Tailwind 自带的 `--spacing`
基数，命名档（`p-md`、`gap-lg`）来自 `DESIGN.md` 的 `spacing`。新代码优先用命名档。

深色模式由 `<html>` 上的 `.dark` class 驱动，**不是** `prefers-color-scheme` 媒体查询 ——
媒体查询只反映系统设置、无法被用户覆盖，而三态开关（亮 / 暗 / 跟随系统）必须能覆盖它。
见 [ADR 0002](../../../docs/adr/0002-dark-mode-class-strategy.md)。

**多数组件不需要写 `dark:`**：颜色 token 本身就带亮/暗两份取值，`bg-neutral-bg-container`
这类工具类会随主题自动换值。只有 token 表达不了的个别情况才用 `dark:` 变体。
图标统一 `react-icons`，装饰性图标加 `aria-hidden`。

## 路由

TanStack Router 文件式路由，`@tanstack/router-plugin` 从 `src/routes/` 生成
`routeTree.gen.ts`（已 gitignore，首次 `pnpm dev` 后生成）。

筛选状态放 query string 而非组件 state，这样筛选后的视图可以分享和刷新。
一旦某个路由用 `validateSearch` 声明了必填 search 参数，类型化的 `Link` 就会要求
显式传 `search` —— 这是特性不是障碍。

## 动画与过渡

**三层，各管一段，互不重叠。** 选型标准是"这一层最便宜的做法是什么"，
不是"哪个库最强"。

| 层 | 用什么 | 成本 | 管什么 |
| --- | --- | --- | --- |
| ① 路由/页面切换 | TanStack Router 的 `viewTransition` | **0 kB**（路由自带） | 路由跳转、整页内容替换 |
| ② CSS 关键帧 | `tw-animate-css` | ~2 kB CSS | 进出场（`animate-in` / `fade-in` / `slide-in-from-*`）、骨架屏切内容 |
| ③ 组件级动画 | `motion` | 4.6 kB 起（`m` + LazyMotion） | 列表增删位移、`AnimatePresence` 退场、`layoutId` 共享元素、手势拖拽 |

① 已在 `main.tsx` 全局开启（`defaultViewTransition: true`）：每次导航自动包进
`document.startViewTransition()`，浏览器不支持就当无事发生，**没有特性检测分支要维护**。
单个 `<Link>` 想关掉就传 `viewTransition={false}`。

③ 的用法：优先 `LazyMotion` + `motion/react-m`（**注意 `motion/react-m` 本身就是 `m`
命名空间** —— `import * as m from "motion/react-m"`，写成 `import { m } from ...` 会
构建失败），全量 `motion/react` 是 41.6 kB，只在真的需要手势/复杂编排时才值得。

### 什么时候值得加动画

标准是**这个动作是否需要用户格外关注**，不是"这里能不能动"：

- **值得**：删除（要让人看清删的是哪一条）、新增（引导视线到新项）、
  状态切换（loading → 有数据）、错误出现（不该悄悄插进来把布局顶开）
- **不值得**：hover、focus 这类微交互 —— Tailwind 的 `transition-colors` 就够了，
  上库是浪费

### 无障碍与测试是同一件工作

**两个东西都不会自动尊重 `prefers-reduced-motion`，必须显式处理：**

1. **View Transitions API** —— 即使你一行 keyframes 都没写，浏览器也会给一个默认
   淡入淡出，所以要在 `styles.css` 里显式静音 `::view-transition-*` 伪元素。
2. **Motion** —— 它的默认值是 `reducedMotion: "never"`。`main.tsx` 里用
   `<MotionConfig reducedMotion="user">` 打开；它只关掉位移与布局动画，
   透明度和颜色仍然走（减少动效 ≠ 没有反馈）。

**这套设置同时解决了测试稳定性** —— 动画是 story / E2E 里 flaky 的头号来源
（断言可能命中一个正在淡出的节点）。所以：

- Playwright 在 `contextOptions` 里开 `reducedMotion: "reduce"`
  （注意它是 browser context 选项，直接写在 `use` 顶层过不了类型检查）
- Storybook 用 `.storybook/preview-motion.css` 把 animation/transition 归零，
  并在 `preview.tsx` 里设 `MotionGlobalConfig.skipAnimations = true`
  —— **CSS 拦不住 Motion，它是 JS 驱动的**，两处都要

换句话说，为无障碍写的那段 CSS 正好就是让测试确定性的那段。做一次，两边受益。

## 可测试性：把区分做进结构

审计日志的每个 `<li>` 带 `data-action={entry.action}`。原因是真实踩到的：
工具名本身可能含有动作词（"会被删除"），于是靠文本无法区分
「删除了某条」和「新建了一条名叫"会被删除"的」。

**规律**：当两个元素语义不同但文本可能相同，把区分做成结构（属性、role、
`aria-label`），而不是让测试去猜文本。这既让测试稳定，通常也意味着无障碍更好。

## 加一个新功能的顺序

1. 契约先行：`@app/shared` 加类型（前后端都需要才加）
2. 后端：见 [backend-architecture.md](./backend-architecture.md)
3. 自下而上做组件：缺什么 Basics 补什么 → Composites → Business，每个都配 story
4. 定模块边界：有几个独立数据源就有几个模块
5. 每个模块：先写展示 + story（mock），再写 `index.tsx` 对接层
6. 页面 `index.tsx` 拼布局，`index.stories.tsx` 整页预览
7. 挂路由
8. `pnpm test:all`
