---
version: "alpha"
name: "AI Native Fullstack Template · Phosphor"
description: "模板自带的示例设计系统（TodoList），终端原生的视觉语言：等宽字体承载数据、磷光绿承担行动、深碳蓝黑承担底噪。遵循 60-30-10 法则：中性色梯度（bg-layout / bg-container / bg-elevated）承担 60% 基调，文字梯度与边框构成 30% 骨架，磷光绿主色与四大功能色刻意控制在 10% 以内。每个语义槽有亮/暗两份取值（见 ADR 0002）。"

# 严格的语义化 Token 配置 (遵循 W3C Token 影子规范)
#
# 结构约定：每个颜色槽下有 light / dark 两个子键。
# `pnpm tokens` 会把 colors.X.Y.light 生成为 --color-X-Y，
# 把 colors.X.Y.dark 生成为 --color-X-Y-dark，供 Tailwind 的
# `@custom-variant dark` 消费。不要只写一份值。
colors:
  primary:
    6: { light: "#12874F", dark: "#3DD68C" }
    5: { light: "#16A05E", dark: "#5FE3A3" }
    7: { light: "#0E6B3F", dark: "#26B873" }
    1: { light: "#E3F6EC", dark: "#0E2A1E" }
  secondary:
    6: { light: "#6D46D9", dark: "#A78BFA" }
    5: { light: "#7F5CE4", dark: "#BCA5FC" }
    7: { light: "#5A35BC", dark: "#8B6AE8" }
    1: { light: "#EFEAFC", dark: "#1F1A33" }
  neutral:
    bg-layout: { light: "#F2F4F7", dark: "#12161C" }
    bg-container: { light: "#FFFFFF", dark: "#171C23" }
    bg-elevated: { light: "#E9EDF2", dark: "#1E242D" }
    border: { light: "#D2D8E0", dark: "#2A313C" }
    divider: { light: "#E2E6EC", dark: "#222831" }
    text-primary: { light: "#1A2029", dark: "#D3DAE2" }
    text-secondary: { light: "#4A5563", dark: "#AAB4C0" }
    text-tertiary: { light: "#6B7686", dark: "#8B96A5" }
    text-disabled: { light: "#9AA3B0", dark: "#586477" }
  status:
    success:
      1: { light: "#E3F6EC", dark: "#0E2A1E" }
      6: { light: "#12874F", dark: "#3DD68C" }
      7: { light: "#0E6B3F", dark: "#26B873" }
    warning:
      1: { light: "#FDF3E2", dark: "#2E2410" }
      6: { light: "#A9700F", dark: "#E5A13A" }
      7: { light: "#8A5A0B", dark: "#C9861F" }
    error:
      1: { light: "#FCEBEC", dark: "#331519" }
      6: { light: "#C4363B", dark: "#F2555A" }
      7: { light: "#A32B2F", dark: "#D93B41" }
    info:
      1: { light: "#E7F1FA", dark: "#0F2537" }
      6: { light: "#1F6FA8", dark: "#4EA8E8" }
      7: { light: "#185887", dark: "#3189CC" }

typography:
  font-family: "'JetBrains Mono', 'SF Mono', Menlo, 'PingFang SC', monospace"
  font-family-ui: "-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
  h1: { size: "28px", weight: "500", line-height: "36px" }
  h2: { size: "22px", weight: "500", line-height: "30px" }
  h3: { size: "17px", weight: "500", line-height: "25px" }
  body-md: { size: "14px", weight: "400", line-height: "22px" }
  body-mono: { size: "13px", weight: "400", line-height: "21px" }
  caption: { size: "12px", weight: "400", line-height: "20px" }

spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  xxl: "48px"

rounded:
  sm: "4px"      # 按钮、输入框、标签
  md: "6px"      # 卡片、弹窗
  lg: "8px"      # 大容器、抽屉
  full: "9999px" # 头像、胶囊按钮

# 组件清单。一个组件一个条目，同一功能含义的不同形态写成它的 variants，
# 不要拆成 button-primary / button-danger 这样的平行组件。
components:
  basics:
    Button:
      description: "最小可点击单元。所有触发动作的地方都用它，不要另造按钮。"
      variants:
        primary:
          bg: "colors.primary.6"
          text: "colors.neutral.bg-layout"
          hover-bg: "colors.primary.5"
          active-bg: "colors.primary.7"
        subtle:
          bg: "transparent"
          text: "colors.neutral.text-secondary"
          hover-bg: "colors.neutral.bg-elevated"
        danger:
          bg: "colors.status.error.6"
          text: "colors.neutral.bg-layout"
          hover-bg: "colors.status.error.7"
      sizes:
        sm: { padding: "spacing.xs spacing.sm" }
        md: { padding: "spacing.sm spacing.md" }
      radius: "rounded.sm"
    IconButton:
      description: "只有图标、无文字的按钮，用于行内次要动作（如删除一条 todo）。必须有 aria-label。"
      text: "colors.neutral.text-tertiary"
      hover-text: "colors.status.error.6"
      radius: "rounded.sm"
    TextInput:
      description: "单行文本输入。错误态由 error 提示驱动，不额外做一个组件。"
      font-family: "typography.font-family"
      border: "colors.neutral.border"
      placeholder: "colors.neutral.text-disabled"
      focus-border: "colors.primary.6"
      radius: "rounded.sm"
      states:
        error:
          border: "colors.status.error.6"
          message-text: "colors.status.error.6"
    Checkbox:
      description: "勾选框。"
      accent: "colors.primary.6"
      border: "colors.neutral.border"
    ThemeSwitch:
      description: "三态主题切换：亮 / 暗 / 跟随系统。无领域知识，任何产品可复用。取值为 system 时挂 matchMedia 监听器跟随系统变化；选择持久化到 localStorage。见 ADR 0002。"
      bg: "colors.neutral.bg-container"
      border: "colors.neutral.border"
      radius: "rounded.sm"
      states:
        light: { text: "colors.neutral.text-secondary" }
        dark: { text: "colors.neutral.text-secondary" }
        system: { text: "colors.neutral.text-secondary" }
        active: { bg: "colors.primary.1", text: "colors.primary.6" }
  composites:
    EmptyState:
      description: "无数据时的占位：插画/图标 + 文案 + 可选的引导按钮。"
      text: "colors.neutral.text-secondary"
      border: "colors.neutral.border"
      radius: "rounded.md"
    ErrorBanner:
      description: "行内错误提示条。用于「这一块加载失败了」这类有固定位置的错误。"
      bg: "colors.status.error.1"
      border: "colors.status.error.6"
      text: "colors.status.error.6"
      radius: "rounded.md"
    InlineCreateForm:
      description: "就地新建：TextInput + 日期选择 + Button 的组合，不跳页。日期可选，不设也能提交。"
      radius: "rounded.sm"
    Toast:
      description: "全局反馈层，从屏幕边缘浮出。用于没有固定依附位置的反馈 —— 典型场景是乐观删除失败后回滚：那一行已经不在原位，行内提示无处可依附，这是它不能被 ErrorBanner 替代的原因。移动端底部弹出，桌面端右下角。"
      bg: "colors.neutral.bg-elevated"
      border: "colors.neutral.border"
      radius: "rounded.md"
      variants:
        error: { accent: "colors.status.error.6" }
        success: { accent: "colors.status.success.6" }
        info: { accent: "colors.status.info.6" }
  business:
    TodoItem:
      description: "一条待办。完成态与紧急度都是它的 variant，不是另一个组件。左侧 3px 色条表达紧急度，日期徽章显示截止日期。"
      bg: "colors.neutral.bg-container"
      border: "colors.neutral.border"
      font-family: "typography.font-family"
      radius: "rounded.md"
      variants:
        overdue:
          bar: "colors.status.error.6"
          badge-bg: "colors.status.error.1"
          badge-text: "colors.status.error.6"
        due-today:
          bar: "colors.primary.6"
          badge-bg: "colors.neutral.bg-elevated"
          badge-text: "colors.neutral.text-secondary"
        normal:
          badge-bg: "colors.neutral.bg-elevated"
          badge-text: "colors.neutral.text-secondary"
        done:
          text: "colors.neutral.text-disabled"
        focused:
          bg: "colors.neutral.bg-elevated"
          bar: "colors.secondary.6"
    TodoStats:
      description: "待办计数摘要：全部 / 进行中 / 已完成 / 逾期 + 完成率进度条。窄屏下四项换行为 2×2，不挤压。"
      accent: "colors.primary.6"
      text: "colors.neutral.text-secondary"
      overdue-text: "colors.status.error.6"
      radius: "rounded.md"
    TodoFilterBar:
      description: "筛选器。选中态是 variant，不是另一个组件。"
      radius: "rounded.sm"
      variants:
        idle:
          text: "colors.neutral.text-secondary"
        active:
          bg: "colors.primary.1"
          text: "colors.primary.6"
    TodoGroupHeader:
      description: "时间分组的标题行（逾期 / 今天 / 本周 / 未安排）+ 计数 + 折叠箭头。分组是列表的组织轴，让「下一件做什么」不需要用户自己扫描。"
      font-family: "typography.font-family"
      variants:
        overdue: { text: "colors.status.error.6" }
        today: { text: "colors.neutral.text-primary" }
        later: { text: "colors.neutral.text-tertiary" }
    ActivityFeed:
      description: "活动流列表（另一个数据源，独立模块）。"
      font-family: "typography.font-family"
      text: "colors.neutral.text-secondary"
      timestamp-text: "colors.neutral.text-disabled"
---

# AI Native Fullstack Template Design System · Phosphor

> 这份文件是**设计令牌的唯一真源**。`apps/web/src/styles.css` 的 `@theme` 块由
> `pnpm tokens` 从上面的 front matter 生成 —— 不要手改 `@theme`，也不要在组件里
> 硬编码颜色值。`pnpm tokens:check` 会在 `test:all` 里拦下漂移。
>
> 这是**模板自带的示例**设计系统。基于本模板起新项目时，跑一次 `design-system`
> skill 重新定稿，再 `pnpm tokens` 同步。

## 0. 这套系统的性格

**终端原生（terminal-native）。** 三个决定共同构成它：

- **等宽字体承载数据** —— 待办标题、日期徽章、计数、活动流都用 `font-family`
  （JetBrains Mono）。收益不是装饰性的：**列表里的日期和数字天然纵向对齐**，
  不需要额外的对齐规则。散文性质的说明文字用 `font-family-ui`。
- **磷光绿是唯一的行动色** —— `primary.6` 只用于主操作、激活态、进度。
  强调预算刻意留有余量，因为终端类界面本身会出现大量彩色输出。
- **紫罗兰只做「你在哪」** —— `secondary.6` **不是**第二个品牌色，它专门标记
  当前焦点行。和绿色语义不冲突：绿说「今天要做」，紫说「你正看着这个」。

圆角刻意小（4/6/8）—— 这是技术感的来源之一，不要为了「柔和一点」调大。

## 1. Overview & Color Palette Strategy

- **60% Dominant（中性底色）**：`bg-layout` 大背景 + `bg-container` 卡片 +
  `bg-elevated` 悬浮/选中面。三层中性色的差异刻意做得很微妙（暗色下对比度约 1.1:1），
  层次靠边框而非明度跳变来表达。
- **30% Secondary（结构信息）**：四级文字梯度（primary / secondary / tertiary /
  disabled）与 `border`、`divider` 构成骨架。
- **10% Accent（行动与反馈）**：`primary.6` 用于主操作与激活态；四个功能色只在系统
  给出明确反馈时出现，面积严格克制。

色阶约定（Ant 风格）：**6 = 常态，5 = Hover，7 = Active/按下，1 = 浅色背景**。
新增颜色时按这个位次推导，不要另立命名。

### 亮/暗双值

**每个颜色槽有 `light` 与 `dark` 两份取值。** 这是本设计系统的结构性约束，
理由与实现代价见 [ADR 0002](docs/adr/0002-dark-mode-class-strategy.md)。

两件事必须一起做，不能只改一边：

- 亮色的绿是 `#12874F`，暗色是 `#3DD68C`。**它们不是同一个绿的明暗变体，
  而是同一语义槽在两种底色下各自达标的取值** —— 暗色的 `#3DD68C` 对白底只有
  1.9:1，直接拿到亮色用会读不清。
- 新增任何颜色槽时，两份值都要给，且都要过对比度校验。只给一份的后果是静默的：
  另一个主题下它会退化成继承值，不报错。

## 2. Typography & Rhythm Layout

- **两套字体各司其职**：`font-family`（等宽）用于**数据** —— 标题、数字、徽章、
  日志行；`font-family-ui`（系统 UI 字体）用于**散文** —— 说明、空状态文案、
  错误描述。混用会让界面显得随意。
- **间距节奏**：所有间距从 `spacing`（4–48px）中取，严禁模度外的随机值。
  关联度高的元素距离更近（Proximity）。
- **无障碍**：正文对比度 ≥ 4.5:1，大文本 ≥ 3:1。亮色不用纯黑字，暗色不用纯白字
  与纯黑底（避免晕染）。本调色板实测：暗色主文 12.1:1、磷光绿 9.1:1；
  亮色主文 14.8:1、深绿 5.6:1。
- **数字对齐**：等宽字体已经保证了纵向对齐；表格与列表中的纯数字仍显式右对齐。

## 3. Interaction Dynamics & Flow Control

- **足不出户**：新增、改期这类分支任务优先就地解决 —— 日期就在行内徽章上点开，
  不跳页、不开新屏。
- **即时反应**：可点击元素 Hover 时须在 200ms 内平滑过渡。加载中优先骨架屏，
  不要整页 spinner。
- **乐观更新**：勾选与删除立即生效，不等网络；失败时回滚并用 `Toast` 说明原因。
  **回滚而不提示等于换一种形式的静默失败** —— 两者必须成对出现。
- **动效技术栈**：见 `frontend-architecture.md` 的动效一节（View Transitions /
  Motion / 纯 CSS 的分工）。所有动效必须尊重 `prefers-reduced-motion` ——
  这一条已在 `styles.css` 里统一处理。

## 4. Edge Cases & Adaptation Layout

- **响应式**：宽屏固定主内容区最大宽度并居中；窄屏下 `TodoStats` 的四项**换行为
  2×2**（不是压缩成一行），表单标签由横向排列切换为纵向堆叠。
- **文本溢出**：关键文本超长时截断并用 Tooltip 显示全称；长文本用 line-clamp
  多行截断。**日期徽章固定宽度**，永远不被标题挤掉。
- **空状态**：无数据时用 `EmptyState`（图标 + 文案 + 引导按钮），不要留白页。
  加载中用骨架屏占位，防止页面跳动。
- **分组折叠**：窄屏下「本周」「未安排」默认折叠，让逾期与今天始终占据首屏。
  **新建无日期的待办时要自动展开「未安排」组** —— 否则用户看不到刚建的东西。

## 5. Do's & Don'ts

- ✅ 颜色一律引用 token（`bg-primary-6`），**不写字面量 hex**。
- ✅ 圆角只用 `rounded.*` 四档，间距只用 `spacing.*` 六档。
- ✅ 数据用等宽字体，散文用 UI 字体。
- ❌ 不在组件里手写 `@theme` 之外的颜色。
- ❌ **不给新颜色槽只写一份取值** —— 亮暗都要给，缺的那份会静默退化。
- ❌ 不把 `secondary`（紫罗兰）当第二品牌色用 —— 它只表达「当前焦点」。
- ❌ 不新增与既有语义重复的 token（例如再造一个 `brand-*` 与 `primary-*` 并存）——
  同一语义槽两个名字，改主题时只会改到一半，而且不报错。
