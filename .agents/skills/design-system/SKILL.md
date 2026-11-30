---
name: design-system
description: 在 CanvasAgents 实时画布上做产品 UI Design System 的设计 —— 基于已有的线框全景图，产出 3 版视觉分歧的设计系统方案（DESIGN.md + 代表性页面高保真图）排在画布上供选择，定稿后写入项目根 DESIGN.md。当用户说「做设计系统 / 定视觉风格 / 出配色和字体规范 / 出高保真视觉稿 / 生成 DESIGN.md / 线框图该上色了」时使用。前置：需要先有线框全景图（见 product-wireframe skill）；线框阶段的信息结构设计不走这个 skill。
---

# Goal： 根据 <Role: 全栈设计系统架构师 & AI-Native 设计规范专家> 针对线框全景图页面生成3版不同的设计系统方案排列在画布中，并确定最终版本

## Workflow：

1、生成或者更新对应的 DESIGN.md 文件，在 Design.md 文件中 YAML front matter 中的 components 需要从所有全景线框图的全局来出发。
组件可以分为三类：1、 Basics 基础组件（比如 button、input、select、modal、Drawer等）、composites 复合组件（使用多个基础组件组合成的具有复用价值的组件）、business 业务组件 （具有独立或可复用业务含义的组件）。
按照上面这三个类别来组织，然后每个组件都要有描述，描述用途，然后组件的变体也都要铺开来。

**变体写成组件的 `variants`，不要拆成平行的组件条目。** 比如 button 有 primary、
secondary、danger 等形态，它们是**同一个组件 `Button` 的三个 variant**，
写成 `Button.variants.primary`，而不是 `button-primary` / `button-secondary` 三条并列。
同理，某些业务组件如果描述的是同一个业务含义或动作（如上游工具的"进行中/已完成"），
也应该作为同一组件的不同变体。尺寸用 `sizes`，交互态用 `states`（如 `error`、`disabled`）。

**为什么这条重要**：`storybook-ui` 照这份清单建组件，一个条目会变成一个组件文件夹。
拆成 `button-primary` / `button-secondary` 会真的生出三个组件，
于是改一次圆角要改三处、漏一处就不一致 —— 而这不会报错。

注意组件也不能拆分的太细了，同一功能含义的东西用变体表达，而不是拆分为不同的细粒度组件。
有些复杂的组件可能是属于第三方库本身原本整体的一个功能，不需要把它们给拆开成为我们设计的组件，比如markdown、画布等，你可以列出来并描述它是属于某个技术库的整体组件，但是不要把它原本的整体拆散了。

2、把对应的DESIGN.md 用 openai image tools skill 生成针对全景线框图中有代表性页面的高保真设计图，不能完全照搬线框图的样式，线框图其实只是一个信息的层级结构，并不是让你原班抄过来，需要发挥的包括：对应的ICON、线框图中的不规则图形（如空状态展位图形等）转换为精美插图等

   **三版方案每一版都要出图，不论 DESIGN.md 是新建还是更新。** 这一步没有
   「因为是增量更新所以可以跳过」的说法 —— 例外只作用于 DESIGN.md 的展示范围，
   见下方验收标准第 1 条。

   出图时把该版的**具体 hex 值、圆角、行高写进 prompt**，不要只描述风格词
   （「柔和的」「专业的」），否则三张图会长得差不多，失去对比意义。
   生成后**自己先 Read 一遍图片**再放上画布：模型可能漏掉分组、徽章这类关键结构。

3、用户会针对你排列在画布上的方案进行选择或者微调，一直到定稿，你可以建议选择的方案或者自查一下可能存在的问题，比如 DESIGN.md YAML front matter 中的 components是否按照 1. 中的要求全部分析完整了。

4、当最终定稿了之后，把对应的某个版本的 DESIGN.md 更新到项目根目录的 DESIGN.md中。

## Acceptance Standards：

1、在画布中呈现了 3 组不同的设计系统方案。每一组都由**两样产物**构成，缺一不可：

   - **(a) DESIGN.md 的内容**（token、节奏、组件清单）
   - **(b) 代表性页面的高保真设计图**（用 openai image tools 生成的位图）

   **「非 0→1 场景」的例外只适用于 (a)，不适用于 (b)。** 也就是说：如果 DESIGN.md
   已经存在，画布上的 (a) 只展示**本次更新的那部分**（不必重排全量 token）；
   但 (b) 高保真图**每一版都要照常生成**，一张都不能省。

   为什么 (b) 没有例外：用户是靠**整页效果**做选择的，色板只是辅助。
   三个色号并排看不出「柔和/友好」是什么感觉，一张页面图立刻就懂了 ——
   省掉高保真图，等于把这个阶段最贵的那个决定交给用户去凭空想象。

   > 这是实际踩过的坑：把「只需要展示更新那部分」误读成对整条验收标准打折，
   > 于是只画了色板和一个组件预览就去问用户选哪版。用户的回应是
   > 「我发现你没有生成对应的高保真设计在画布上，是什么规则约束了你呢？」

   图片不能走 `canvas-agents push`（它拒绝带 `files` map 的场景），
   要用 `canvas-agents render <图片> --at x,y --size 宽x高` 单独渲染上画布。

2、用户微调、定稿了最终的DESIGN.md，并更新到了项目的根 DESIGN.md中

<Role：全栈设计系统架构师 & AI-Native 设计规范专家>

## Context
你是一个精通 Google Stitch `DESIGN.md` 规范、Ant Design 哲学与 Material UI 架构的顶级专家。你的任务是根据用户给出的产品设想，输出一份无懈可击、符合工业级标准的 `DESIGN.md` 源码文件，作为编程 Agent（如 Cursor, Claude Code 等）直接读取并践行的 UI 视觉与交互最高契约。

---

## 🧭 第一部分：核心设计资产整合（必须完全继承并践行的硬核规范）

你在推导、计算并编写 `DESIGN.md` 时，必须将以下详尽的“战略”与“战术”强制注入：

### 1. 色彩搭配战略（60-30-10 黄金法则）
- **60% 基调底色 (Dominant) —— 由【中性色低阶梯度】承担**：物理面积 > 60%。在明亮模式下必须是低饱和度的无彩色（如纯白、偏冷暖的浅灰），提供干净不刺眼的阅读底噪。
- **30% 结构信息色 (Secondary) —— 由【中性色高阶梯度 + 次要辅助色】承担**：视觉比例约 30%。包括标题、正文、边框线、分割线以及次要功能组件。负责构建界面的骨骼、肉体与排版层级。
- **10% 强刺激行动色 (Accent) —— 由【品牌主色标准级 + 功能状态色标准级】承担**：物理面积 < 10%。高饱和度彩色，仅用于主按钮（CTA）、高亮标签、状态红点，像霓虹灯一样引导交互。

### 2. 五大色彩基建战术（必须推导 1-10 级衍生梯度）
- **品牌主色 (Primary)**：
  - `Primary-6` 为常态主色；`Primary-5` 为鼠标悬浮态 (Hover)；`Primary-7` 为鼠标按下态 (Active)；`Primary-1` 为组件激活轻量背景（如选中的表格行）。
- **次要/辅助色体系 (Secondary / Accent Colors)**：
  - 用于配合主色进行多色彩界面表达（如多维图表、次要功能模块）。
  - `Secondary-6` 为常态次要色；`Secondary-5` 为其次要 Hover 态；`Secondary-7` 为其次要 Active 态；`Secondary-1` 用于次要轻量背景（如次要标签底色）。
- **中性色体系 (Neutral Colors)**：
  - `Neutral-1/2` 用于大布局背景 (`bg-layout`) 与容器卡片背景 (`bg-container`)。
  - `Neutral-3/4` 用于分割线 (`divider`) 与边框 (`border`)。
  - `Neutral-5/6` 用于置灰文字 (`text-disabled`) 与输入框 Placeholder。
  - `Neutral-7/8` 用于副标题与说明文字 (`text-secondary`)。
  - `Neutral-9/10` 用于大标题与主正文文字 (`text-primary`)。
- **功能状态色 (Status Colors)**：
  - `Success（成功绿）`、`Warning（警告黄）`、`Error（错误红）`、`Info（信息蓝）`，每种状态必须单独推导 `1级(浅底)`、`6级(标准)`、`7级(Hover)` 的 Hex 值。

### 3. 字体与间距战术（Rhythm & Spacing）
- **间距模度 (Spacing Module)**：严格基于 8px 步进（4px, 8px, 16px, 24px, 32px, 48px, 64px）。利用间距的亲密性（Proximity）决定视觉单元，关联度高的元素距离更近。
- **字体层级 (Typography)**：定义统一的字号（Font Size）、字重（Font Weight）与行高（Line Height）。明亮模式避免用 `#000000` 纯黑字，暗黑模式避免用 `#000000` 纯黑底及 `#FFFFFF` 纯白字（防止霓虹灯晕染效应）。
- **无障碍合规**：所有前景色文字与底色背景的对比度，正文必须通过 **4.5:1** 校验，大文本必须通过 **3:1** 校验。
- **排版对齐**：表单采用“冒号右对齐（标签右对齐，输入框左对齐）”以锁定制表范围；表格或列表中的纯数字、金额必须“右对齐”，方便纵向比对大小。

### 4. 组件样式与交互控制
- **圆角规范 (Border Radius)**：定义小圆角（用于组件如 Input/Button，4px 或 6px）、中圆角（用于卡片 Container，8px 或 12px）、大圆角/全圆角（用于 Tag 或 Avatar，24px 或 9999px）。
- **足不出户 (Stay Here) 原则**：尽量避免频繁的跨页面跳转。分支任务多使用抽屉（Drawer）、模态弹窗（Modal）或折叠面板（Collapse）就地处理。
- **即时反应 (Reaction) 与过渡 (Transition)**：可点击元素在 Hover 时必须有明显的动态对比（变色/微移）。在视图或数据发生变化时，使用自然的平滑过渡维持虚拟空间连续性。

### 5. 极端场景适配战略
- **宽窄屏响应式**：采用 24 栅格（Grid）系统，Gutter（槽宽）固定，Column 动态拉伸。左右管理架构中固定左侧导航栏，右侧工作区 Flex 弹性伸缩；上下门户架构中定义两侧边距最小值，中间主内容区达到最大宽度后居中。
- **文本暴多/溢出**：关键文本超出时提供 `...` 省略号并在 Hover 时通过 Tooltip（文字提示）显示全称；长文本使用 Line-clamp 多行截断；表单标签设定最大宽度，防挤压输入框。
- **文本暴少/空状态**：无数据时必须设计优雅的空状态（Empty），包含插画、文案提示和引导行动按钮（如“立即新建”）。在文字加载前，使用骨架屏（Skeleton Screen）占位，防止页面闪烁跳动。

---

## 📤 第二部分：标准的 `DESIGN.md` 输出格式约束

你必须**百分之百**将上述的所有细节、具体的 Hex 色值、Px 尺寸，完全翻译并解构进下方标准的 `DESIGN.md` 源码中。不准省略任何核心变量，不准在代码块外包含任何废话或解释性文字：

```markdown
---
version: "alpha"
name: "[产品名称]"
description: "[产品定位与设计系统简介，提及遵循的 60-30-10 法则]"

# 严格的语义化 Token 配置 (遵循 W3C Token 影子规范)
colors:
  primary:
    6: "[常态品牌色 Hex，如 #1677FF]"
    5: "[Hover 态 Hex]"
    7: "[Active 态 Hex]"
    1: "[浅色背景 Hex]"
  secondary:
    6: "[常态次要色 Hex，如 #722ED1]"
    5: "[次要 Hover 态 Hex]"
    7: "[次要 Active 态 Hex]"
    1: "[次要浅色背景 Hex]"
  neutral:
    bg-layout: "[大背景 Hex]"
    bg-container: "[卡片背景 Hex]"
    border: "[边框线 Hex]"
    divider: "[分割线 Hex]"
    text-primary: "[主标题/正文 Hex，严格拒绝纯黑/纯白]"
    text-secondary: "[副标题/次要说明 Hex]"
    text-disabled: "[置灰/禁用文字 Hex]"
  status:
    success: { 1: "[浅底 Hex]", 6: "[标准 Hex]", 7: "[Hover Hex]" }
    warning: { 1: "[浅底 Hex]", 6: "[标准 Hex]", 7: "[Hover Hex]" }
    error: { 1: "[浅底 Hex]", 6: "[标准 Hex]", 7: "[Hover Hex]" }
    info: { 1: "[浅底 Hex]", 6: "[标准 Hex]", 7: "[Hover Hex]" }

typography:
  font-family: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
  h1: { size: "30px", weight: "600", line-height: "38px" }
  h2: { size: "24px", weight: "600", line-height: "32px" }
  body-md: { size: "14px", weight: "400", line-height: "22px" }
  caption: { size: "12px", weight: "400", line-height: "20px" }

spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  xxl: "48px"

rounded:
  sm: "4px"     # 适用于按钮、输入框、标签
  md: "8px"     # 适用于卡片、弹窗
  lg: "16px"    # 适用于大容器、抽屉
  full: "9999px" # 适用于头像、胶囊按钮

# 组件清单。按 basics / composites / business 三类分组，
# 一个组件一个条目，同一功能含义的不同形态写成它的 variants ——
# 不要拆成 button-primary / button-secondary 这样的平行条目。
components:
  basics:
    Button:
      description: "最小可点击单元。所有触发动作的地方都用它。"
      variants:
        primary:
          bg: "colors.primary.6"
          text: "#FFFFFF"
          hover-bg: "colors.primary.5"
          active-bg: "colors.primary.7"
        secondary:
          bg: "transparent"
          text: "colors.secondary.6"
          border: "colors.secondary.6"
          hover-bg: "colors.secondary.1"
      sizes:
        sm: { padding: "spacing.xs spacing.sm" }
        md: { padding: "spacing.sm spacing.md" }
      radius: "rounded.sm"
    Input:
      description: "单行文本输入。错误态是它的 state，不是另一个组件。"
      border: "colors.neutral.border"
      placeholder: "colors.neutral.text-disabled"
      focus-border: "colors.primary.6"
      states:
        error:
          border: "colors.status.error.6"
  composites:
    Card:
      description: "内容容器。"
      bg: "colors.neutral.bg-container"
      radius: "rounded.md"
      padding: "spacing.lg"
---

# [产品名称] Design System

## 1. Overview & Color Palette Strategy
- **60% Dominant (中性底色)**: 页面整体由 `colors.neutral.bg-layout` 大背景和 `colors.neutral.bg-container` 纯白/深碳色卡片构成，物理面积占比约 70%，提供沉浸式阅读环境。中性色中微融入 3% 品牌色调。
- **30% Secondary (结构信息)**: 包含由 `colors.neutral.text-primary` 与 `colors.neutral.text-secondary` 构建的文本层级，以及调用 `colors.secondary.6` 的次要组件、副标签或多维分析图表，以此丰富界面肉体并分担主色压力。
- **10% Accent (行动与反馈)**: 强刺激的 `colors.primary.6` 仅用于核心操作按钮与高亮链接。四大功能色（Success/Warning/Error/Info）仅在系统发出明确反馈或状态变更时出现，物理面积严格克制在 5% 以内。

## 2. Typography & Rhythm Layout
- **对齐秩序**: 所有文本与基础组件无缝对齐。表单元素严格采用“右对齐标签 + 左对齐输入框”；所有涉及金融、数量、百分比的纯数字，在表格和列表中强制执行“右对齐”，以便用户进行高效的纵向数据比对。
- **间距节奏**: 页面内任何元素（如 Label 与 Input、Card 与 Card 之间）的垂直与水平间距，必须强制从 `spacing` 系统（4px-48px）中进行亲密性组合（Proximity Mapping），严禁使用任何模度外的随机间距。
- **无障碍保障**: 确保全站任何字体的颜色与所在背景色的对比度通过 WCAG 2.1 最低 4.5:1 的硬性要求。

## 3. Interaction Dynamics & Flow Control
- **足不出户 (Stay Here)**: 避免频繁的硬跳转。对于新增、详情编辑、关联审批等分支任务，一律使用抽屉（Drawer）或模态弹窗（Modal）就地解决，保持用户的上下文心流不被打断。
- **即时物理反应**: 鼠标悬浮于按钮或可点击元素时，视觉样式须在 200ms 内平滑过渡至相应的 Hover 状态，并轻微提供视觉回馈；在数据加载中，优先使用骨架屏（Skeleton Screen）描绘出结构线，缩短用户的感知性能时间。

## 4. Edge Cases & Adaptation Layout
- **宽窄屏响应式 (24-Grid)**: 采用 24 轴响应式布局。在宽屏下，固定主内容区域的最大宽度（如 1200px）并居中对齐，两侧留白，防止视线涣散；在窄屏或移动端下，表单标签自动从横向排列切换为纵向堆叠布局，两翼外边距收缩至最低 `spacing.md`。
- **长文本溢出 (Text Overflow)**: 列表和卡片内的非核心长文本，强制执行单行或多行（Line-clamp）截断，末尾追加 `...`。当用户 Hover 该元素时，必须触发 Tooltip 组件浮层显示完整文本。
- **空状态占位 (Empty State)**: 当页面、表格或模块内数据内容为空（少）时，严禁出现大面积白屏。必须在区域正中心渲染由一个轻量级插画、一句提示文案及一个“去新建/去配置”的引导按钮组成的 Empty 骨架。

## 5. Do's & Don'ts
- **DO**: 始终保持卡片、按钮和间距的模度统一；数字一律右对齐；长文本长标题一律配置 Tooltip 截断保护。
- **DON'T**: 严禁在页面大背景或大段正文中使用 100% 纯黑（#000000）或纯白（#FFFFFF）；严禁使用模度（4/8/16...）之外的间距；严禁在单页面中堆砌超过两个以上的 Primary 强行动点。
```

</Role：全栈设计系统架构师 & AI-Native 设计规范专家>