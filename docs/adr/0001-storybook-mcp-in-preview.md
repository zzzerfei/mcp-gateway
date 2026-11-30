# 0001. 采用处于 preview 状态的 Storybook MCP

日期：2026-08-13
状态：已接受

## 背景

需求原文是「打通 storybook MCP 的支持，可以使用 storybook mcp 来进行组件的用户行为
测试」，同时要求「使用最新的稳定的技术栈」。核实后这两条直接冲突：

- `storybook` 稳定版为 **10.5.7**，官方 TanStack 适配器 `@storybook/tanstack-react@10.5.7`
  与内核同版本发布，可视为稳定。
- 但 AI/MCP 能力在官方文档中**明确标注 preview**，且仅支持 React + Vite。相关包也不在
  10.x 版本线上：`@storybook/addon-mcp` 为 **0.7.0**，其依赖 `@storybook/mcp` 为 0.8.0。

另有一处需求与事实的偏差：MCP **没有** click / type / assert 类工具。实测 `/mcp` 暴露
8 个工具（`preview-stories`、`get-storybook-story-instructions`、`get-changed-stories`、
`get-stories-by-component`、`run-story-tests`、`list-all-documentation`、
`get-documentation`、`get-documentation-for-story`）。agent 驱动交互的真实路径是：
**把 `play()` 函数写进 story，再调 `run-story-tests` 执行**。

## 决策

采用 preview 状态的 `@storybook/addon-mcp`，并同时安装其硬性 peer `@storybook/addon-vitest`。

## 理由

关键判断是：**测试能力与 MCP 的稳定性无关**。

- 用不用 MCP，交互测试都是 `play()` + `addon-vitest` 在真实浏览器里跑。二者在**测试能力上
  完全等价**，差别只在 agent 读取上下文和触发测试是否顺手。
- 因此 preview 的风险落在**工具链便捷性**上，不落在测试资产上。`play()` 是标准 Storybook
  API；即使 addon-mcp 将来改了接口，已写的 55 个 story 测试一行都不用动。

这个风险收益比是划算的，所以接受 preview。

## 后果

- 升级 Storybook 时需同时确认 addon-mcp 的兼容性，它不跟随内核版本号。
- 安装时会出现一条 peer 警告（addon-mcp → `@tmcp/adapter-valibot` → 期望
  `valibot@^1.4.0`，实际解析到 1.2.0）。属于该 preview 包的传递依赖问题，不影响运行，
  已验证 8 个工具全部可用。
- 若将来放弃 MCP，只需从 `.storybook/main.ts` 的 addons 中移除一行，测试体系不受影响。

## 备注

`@storybook/test` 已废弃（停在 8.6.15）。当前正确导入路径是 `storybook/test`（无 `@` 前缀）。
