# 0002. 暗色模式改用 class 策略，并把暗色纳入设计令牌

日期：2026-08-17
状态：已接受

## 背景

需求原文是「重新设计 UI、UX」。审问过程中核实到暗色模式存在一个**结构性**的不一致，
它不是审美问题，必须先决定怎么处理：

- `styles.css` 用 `@media (prefers-color-scheme: dark)` 只设了 `color-scheme: dark`，
  注释明写着 "Respect the OS setting **without a toggle**"。
- 但 `@theme` 生成的 33 个 token **没有任何暗色对应值**。暗色完全由散落在
  **16 个文件、43 处**的 `dark:bg-slate-*` / `dark:text-slate-*` 硬编码工具类实现。
- 后果是分裂的：中性色（背景/文字）跟随系统暗色，而所有语义 token
  （`primary-6`、`status-error-6`）**在两个主题里取值完全相同**。ErrorBanner 的红字
  在暗底上是同一个红；`Button` 的 `primary` / `danger` 变体根本没有 `dark:`。
- 这直接违反 `DESIGN.md` 自己的 Do's & Don'ts：「颜色一律引用 token，不写字面量 hex」。

同时，需求确认阶段定下要提供**三态主题开关**（亮 / 暗 / 跟随系统）。而 media query
策略在原理上**无法实现开关** —— CSS 媒体查询只反映系统状态，不接受用户覆盖。

## 决策

两件事一起做，它们互为前提：

1. 暗色策略从 `prefers-color-scheme` 媒体查询改为 **`.dark` class 策略**
   （Tailwind 4 的 `@custom-variant dark`）。
2. **暗色取值纳入 `DESIGN.md`**：每个语义槽从单值变为亮/暗双值，由 `pnpm tokens`
   生成两份 `@theme`。43 处硬编码 `dark:slate-*` 全部改为引用 token。

## 理由

关键判断是：**要开关就必须换策略，这不是偏好问题**。媒体查询无法被用户覆盖，
三态开关（尤其是"跟随系统"与"显式选择"的区分）只能靠 class 表达。

至于为什么顺带把暗色纳入 token 而不是继续用硬编码：

- 「一套语义槽、两份取值」正是设计令牌机制存在的**理由本身**。模板现在的状态恰好是
  这个机制的反例 —— token 只覆盖了亮色，暗色绕开了整个设计系统。
- 硬编码的失败模式是**静默**的：改主题色时只会改到一半（token 那半），
  `dark:slate-*` 那半纹丝不动，而且不报错。`pnpm tokens:check` 也查不到它，
  因为它压根不在 `@theme` 里。

## 后果

- **引入 FOUC 风险**。class 策略下，主题由 JS 读 localStorage 后写到 `<html>` 上；
  若首屏 JS 未执行完，会闪一下错误主题。需要在 HTML 里插一段**阻塞式内联脚本**
  在首次绘制前定好 class。这是 class 策略相对 media query 唯一实打实的代价。
- **多一份持久化状态**。三态需要存 `light | dark | system`；取值为 `system` 时还要
  挂一个 `matchMedia` 监听器，以便系统切换时跟着变。
- `DESIGN.md` 的 front matter 结构要变（颜色从单值变双值），`pnpm tokens` 的生成逻辑
  要跟着改。这两者是配套的，不能只改一边。
- 新增一个 basics 组件（ThemeSwitch），组件清单相应增加一条。
- 迁移期间 `pnpm tokens:check` 无法保护 `dark:slate-*` 的残留 —— 它只校验 `@theme`。
  需要用一次全局 grep 确认 43 处清零。
