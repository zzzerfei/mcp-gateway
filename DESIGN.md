---
version: "alpha"
name: "MCP 网关 · Obsidian Glass (黑曜玻璃)"
description: "暗色玻璃质感的治理控制台：近黑底噪、半透明白色面板、细白描边；主操作在暗色下是白色实心、亮色下是墨色实心，数据用等宽字体，状态色只在必要时出现。遵循 60-30-10 法则：中性色承担 60%，文字与边框承担 30%，主色与状态色控制在 10% 以内。"

# 严格的语义化 Token 配置 (W3C Token 影子规范)
# 每个颜色槽都有 light / dark 两份取值；不要只写一份。
colors:
  primary:
    "6": { light: "#111820", dark: "#F2F5F8" }
    "5": { light: "#2A3644", dark: "#FFFFFF" }
    "7": { light: "#0B1117", dark: "#D7DEE7" }
    "1": { light: "#E8EDF3", dark: "#1B222B" }
  secondary:
    "6": { light: "#64748B", dark: "#7C8FA3" }
    "5": { light: "#7C8DA3", dark: "#94A7BA" }
    "7": { light: "#4B5A6B", dark: "#66798C" }
    "1": { light: "#EEF2F6", dark: "#1A222B" }
  neutral:
    "bg-layout": { light: "#F3F5F8", dark: "#07090C" }
    "bg-container": { light: "#FFFFFF", dark: "#10141A" }
    "bg-elevated": { light: "#E9EDF2", dark: "#171D26" }
    "border": { light: "#D5DCE5", dark: "#2A323D" }
    "divider": { light: "#E4E9EF", dark: "#20262F" }
    "text-primary": { light: "#141A21", dark: "#E8EDF3" }
    "text-secondary": { light: "#4C5866", dark: "#AAB6C4" }
    "text-tertiary": { light: "#6F7B89", dark: "#7F8B9A" }
    "text-disabled": { light: "#9AA5B1", dark: "#586472" }
  status:
    success:
      1: { light: "#E6F6EC", dark: "#0F2A20" }
      6: { light: "#1E7A46", dark: "#4ADE80" }
      7: { light: "#166138", dark: "#22C55E" }
    warning:
      1: { light: "#FCF1DC", dark: "#2E2410" }
      6: { light: "#A9700F", dark: "#F5B544" }
      7: { light: "#8A5A0B", dark: "#D99A2B" }
    error:
      1: { light: "#FBEAEA", dark: "#331519" }
      6: { light: "#B42318", dark: "#FF6B6B" }
      7: { light: "#912018", dark: "#E5484D" }
    info:
      1: { light: "#E8F1FA", dark: "#10263A" }
      6: { light: "#1F6FA8", dark: "#6EA8FE" }
      7: { light: "#185887", dark: "#4D8DE8" }

typography:
  font-family: "'JetBrains Mono', 'SF Mono', Menlo, 'PingFang SC', monospace"
  font-family-ui: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', sans-serif"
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
  sm: "6px"     # 按钮、输入框、标签
  md: "12px"     # 卡片、弹窗
  lg: "16px"     # 大容器、抽屉
  full: "9999px" # 头像、胶囊

# 行为原语：Radix UI（已安装 radix-ui）。Dialog / AlertDialog / Popover / Tooltip /
# Select / Checkbox / ToggleGroup / DropdownMenu / Toast / ScrollArea 的行为与无障碍
# 交给它；Basics 只负责 token 化样式与 variants。不引入 Ant Design / MUI。
# 组件清单。按 basics / composites / business 三类组织；
# 同一功能含义的不同形态写成 variants，不要拆成平行组件。
components:
  basics:
    Button:
      description: "最小可点击单元；主/次/幽灵/危险/安静危险。"
      variants: [primary, secondary, ghost, danger, quiet-danger]
      sizes: [sm, md]
      states: [hover, active, disabled, loading]
      radius: "rounded.sm"
    IconButton:
      description: "只有图标、无文字的行内次要动作；必须有 aria-label。"
      variants: [neutral, danger]
      sizes: [sm, md]
      states: [hover, disabled]
    TextInput:
      description: "单行文本输入；搜索框是它的 search variant。"
      variants: [default, search]
      sizes: [sm, md]
      states: [focus, error, disabled]
    Select:
      description: "下拉选择；筛选项用 filter variant，表单用 form variant。"
      variants: [filter, form]
      sizes: [sm, md]
      states: [focus, disabled]
    Checkbox:
      description: "勾选框；用于「仅看已覆写」这类布尔筛选。"
      variants: [default]
      sizes: [sm]
      states: [checked, unchecked, disabled]
    SegmentedControl:
      description: "互斥分段切换；模式/视图/时间范围。"
      variants: [default, compact]
      sizes: [md]
      states: [selected]
    Tag:
      description: "状态标签；在线/下线/敏感/健康/降级/熔断。"
      variants: [neutral, success, warning, danger, info, outline]
      sizes: [sm, md]
      states: [default]
    Tooltip:
      description: "长文本与截断名称的全称提示；只读。"
      variants: [text, rich]
      sizes: [sm]
      states: [open]
    Modal:
      description: "模态弹窗；form 用于新增/编辑，confirm 用于慎重重操作。"
      variants: [form, confirm]
      sizes: [sm, md, lg]
      states: [open]
      radius: "rounded.md"
    Drawer:
      description: "右侧抽屉 / 移动端全屏；承载预演、审计详情等分支任务。"
      variants: [right, full-screen-mobile]
      sizes: [md, lg]
      states: [open]
      radius: "rounded.lg"
    Table:
      description: "数据表格；数字右对齐，长文本截断 + Tooltip。"
      variants: [default, compact]
      sizes: [md]
      states: [row-hover, row-selected, row-alert]
    Pagination:
      description: "分页；simple 只留上一页/下一页，full 带页码。"
      variants: [simple, full]
      sizes: [sm]
      states: [disabled]
    FormField:
      description: "标签 + 输入 + 提示；桌面右对齐标签，窄屏上下堆叠。"
      variants: [right-label, top-label]
      sizes: [md]
      states: [error, disabled]
    CodeBlock:
      description: "等宽代码/JSON/密钥展示；只读，可复制。"
      variants: [mono, plain]
      sizes: [sm, md]
      states: [default]
    CopyButton:
      description: "复制到剪贴板；成功后 2s 内显示已复制。"
      variants: [icon, text]
      sizes: [sm]
      states: [idle, copied]
    Divider:
      description: "水平/垂直分隔线；只表达分组，不表达层级。"
      variants: [horizontal, vertical]
      sizes: [sm]
      states: [default]
    UserChip:
      description: "顶栏用户：邮箱 + admin_role（owner/admin/viewer）；compact 用于窄屏。"
      variants: [full, compact]
      sizes: [sm]
      states: [default]
    StatusDot:
      description: "健康度圆点；颜色 + 文本同时出现，不只靠颜色。"
      variants: [healthy, degraded, breaker, offline]
      sizes: [sm]
      states: [default]
  composites:
    SearchInput:
      description: "TextInput(search) + 图标 + 清除；搜索条的唯一形态。"
      variants: [default]
      sizes: [md]
      states: [focus, filled]
    FilterBar:
      description: "搜索 + 下拉 + 复选 + 查询/重置；筛选条件一行装下。"
      variants: [default, compact]
      sizes: [md]
      states: [default]
    MetricCard:
      description: "单指标卡：数值 + 标签 + 可选趋势/告警。"
      variants: [default, alert]
      sizes: [sm, md]
      states: [default]
      radius: "rounded.md"
    DataTable:
      description: "Table + Pagination + 空/错/加载三态；页面级列表只用它。"
      variants: [default, compact]
      sizes: [md]
      states: [loading, empty, error]
      radius: "rounded.md"
    FormModal:
      description: "Modal(form) + FormField + 页脚动作；新增/编辑。"
      variants: [default]
      sizes: [md, lg]
      states: [dirty, saving, error]
    ConfirmDialog:
      description: "Modal(confirm) + 同等权重的取消/确认；慎重重操作。"
      variants: [default, danger]
      sizes: [sm]
      states: [default]
    SidePanelDetail:
      description: "Drawer + KeyValueList；审计/详情下钻。"
      variants: [default]
      sizes: [md, lg]
      states: [loading, error]
    DiffSummary:
      description: "before/after 双栏对比；回滚确认与变更详情。"
      variants: [default]
      sizes: [md]
      states: [default]
    Chart:
      description: "柱/线/迷你线/横向条；只读，空态与骨架屏齐全。"
      variants: [bar, line, sparkline, horizontal]
      sizes: [sm, md]
      states: [empty, loading]
    ChartCard:
      description: "标题 + Chart + 图例/脚注；仪表盘与报表的图表容器。"
      variants: [default]
      sizes: [md]
      states: [empty, loading]
    KeyValueList:
      description: "标签-值列表；审计详情、变更快照。"
      variants: [default, compact]
      sizes: [md]
      states: [default]
    EmptyState:
      description: "图标/插图 + 一句解释 + 引导按钮；没有白屏。"
      variants: [default, compact]
      sizes: [md]
      states: [default]
      radius: "rounded.md"
    ErrorBanner:
      description: "有固定位置的错误条；错误原因 + 重试 + 出口。"
      variants: [error, warning, info]
      sizes: [md]
      states: [default]
      radius: "rounded.md"
    Toast:
      description: "没有固定依附位置的反馈；成功/失败/信息。"
      variants: [success, error, info]
      sizes: [sm]
      states: [open]
      radius: "rounded.md"
    Skeleton:
      description: "文本/卡片/图表/表格骨架；加载中先给结构。"
      variants: [text, card, chart, table]
      sizes: [md]
      states: [default]
    PageHeader:
      description: "页面标题 + 说明 + 右侧动作；每页唯一。"
      variants: [default, with-actions]
      sizes: [md]
      states: [default]
    SideNav:
      description: "品牌 + 10 个导航项 + 收起；桌面 248/76，移动 4 tab + 更多。"
      variants: [expanded, collapsed]
      sizes: [md]
      states: [active]
    PageShell:
      description: "SideNav + 顶栏（标题 / 健康 chip / 刷新 / 用户菜单（邮箱 + admin_role）/ 退出）+ 滚动主区。"
      variants: [desktop, mobile]
      sizes: [md]
      states: [default]
  business:
    ImpactBadge:
      description: "工具名后的影响徽章「◈ N 规则」；warn 变体带 ⚠。"
      variants: [neutral, warn]
      sizes: [sm]
      states: [hover, active]
    ImpactPopover:
      description: "hover 徽章弹出的只读浮层：规则命中链 + 近 1h 拦截 + 跳权限页。"
      variants: [allowed, denied]
      sizes: [md]
      states: [open]
    ImpactPreviewDrawer:
      description: "保存前的预演抽屉：前后可见数、7d 影响、gained/lost、受影响 Key、应用/回滚。"
      variants: [dry-run, applied]
      sizes: [lg]
      states: [loading, empty, error]
      radius: "rounded.lg"
    RuleRow:
      description: "一条 RBAC 规则：effect + pattern + memo + 排序把手；dirty 态标未保存。"
      variants: [deny, allow]
      sizes: [md]
      states: [default, dirty, error]
    RoleList:
      description: "角色列表：规则数/Key 数/内置标记；选中态。"
      variants: [default]
      sizes: [md]
      states: [active, builtin]
    ToolTable:
      description: "按上游分组的工具表；影响徽章、限流、上下线、覆写。窄屏转卡片。"
      variants: [desktop-table, mobile-card]
      sizes: [md]
      states: [enabled, offline, sensitive]
    UpstreamStatusCard:
      description: "上游健康卡：健康/降级/熔断/已下线 + 连续失败 + 恢复倒计时。"
      variants: [healthy, degraded, breaker, offline]
      sizes: [md]
      states: [default]
    AuditTable:
      description: "审计列表：时间/事件/使用者/工具/结果/敏感；行详情。"
      variants: [call, rbac-would-forbid]
      sizes: [md]
      states: [default, alert]
    AuditDetailDrawer:
      description: "单次调用详情：Key、参数摘要、脱敏、错误原文、safeMessage。"
      variants: [call, forbidden]
      sizes: [lg]
      states: [default]
      radius: "rounded.lg"
    ChangeTable:
      description: "变更记录：操作人/对象/动作/摘要/回滚入口。"
      variants: [update, revoke, rollback]
      sizes: [md]
      states: [default]
    RollbackDialog:
      description: "回滚确认：当前 vs 回滚后、受影响调用/Key、同等权重按钮。"
      variants: [dry-run, confirmed]
      sizes: [md]
      states: [default]
    BreakerStateCard:
      description: "熔断状态卡：closed/half-open/open + 连续失败 + 最近事件。"
      variants: [closed, half-open, open]
      sizes: [md]
      states: [default]
    BackupSummary:
      description: "备份摘要卡：下次执行/最近成功/最近失败。"
      variants: [ok, failed, running]
      sizes: [md]
      states: [default]
    KeyRevealDialog:
      description: "签发/轮换后的明文展示；只出现一次，复制 + 强提示。"
      variants: [issue, rotate]
      sizes: [md]
      states: [default]
    HealthChip:
      description: "顶栏健康 chip：运行中/不可达 + 工具数；顶栏唯一。"
      variants: [healthy, unreachable]
      sizes: [sm]
      states: [default]
    ReportCard:
      description: "报表图表卡：调用量/失败率/敏感触达/上游 P95。"
      variants: [trend, failure, sensitive, p95]
      sizes: [md]
      states: [empty, loading]
---

# MCP 网关 · Obsidian Glass (黑曜玻璃)

## 1. Overview & Color Palette Strategy
- **性格**：黑色玻璃 + 白色行动：沿用原项目的控制台语言。暗色优先，等宽数据，状态色克制。
- **亮色主题不是「白底反色」**：`primary.6` 在亮色下取墨色 `#111820`、在暗色下取白色 `#F2F5F8`，同一语义槽各自达标；不要把一个主题的主色直接搬到另一个主题。
- **60% Dominant**：`colors.neutral.bg-layout` 大背景 + `bg-container` 卡片 + `bg-elevated` 悬浮/选中面；层次靠边框与微妙明度差表达。
- **30% Secondary**：`text-primary/secondary/tertiary/disabled` 四级文字 + `border` / `divider` 构成骨架；`secondary` 只做次要标签/图表第二系列。
- **10% Accent**：`primary.6` 只给主操作与激活态；success/warning/error/info 只在状态反馈时出现。

## 2. Typography & Rhythm Layout
- **两套字体**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', sans-serif` 承载散文与标题；`'JetBrains Mono', 'SF Mono', Menlo, 'PingFang SC', monospace` 承载数字、ID、工具名、日志。
- **对齐**：表单标签桌面端右对齐（冒号对齐），窄屏上下堆叠；表格/列表中的纯数字一律右对齐。
- **间距**：所有间距从 spacing 模度取值；关联越近，间距越小；组间至少 24px。
- **无障碍**：正文对比度 ≥4.5:1，大字 ≥3:1；亮色不用纯黑字，暗色不用纯白字/纯黑底。

## 3. Interaction Dynamics & Flow Control
- **实现底座**：行为与无障碍原语用 **Radix UI**（`radix-ui` 已在依赖中），Basics 只包 token 化样式与 variants；不引入 Ant Design / MUI，避免第二套视觉体系与 token 打架。
- **足不出户**：预演用右侧抽屉、审计详情用抽屉、变更确认用模态；不跳页、不丢未保存状态。
- **即时反应**：可点击元素 200ms 内过渡到 hover；加载优先骨架屏，不用整页 spinner。
- **危险动作**：下线/吊销/回滚的确认按钮与取消同等权重，不用醒目主按钮诱导点击。

## 4. Edge Cases & Adaptation Layout
- **响应式**：桌面固定左侧栏 + 弹性工作区；移动端 4 tab + 更多，抽屉全屏化；表格在窄屏转卡片，禁止横向滚动。
- **文本溢出**：工具名/上游名截断 + Tooltip 全称；描述两行截断；数字右对齐。
- **空/慢/错**：空态有插图 + 解释 + 引导按钮；加载用骨架屏；失败保留结构 + 重试 + 出口。

## 5. Do's & Don'ts
- **DO**：颜色一律引用 token；圆角/间距只用模度；危险动作写清影响与可恢复路径。
- **DON'T**：不硬编码 hex；不把 secondary 当第二品牌色；不新增与既有语义重复的 token；不在单屏堆两个以上主操作。
