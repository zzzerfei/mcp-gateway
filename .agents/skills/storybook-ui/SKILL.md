---
name: storybook-ui
description: 在 Storybook 中生成或更新组件、模块、页面 —— 结合设计系统 DESIGN.md、高保真设计图（如有）、全景线框图（如有）与用户的自然语言描述，按 basics → composites → business → 模块 → 页面的顺序拼装，并用 chrome-devtools + storybook mcp 对照线框图与高保真图做走查验收。当用户说「生成组件 / 写 story / 做页面 / 把设计稿实现出来 / 更新组件库」时使用。属于 ai-native-workflow 阶段 4 的前端那条链。
---

# Storybook UI

**Goal**：结合设计系统 `DESIGN.md` + 对应的高保真设计（如有）+ 全景图的线框设计图
（如有）+ 用户需求自然语言描述（如有），在 Storybook 中生成或者更新对应的组件、
模块、页面。

## Workflow

0. **调用 `project-guide` skill 熟读整体项目架构，尤其是前端架构。**
   至少读到 [frontend-architecture.md](../project-guide/frontend-architecture.md)
   （组件三层 + 模块 + 对接层的分层与目录边界）和
   [code-standards.md](../project-guide/code-standards.md) 的各层准入检查表。

   **这一步不能跳。** 这个项目的分层约束靠目录边界和文档强制，代码里没有护栏拦着 ——
   不读就写，产出大概率能跑、也能过类型检查，但**放错层**，而这种错误 review 时最难
   发现，因为它看起来完全正常。

   本 skill 只负责**对接层以下**的那些层。对接层（唯一取数处）交给
   `page-integration`，别在这里写取数逻辑。

1. **将 `DESIGN.md` 中新增（或者更新）的三种类比组件生成出来。**
   如果 `DESIGN.md` 没有变化，请先更新设计系统（`design-system` skill），
   让用户确认之后再生成组件。

   三类组件对应本项目的组件三层目录：

   | `DESIGN.md` 分类 | 落到哪 | 约束 |
   | --- | --- | --- |
   | Basics | `components/basics/` | 最小单元，不懂领域 |
   | composites | `components/composites/` | 组合模式，不懂领域 |
   | business | `components/business/` | 懂领域，**不取数** |

2. **组件造完，这个 skill 就结束了。** 拼装成模块或页面、以及对接 api，是
   `page-integration` 的事，不在这里做。**不要产出页面级或场景级 story。**

   这条边界是踩出来的。原先的做法是先在 story 里把每个场景拼一遍（喂自造的 mock
   数据），再到 `pages/` 下按 route 拼一遍去接 api —— 于是**同一个页面被表达了两遍**，
   同一块屏幕在用到它的每个场景里各存一份。

   更贵的是 mock 那一半：**它的数据形状是自己编的，而真实形状属于 api**，两者之间
   必然要有一层转换 —— 而那层转换恰恰是两边测试都覆盖不到的。story 全绿、api 测试
   也全绿，错在中间。

   所以顺序是：**组件（这里）→ 拼装 + 对接（`page-integration`）→ 一次验收**。
   页面的形状跟着 api 的形状长，而不是先长出来再去适配。

3. **站在组件的维度适度增加对应的 transition 和 animation。**
   技术栈与「什么时候用 Motion、什么时候用纯 CSS」的取舍见
   [frontend-architecture.md](../project-guide/frontend-architecture.md) 的动效一节 ——
   不要自己引新库。注意 `prefers-reduced-motion` 已在 `styles.css` 里统一处理过。

## Acceptance Standards

1. **保证所有 types 检查、lint、单元测试、集成测试都通过。**

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test:stories     # story 交互测试（真实浏览器），约 30s
   ```

   循环期间用单文件跑得更快：
   `pnpm --filter @app/web exec vitest run --project=unit <file>`

   > **先确认「有没有设计产物」，不要默认没有。** 这几条验收标准都是条件句，
   > 而条件为假时它们会被整段跳过 —— 所以判错的代价是**静默的**：
   > 你会只按 `DESIGN.md` 实现出一个「颜色对了但信息结构不对」的页面，
   > 而且所有测试都是绿的。
   >
   > 判断方法（按顺序）：
   > 1. 看工单里有没有给**参考图的路径**（编排者应该给，通常在 `design-refs/`）；
   > 2. 没给就自己找：`ls design-refs/ docs/design/ 2>/dev/null`；
   > 3. 还是没有，**就直接问编排者「这个需求有没有线框图/高保真图」**，
   >    不要自己判定为「没有」然后跳过第 2、3 条。
   >
   > 线框图与高保真图**画在实时画布上**，sub-agent 的上下文里看不到它们，
   > 所以它们必须以**图片文件**的形式进到你手里。拿到路径后用 Read 工具看图 ——
   > 你能读图，不要只读文件名就当看过了。

2. **对着设计产物核对每个组件自己的规格。** 有线框图就核信息结构（这一行有几个槽、
   分组与折叠、三态长什么样），有高保真图就核样式（字体族用在哪、色条与徽章、
   圆角与间距是否只用档位、**亮暗两套都要过**）。

   **组件层能核的是"这一件对不对"，核不了"这一屏拼对了没有"。** 后者要等页面拼起来
   并接上真实数据 —— 那是 `page-integration` 的验收，见它的 Acceptance Standards。
   **不要为了在这里比对页面而去拼一个页面级 story**（理由见 Workflow 第 2 步）。

   逐项核对的方式，以及每项都要问"在不在"和"长得对不对"两个问题，见下面第 3 条。

3. **有高保真图就以它为样式的唯一真理标准**，用 `chrome-devtools` + storybook mcp
   逐个组件核对 —— 组件的 story 能把数据钉死，所以这里比的是纯粹的样式差异。

   **不要用外部脚本给自己打分。** 一个读 Storybook 页面算通过率的脚本会**假绿**：
   实测把 `Card.selected` 改成整块填充、删掉 3px 左边条（违反设计系统最要紧的一条
   纪律），脚本仍报满分，而同一处破坏 story 的 `play()` 立刻抓到 —— 开发服务器什么
   时候真的重算样式，从外面确认不了。**能钉住的规则写成 `play()` 断言**；真要用脚本
   做广度扫描，**先故意改坏一处证明它会失败**，否则那个百分比只是它自己的回声。

   同理，**一个从没失败过的断言不算守护**：新加测试后改坏被测代码验一遍。

   **每一项都问两个问题：「在不在」和「长得对不对」。** 前一个最容易被跳过 ——
   属性级的清单（「字体对吗」「颜色对吗」）天然假设了元素存在，于是**整块缺失的
   元素一条都不会被问到**。这是踩过的坑：清单全绿，而状态点、卡片边框根本没实现。

   与设计稿**有意偏离**的地方（比如设计稿是英文而产品用中文），在报告里记为
   「有意偏离」并说明理由 —— 但不要默默偏离。

   **整屏的还原度不在这里判**（那需要页面拼起来、接上真实数据），验收线与按区域
   枚举的方法见 `page-integration` 的 Acceptance Standards。

4. **如果用户自然语言描述了一些规则**，也需要验证实现出来的 storybook 组件和页面
   是满足规则的，可以借助 storybook mcp server 来验证。

5. **如果仅仅包含原型线框图**，不能完全照搬线框图的样式 —— 线框图其实只是一个信息的
   层级结构，并不是让你原班抄过来。需要发挥的包括：对应的 ICON、线框图中的不规则图形
   （如空状态展位图形等）转换为精美插图等。可以使用主流的 `react-icons`（本项目已装）
   或者使用 `openai-image-tools` skill 来生成素材。

## Storybook MCP 能做什么、不能做什么

MCP 让 agent 能读 story 索引、读组件文档、触发测试（`run-story-tests`），
但它**不能**直接点击输入 —— 交互本身写在 story 的 `play()` 里。

所以实际循环是：**写 `play()` → 调 `run-story-tests` → 读结果（含 a11y 违规）**。
取舍记录见 [ADR 0001](../../../docs/adr/0001-storybook-mcp-in-preview.md)。

## 两条容易踩的边界

- **`business/` 层不取数。** 它懂领域（知道什么是上游工具），但数据靠 props 进来。
  一旦在这里写了 `fetch` 或调 api，分层就破了 —— 那是对接层的活。
- **story 就是测试。** 每个组件的 `*.stories.tsx` 既是文档也是 `play()` 测试的载体，
  不要另建一份 `.test.tsx` 去测组件渲染。什么该进 `.test.ts` 见
  [testing.md](../project-guide/testing.md)。
