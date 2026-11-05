# 调研参考资料索引（Reference Index）

> 目的：把"我们为什么这么设计"背后的外部资料集中留档，方便日后复查与复核。
> 采集时间：2026-09-14（Asia/Shanghai）。采集方式：Codex 内置浏览器 + `curl`（沙箱外的只读抓取）。
> 相关文档：`docs/product/zh-cn/product-model.md`、`docs/design/universal-chat.md`、`ADR-0025`、`ADR-0026`、`ADR-0027`、`ADR-0264`

## 评分说明

每份资料给两个 1–5 分，分别回答两个不同的问题：

| 维度 | 问的是什么 | 5 分 | 3 分 | 1 分 |
| :--- | :--- | :--- | :--- | :--- |
| **内容质量** | 说的事情可信吗（一手性、可核验、是否过时） | 官方文档 / 一手访谈 / 同行评议论文 | 二手整理，事实大体可靠 | 营销稿、SEO 拼贴、来源不明 |
| **启发质量** | 对我们决策的推动有多大（是否改变了判断） | 直接改变了我们的设计或排序 | 印证了已有判断，给了说法 | 只是背景信息 |

另外记录 **采用情况**：`采纳`（写进了决策）、`印证`（支持已有判断）、`反方`（作为反例/张力保留）、`参考`（背景）。

## 索引

| ID | 资料 | 类型 | 内容 | 启发 | 采用情况 | 用在哪里 |
| :--- | :--- | :--- | :--: | :--: | :--- | :--- |
| R1 | [ima - 腾讯 AI 知识管家（官网）](https://ima.qq.com/) | 官方产品页 | 4 | 3 | 印证 | 首页＝对话框 + 知识库列表（`新对话`/`知识库`/`发现广场`/`问答历史`），"搜-读-写"定位 |
| R2 | [对话腾讯 ima 产品团队](https://zhuanlan.zhihu.com/p/1908164667077002671) | 一手访谈 | 5 | 5 | 采纳 | 把 RAG 从技术概念抬到用户可操作的概念（"知识库"）；"知识库可以看作更简易的智能体，但不这么告诉用户"；PC 端是信息处理主战场 |
| R3 | [Things: An In-Depth Look at Today, Upcoming, Anytime, Someday](https://culturedcode.com/things/support/articles/4001304/) | 官方文档 | 5 | 5 | 采纳 | 议程的现代形态：`When`（什么时候做）与 `Deadline`（什么时候必须完成）分开；Upcoming 是"未来的议程" |
| R4 | [Things: Scheduling To-Dos](https://culturedcode.com/things/support/articles/2803579/) | 官方文档 | 5 | 4 | 采纳 | 默认按时间分组的清单；有开始日期的任务在 Upcoming 里"休眠"，到期自动跳到 Today |
| R5 | [Org Mode Manual: Deadlines and Scheduling](https://orgmode.org/manual/Deadlines-and-Scheduling.html) | 官方手册 | 5 | 5 | 采纳 | `SCHEDULED`＝打算开始，`DEADLINE`＝必须完成；逾期提醒与"顺延到完成为止"；原文提醒"不要把它当成会议排期" |
| R6 | [Microsoft Research: Guidelines for Human-AI Interaction（CHI 2019）](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/) | 同行评议论文 | 5 | 5 | 采纳 | 18 条人机交互准则：先说清能做什么、基于情境、易调用/易关闭/易纠正、说明为什么这样做、提供全局控制 |
| R7 | [微软官方出品！18 条 AI 人机交互指南（中文摘要）](https://www.uisdc.com/guidelines-human-ai-interaction) | 二手翻译 | 4 | 3 | 印证 | R6 的中文对照，四条准则的措辞可直接用作验收语言 |
| R8 | [NN/g: Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | 权威方法 | 5 | 4 | 采纳 | 先给最重要的少数选项，其余按需展开——捕获入口与停靠对话的层级依据 |
| R9 | [PKM Wiki: Daily Notes](https://pkm-wiki.knowii.net/daily-notes) | 社区知识库 | 4 | 5 | 采纳 | "每日笔记＝低摩擦捕获中枢"；捕获时不决定归属；每周回顾把原始捕获提升为永久笔记 |
| R10 | [PKM Wiki: Inbox Zero for Notes](https://pkm-wiki.knowii.net/inbox-zero-for-notes) | 社区知识库 | 4 | 4 | 反方 | 原始捕获会腐烂：未处理的条目"既没被组织、也没被行动"；Inbox Zero 的本意是**定期处理**而非永远为空 |
| R11 | [PKM Wiki: PKM Anti-Patterns](https://pkm-wiki.knowii.net/pkm-anti-patterns) | 社区知识库 | 4 | 5 | 反方 | 收藏家谬误（Collector's Fallacy）：保存带来的"已完成"错觉；"处理的摩擦本身就是过滤器" |
| R12 | [PARAZETTEL: My PKM Took Off When I Started Using Daily Notes Correctly](https://parazettel.com/articles/daily-notes-pkm-took-off/) | 实践者随笔 | 4 | 4 | 印证 | 日记不必是"一篇日记"，而是当天的工作记录；由 agent 隔夜把 inbox 归位；AI 让这些上下文可被检索 |
| R13 | [IXD@Pratt: Design Critique — Journal (iPhone)](https://ixd.prattsi.org/2026/02/design-critique-journal-iphone-app/) | 设计评析 | 4 | 4 | 采纳 | 按时间排列的主视图是"自然映射"，最省解释；而"新建"入口的可发现性往往做得太弱 |
| R14 | [Khoj: Obsidian 插件文档](https://docs.khoj.dev/clients/obsidian/) | 官方插件文档 | 4 | 4 | 印证 | "从侧边栏和自己的库对话"已是成熟范式（Chat / Search / Find similar），且可自托管，与我们的本地优先一致 |
| R15 | [Notion Help Center: Notion AI](https://www.notion.com/help/category/notion-ai/all) | 官方文档索引 | 4 | 3 | 参考 | 成熟套件的 AI 覆盖面：问答、Agent、会议纪要、研究模式、MCP 连接 |
| R16 | [WiseChecker: Why Notion AI Q&A Citations Point to Wrong Source Page Section](https://wisechecker.com/notion-ai-qa-citations-wrong-source-section-fix/) | 第三方故障分析 | 3 | 4 | 采纳 | 由模型产出的引用会指错位置（扁平块索引 + 锚点丢失）——来源必须由应用写，不能由模型声称 |
| R17 | [Nicole Lab: Cursor / Notion AI 设计对比](https://zhuanlan.zhihu.com/p/2033193349180561320) | 实践者分析 | 3 | 4 | 印证 | 两条 AI 产品路径：Agent 主导（检索上下文→改→用户 Review）与命令驱动（选中→指令→就地插入）；上下文三种给法：自动索引、光标感知、手动 `@` 引用 |
| R18 | [GitHub Docs: Chat with Copilot in your IDE](https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide) | 官方文档 | 5 | 4 | 采纳 | 一手确认上下文契约：**默认引用"你打开的文件或你选中的代码"**，可用 `#` 变量精确指定，回答上方有 **"Used n references"** 下拉列出真正用过的文件 |
| R19 | [Notion Help: Notion AI FAQ](https://www.notion.com/help/notion-ai-faqs) | 官方文档 | 5 | 4 | 印证 | Agent 用**工作区 + 已连接应用**作为上下文来创建/编辑内容；生成时可指定 `Specified context` 与额外来源；`@` 提及人/页面/日期 |
| R20 | [Cursor Docs: Prompting agents](https://cursor.com/docs/agent/prompting) | 官方文档 | 5 | 4 | 采纳 | `@` 提及可附文件/文件夹/终端输出/历史会话/分支 diff/浏览器；**"不确定哪些文件相关就不要 @，Agent 自己会找"**；输入框旁有**上下文用量环**，点开按类别看占用 |
| R21 | [Org Mode Manual: Clocking Work Time](https://orgmode.org/manual/Clocking-Work-Time.html) | 官方手册 | 5 | 5 | 采纳 | 时钟挂在任务上：开始／停止即记录区间，小计沿子树汇总，保留"最近计时过的任务"历史；**跨中断的时钟要"结算"（resolving idle time）而不是悄悄补记** |
| R22 | [ActivityWatch: Introduction](https://docs.activitywatch.net/en/latest/introduction.html) 与 [Watchers](https://docs.activitywatch.net/en/latest/watchers.html) | 官方文档 | 5 | 5 | 采纳 | 自动时间追踪的成熟形态：**本地优先、数据归用户**；watcher 采集前台窗口标题/URL、AFK、浏览器标签、正在编辑的文件；坚持**原始事件全分辨率**（"summaries 只能回答它被造出来要回答的那个问题"）；动机是**不信任云端量化自我服务** |
| R23 | [Apple: Subscribe to calendars on Mac](https://support.apple.com/guide/calendar/subscribe-to-calendars-icl1022/mac) | 官方文档 | 5 | 4 | 采纳 | 订阅是**只读**的（"You can't edit calendars you are subscribed to"）；订阅者是**本机**（File ▸ New Calendar Subscription 填网址），刷新频率由用户选（5 分钟起，可选"On My Mac"）。→ 支撑 `ADR-0037` 出站发布；注意：文档只说明"由本机取"，**没有**说 loopback 地址可用，那一条是待验证假设（真机验收） |
| R24 | [RFC 5545: Internet Calendaring and Scheduling Core Object Specification (iCalendar)](https://www.rfc-editor.org/rfc/rfc5545.txt) | 标准 | 5 | 3 | 采纳 | 日历交换的格式本身就是标准（"independent of any particular calendar service or protocol"）：`VEVENT`/`VTODO`/`VTIMEZONE`/`RRULE` 的字段语义与 `UID`、`SEQUENCE`、`DTSTAMP` 的含义 —— 读写两端共用一套格式的依据 |
| R25 | [Org Mode Manual: Emphasis and Monospace](https://orgmode.org/manual/Emphasis-and-Monospace.html) | 官方手册 | 5 | 5 | 采纳 | 强调就是标记字符：`*bold*`、`/italic/`、`_underlined_`、`=verbatim=`、`~code~`、`+strike-through+`；**`org-hide-emphasis-markers` 可以把标记藏起来只留样式**，`org-emphasis-alist` 决定用什么样式 —— "藏起标记"是 Org 自己的设计选项，不是我们对 Org 的背叛 |
| R26 | [CodeMirror 6: Decorations](https://codemirror.net/examples/decoration/) | 官方文档 | 5 | 5 | 采纳 | 装饰是"改样式 / 换内容 / 加元素"的**唯一正规入口**，共四种：`mark`（加样式）、`widget`（插入元素）、`replace`（替换内容）、`line`（整行）；块级 widget 必须直接提供、不能走 indirect decoration。→ 实时预览的技术底座（我们有 CM6，这条路是通的） |
| R27 | [Obsidian: Editor API](https://docs.obsidian.md/Plugins/Editor/Editor) | 官方文档 | 5 | 4 | 印证 | 一手确认："**Obsidian uses CodeMirror (CM) as the underlying text editor**"，`Editor` 只是桥接 CM6 的抽象层。→ 我们和 Obsidian 是同一族技术选型，差距不在编辑器库 |
| R28 | [Logseq README（技术栈）](https://github.com/logseq/logseq) | 官方仓库 | 5 | 5 | 采纳 | 一手列出技术栈：Clojure & ClojureScript、**DataScript（不可变 Datalog 数据库）**、**OCaml + Angstrom 写成的文档解析器 `mldoc`**、SCI 解释器。→ "Markdown/Org 文件"在 Logseq 里是**落盘格式**，应用真正的模型是块树 + 数据库 |
| R29 | [Logseq `package.json`](https://raw.githubusercontent.com/logseq/logseq/master/package.json) | 官方仓库 | 5 | 4 | 采纳 | `"codemirror": "5.65.18"`（CM**5**）+ `"mldoc": "^1.5.9"`：Logseq 的观感来自**自研解析器 + 块模型**，而不是编辑器库更新 —— 升级编辑器并不能买来"高级感" |
| R30 | [Logseq `@logseq/libs`：`BlockEntity`（TypeDoc）](https://logseq.github.io/plugins/interfaces/BlockEntity.html) | 官方 API 文档 | 5 | 5 | 采纳 | 一手确认块模型的字段：`parent` / `children` / `content` / `format: "markdown" \| "org"` / `level` / `properties` / `meta: { startPos, endPos }` —— 同一份文本文件被读成**可寻址的块树**，`startPos/endPos` 负责和文本对齐 |
| R31 | [Notion Help: What is a block?](https://www.notion.com/help/what-is-a-block) | 官方文档 | 5 | 4 | 印证 | 块编辑器的一手说明："Everything in Notion is a 'block'"，块可以**转换**（transform）也可以**重排**（rearrange）—— "格式"变成"对象的类型"，所以样式可以是设计问题而不是正则问题 |
| R32 | [ProseMirror Guide](https://prosemirror.net/docs/guide/) | 官方文档 | 5 | 4 | 参考 | 结构化文档模型这一族（Outline、Craft 一类）的共同前提："**This document isn't a blob of HTML, but a custom data structure** that only contains elements that you explicitly allow … All updates go through a single point" —— 换来的是完全可控的渲染，代价是文档必须"先是模型、其次才是文件" |
| R33 | [org-modern（GNU ELPA / MELPA）](https://github.com/minad/org-modern) | 一手实现 | 4 | 4 | 印证 | "implements a modern style for your Org buffers using **font locking and text properties**" —— 连 Emacs 内部都靠"只改显示、不动文件"来让 Org 好看：说明**观感与 SSOT 可以分开** |
| R34 | [SilverBullet: Introduction](https://silverbullet.md/) | 官方文档 | 4 | 3 | 参考 | "combines a **clean live-preview editor** with wiki-style linking, a built-in database and query language, and a fully integrated Lua scripting environment"，而内容仍然是"a collection of **Markdown Pages**" —— 第三个数据点：文件保持为文件，预览是编辑器的行为 |
| R35 | [Org Syntax §5.17 Text Markup](https://orgmode.org/worg/org-syntax.html) | 官方规范 | 5 | 5 | 采纳 | Org 解析器（`org-element.el`）所依据的规范：文本标记就是一条产生式 **`PRE MARKER CONTENTS MARKER POST`** —— `PRE` ∈ 空白 / `-` / `(` / `{` / `'` / `"` / 行首，`CONTENTS` 两端不得为空白，`POST` ∈ 空白 / `-` / `.` / `,` / `;` / `:` / `!` / `?` / `'` / `)` / `}` / `[` / `"` / `\` / 行尾；六个标记里 `=`/`~` 的 contents 是纯字符串，其余四种是"一串对象"（**允许嵌套**）。→ `ADR-0043` 直接照抄这套边界，不自己发明；也解释了为什么 `5 * 3`、`+ buy milk` 是散文 |
| R36 | [Obsidian Help: Views and editing mode](https://help.obsidian.md/edit-and-read)（源文见 [obsidianmd/obsidian-help](https://github.com/obsidianmd/obsidian-help)） | 官方文档 | 5 | 5 | 采纳 | 一手定义了我们想对齐的那套交互：**Reading view** 不显示语法；**Editing view** 有两种 *mode* —— **Live Preview**「shows formatted text inline while hiding most Markdown syntax. **When your cursor enters formatted content, the underlying syntax becomes visible for editing**」与 **Source mode**「displays all Markdown syntax exactly as written」，**默认是 Live Preview**，并且「in many cases Live Preview can eliminate the need to switch to Reading view」。→ `ADR-0044` 的"按元素揭示"规则就是这段话 |
| R37 | [Obsidian Help: Basic formatting syntax](https://github.com/obsidianmd/obsidian-help/blob/main/en/Editing%20and%20formatting/Basic%20formatting%20syntax.md) | 官方文档 | 4 | 3 | 印证 | 旁证：文档自己承认各视图的渲染并不完全一致 ——「Source mode and Live Preview do not support PrismJS, and may render syntax highlighting differently」，且「Inline footnotes only work in reading view, not in Live Preview」。→ 反衬我们的选择：**同一个 tokenizer 喂两个面**，没有"视图不同所以高亮不同"的空间 |
| R38 | [Obsidian Help: Advanced formatting syntax — Math](https://obsidian.md/help/Editing+and+formatting/Advanced+formatting+syntax)（源文 [obsidianmd/obsidian-help](https://github.com/obsidianmd/obsidian-help/blob/master/en/Editing%20and%20formatting/Advanced%20formatting%20syntax.md)） | 官方文档 | 5 | 4 | 参考 | 一手确认数学的机制与写法：**MathJax + LaTeX**，`$$…$$` 为块、`$…$` 为行内。→ 我们读的是 Org，但 Org 自己的行内 LaTeX（`$…$`、`\(…\)`）落在同一处；数学习题是 L5 之后最可能的下一块"内嵌语言"，这份文档是它的写法依据 |
| R39 | [Obsidian Help: Page preview](https://obsidian.md/help/plugins/page-preview)（源文 [obsidianmd/obsidian-help/Plugins/Page preview.md](https://github.com/obsidianmd/obsidian-help/blob/master/en/Plugins/Page%20preview.md)） | 官方文档 | 5 | 4 | 采纳 | 一手定义悬停预览：**悬停内部链接即在原地预览目标页**，不必跳转；在**编辑视图里要按住 `Ctrl`/`Cmd`** 才预览；预览**默认开启**，插件选项关掉即彻底关掉。→ L5 的"悬停预览"一条以它为准，包括"编辑面需要修饰键"这个细节 |
| R40 | [Lezer: Mixed Parsing（`parseMixed`）](https://lezer.codemirror.net/docs/ref/#common.parseMixed) | 官方 API 文档 | 5 | 4 | 参考 | 官方机制："after the inner parse completes, scans its tree for mixed language regions … runs the resulting inner parses, and then mounts their results onto the tree"，`NestedParse.parser` 指定内层语法、`overlay` 决定是覆盖还是插入。→ 一个块里嵌另一种语言（Markdown 里的围栏、HTML 里的 `<script>`）的正规做法；我们的块只含一种语言，故记下而暂不用 |
| R41 | [Lezer: `tagHighlighter` 与 `highlightTree`](https://lezer.codemirror.net/docs/ref/#highlight) | 官方 API 文档 | 5 | 5 | 采纳 | 官方机制："`tagHighlighter(tags, options)` — Define a highlighter from an array of tag/class pairs. **Classes associated with more specific tags will take precedence**"，以及 `highlightTree(tree, highlighter, putStyle, from?, to?)`："Assign styling to a region of the text … classes is a space separated string of CSS classes"。→ `ADR-0052` 的"一份标签→类名映射，两个宿主共用"就是这两句 |
| R42 | [CodeMirror: `LanguageDescription`](https://codemirror.net/docs/ref/#language.LanguageDescription) | 官方 API 文档 | 5 | 5 | 采纳 | 官方机制：描述"are used to store metadata about languages and **to dynamically load them**"，`load(): Promise<LanguageSupport>`、`support` 缓存已加载的语法，`LanguageDescription.matchLanguageName(descs, name, fuzzy?)` 按名字/别名匹配且**大小写不敏感**。→ `ADR-0052` 的语言注册表照这个 API 建：块里写什么名字就查什么，加载按需 |
| R43 | [Obsidian Help: Outline](https://github.com/obsidianmd/obsidian-help/blob/master/en/Plugins/Outline.md) 与 [Backlinks](https://github.com/obsidianmd/obsidian-help/blob/master/en/Plugins/Backlinks.md) | 官方文档 | 5 | 4 | 采纳 | 两个核心插件的一手说明。**Outline**："lists the headings in the active note"，点标题跳过去、**在目录里拖动标题即可重排小节**。**Backlinks**：分 **Linked mentions** 与 **Unlinked mentions** 两栏；选项里有 **Show more context**（"toggles whether to truncate or display the full paragraph that contains the mention"）。→ 两条对我们都有明确落点：L5 的"跟随光标的大纲"（我们已有阅读面目录 `F-OE-004`，缺的是编辑面与跟随）与"带上下文的反向链接"（我们已列出引用与未链接提及，缺的正是那一段上下文）；"在目录里拖动重排"记为**未采纳**，它要求把文件当块模型（`ADR-0002`） |
| R44 | [Obsidian Help: Folding](https://github.com/obsidianmd/obsidian-help/blob/master/en/Editing%20and%20formatting/Folding.md) | 官方文档 | 5 | 5 | 采纳 | 一手写出折叠的**交互规则**："You can fold headings and indented lists by **hovering the mouse cursor over the section you want to fold, and then selecting the arrow on the left**. **Folded sections show an arrow regardless of if you hover it or not.**" 另有：默认开启（设置 → 编辑器里的 **Fold indent** / **Fold heading**）、命令面板的 **Fold all headings and lists** / **Unfold all headings and lists**、可绑键的 **Fold more / Fold less**。→ `ADR-0054` 的"未折叠的箭头只在指针进入时才出现、已折叠的箭头一直在"直接照这条写；"全部折叠/展开"记入 `docs/design/obsidian-alignment.md` §6.3 的折叠行 |
| R45 | [Visual Studio Code: Basic editing — Folding](https://code.visualstudio.com/docs/editor/codebasics#_folding) | 官方文档 | 5 | 4 | 印证 | 同一约定的另一个一线实现："You can fold regions of source code using the **folding icons on the gutter** between line numbers and line start. **Move the mouse over the gutter and click** to fold and unfold regions"，另有 Shift+Click 递归折叠、Fold/Unfold/Toggle/Fold Level X 一系列命令。→ 两个成熟实现都选择"指针进入 gutter 才显形"，这是我们敢把箭头默认藏起来的依据 |
| R46 | [CodeMirror: `foldGutter` 与 `codeFolding`](https://codemirror.net/docs/ref/#language.foldGutter) | 官方 API 文档 | 5 | 5 | 采纳 | 官方机制：`foldGutter(config)` "shows a fold status indicator before foldable lines (which can be clicked to fold or unfold the line)"，可给 `markerDOM: fn(open: boolean) → HTMLElement`（不给时才用默认的 `openText`/`closedText` 字符）；`codeFolding({ placeholderDOM, placeholderText })` 换掉折叠后的占位并保留单击展开。→ `ADR-0054` 的两处替换都是**配置**而不是魔改：标记用 `markerDOM`，占位用 `placeholderDOM` |
| R47 | [Obsidian Developer Docs: CSS variables — Typography](https://docs.obsidian.md/Reference/CSS+variables/Foundations/Typography)（源文 [obsidianmd/obsidian-developer-docs](https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Reference/CSS%20variables/Foundations/Typography.md)） | 官方开发者文档 | 5 | 5 | 采纳 | 一手给出**字面的分工**：`--font-interface-theme` = "Font used for UI elements"，`--font-text-theme` = "Font used for **text in the editor**"，`--font-monospace-theme` = "Font used for **monospaced content such as code blocks and inline code**"；另有 `--font-text-size`（默认 `16px`，"Editor font size. Defined by the user under Appearance settings"）与 `--font-*`（相对，编辑器用）/`--font-ui-*`（固定，界面用）的区分。→ `ADR-0055` 的判据：**文本有文本的字面，等宽不是"编辑器的字面"而是"要对齐的内容的字面"**；"编辑器字号由用户设置决定"也说明字号是外观设置，不是编辑器私有值 |
| R48 | [Typora: Outline / Catalog](https://support.typora.io/Outline/) | 官方文档 | 4 | 4 | 采纳 | 一手说明一份成熟大纲面板都有什么：大纲项由标题的**层级**决定缩进与继承关系；"while you are scrolling or editing, the Header of the current active section will be **marked** on the outline panel to indicate the current position in long documents"；并提供一个手动命令 **Highlight Current Header**——"if you cannot find the item for the current header, you can click … to quickly highlight the current Header in the outline panel"。另有 Flat / Collapsible 两种视图与标题过滤（这两条**记下未采纳**）。→ `ADR-0069` 里"当前节必须看得见"（面板自带滚动 + `revealOffset`）就是 Typora 用一条命令解决的问题；我们把它做成默认行为 |
| R49 | [Visual Studio Code：`listService.ts`（树/列表的实现与配置默认值）](https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/platform/list/browser/listService.ts) | 一手实现 | 5 | 5 | 采纳 | 从源码读到三个默认值：`workbench.tree.indent` **`default: 8`**（`minimum: 4, maximum: 40`，"Controls tree indentation in pixels"）、`workbench.tree.renderIndentGuides` **`default: 'onHover'`**（`enum: ['none', 'onHover', 'always']`）、`workbench.tree.enableStickyScroll` **`default: true`**（`stickyScrollMaxItemCount` 默认 7）。→ `ADR-0069` 的两条都是照这个写的：**缩进是几个像素**（我们 13px/级，因为读的是 `text-small` 而不是编辑器的字号），**缩进引导线默认只在指针进入时出现**（我们同款，另加"边框透明而非不存在，显形时不移动任何东西"）。sticky scroll 记下未采纳——大纲面板已经有标题与自己的滚动 |
| R50 | [Obsidian Developer Docs: CSS variables — Navigation](https://docs.obsidian.md/Reference/CSS+variables/Components/Navigation)（源文 [obsidianmd/obsidian-developer-docs](https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Reference/CSS%20variables/Components/Navigation.md)） | 官方开发者文档 | 5 | 4 | 采纳 | 一手列出导航项的**变体**：`--nav-item-color` / `-hover` / `-active` / `-selected`、`--nav-item-background-hover` / `-active` / `-selected`、`--nav-item-weight` / `-hover` / `-active`、`--nav-item-padding`、`--nav-item-parent-padding`、`--nav-item-children-padding-start`、`--nav-indentation-guide-width` / `-color`，以及折叠箭头的 `--nav-collapse-icon-color`。→ 我们的行状态与它一一对得上：静默用 `text-secondary`、悬停是 `bg-ui-hover` 填充 + `text-primary`、当前是 `bg-brand-primary/15` + `text-brand-primary` + `font-medium`（对应 active 背景与 active 字重）——**"选中不只是变色"是有出处的**，不是我们临时加的 |
| R51 | [Obsidian Developer Docs: CSS variables — Indentation guides](https://docs.obsidian.md/Reference/CSS+variables/Components/Indentation%20guides)（源文 [obsidianmd/obsidian-developer-docs](https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Reference/CSS%20variables/Components/Indentation%20guides.md)） | 官方开发者文档 | 5 | 3 | 印证 | 一份把"缩进引导"当独立构件的地方："Indentation guides **visualize the indentation level** in nested lists"，变量有 `--indentation-guide-width` / `-color` 与其 **active** 变体，以及编辑/阅读/源码三种模式各自的缩进宽度（`--indentation-guide-editing-indent` / `-reading-indent` / `-source-indent`）。→ 印证了 `ADR-0069` 的一条判断：引导线是**结构可视化**，不是装饰，所以它跟着结构走（我们的引导线就是嵌套列表自己的 `border-l`，只在指针进入时显形） |
| R52 | [Google Docs Editors Help: View document outlines, rulers, & non-printing characters](https://support.google.com/docs/answer/6367684) | 官方帮助 | 4 | 3 | 印证 | 一手说明"文档大纲"是**一个面板**：`View ▸ Show outline` 后"**The outline opens on the left**"，面板的标题就是 **Outline**（`next to "Outline," click Close document outline`），点击标题即移动、"You'll move to that place in the document"。→ `ADR-0069` 里"面板要有名字"这一条的同族证据；注意它的折叠是**在文档里折叠小节**（Google 的折叠属于文档），和我们把面板折叠留在编辑器里（`ADR-0054`）是两种答案，故只采信"面板 + 标题"这一半 |
| R53 | [MDN: ARIA — `aria-current`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-current) | 权威规范（转述 WAI-ARIA） | 5 | 4 | 采纳 | 一手给出取值语义：`page`（"the current page within a set of pages such as the link to the current document in a breadcrumb"）、`step`、**`location`（"the current location within an environment or context such as the image that is visually highlighted as the current component of a flow chart"）**、`date`、`time`、`true`、`false`；并明确"**Only mark one element in a set elements as current** with `aria-current`"，非枚举字符串等同于 `true`。→ `ADR-0069` 把大纲当前行从 `aria-current="true"` 改成 **`="location"`**：一行说的是"你在这篇文档的这里"，不是"这一行就是整页"（`page`） |
| R54 | [RFC 5545 §3.8.7.2 Date-Time Stamp（`DTSTAMP`）](https://www.rfc-editor.org/rfc/rfc5545.txt) | 标准 | 5 | 4 | 采纳 | 一手给出 `DTSTAMP` 的**两种读法**：带 `METHOD` 的对象是 "the date and time that **the instance of the iCalendar object was created**"；不带 `METHOD` 的对象是 "the date and time that the information associated with the calendar component was **last revised in the calendar store**"。→ 我们的 feed 发 `METHOD:PUBLISH`，字面落在第一种；`ADR-0037` §3 的更正选择第二种（"最后被修订"），因为**这份对象就是那些文件**，文件的修订时间是可核对的事实，而"请求什么时候到的"不是——两者只在 `ETag` 上分岔，而为此付代价的是订阅方 |
| R55 | [RFC 9110 §8.8 验证器（§8.8.2 `Last-Modified` 的生成）与 §13.1.3 `If-Modified-Since`](https://www.rfc-editor.org/rfc/rfc9110.txt) | 标准 | 5 | 5 | 采纳 | 一手写出两边：**怎么造**——"An origin server **SHOULD** send Last-Modified … A representation is typically the sum of many parts … The last-modified time would usually be **the most recent time that any of those parts were changed**"，以及"an origin server with a clock **MUST NOT** generate a Last-Modified date that is **later than the server's time of message origination**"；**怎么用**——"A recipient **MUST ignore If-Modified-Since if the request contains an If-None-Match** header field; the condition in If-None-Match is considered to be a more accurate replacement"、"**MUST ignore** … if the received field value is not a valid HTTP-date"，且日期按源站时钟解读。→ `ADR-0037` §3 的更正逐条照抄：`Last-Modified` 取"最新被改动的那一部分"（`newestOf`）、不发未来日期（mtime 超前时改报 now，文档仍保留文件自己的时间）、`If-None-Match` 优先、非法日期当作没有这个头、按秒比较 |
| R56 | [Anki Manual: Background — Spaced Repetition](https://docs.ankiweb.net/background.html) | 官方手册 | 4 | 4 | 反方 | 一手描述"按计划复习"这一族的机制："SuperMemo pioneered the concept of a system that **keeps track of the ideal time to review material** and optimizes itself based on the performance of the user"，而做到这一点靠的是**每次复习都记下你的回答**（Leitner 的盒子、SuperMemo 的评分）。→ `ADR-0070` 的对照面：**复习计划是一份状态**，而我们的状态只有文件（`ADR-0002`）——所以 US5 不做艾宾浩斯、不做间隔重复，并在界面上说清"多久没动过"指的是**文件自己的日期**，不是"你没看过" |
| R57 | [Obsidian Help: Random note](https://github.com/obsidianmd/obsidian-help/blob/master/en/Plugins/Random%20note.md) | 官方文档 | 5 | 4 | 印证 | 另一端的做法：核心插件就一句——"Random note is a core plugin that **opens a random note within your vault**. **Rediscover notes** to add new insights, or link to recently added notes"，**不记任何状态、不排任何时间**，靠"重新遇见"本身起作用。→ `ADR-0070` 站在这一端但不随机：一条候选必须能说出**为什么是它**（很久没动过 / 还有人指着它 / 还有没做完的事），因为无理由的推荐用户无法核对，也就无法信任 |
| R58 | [Pandoc: Pandoc User’s Guide](https://pandoc.org/MANUAL.html) | 官方文档 | 5 | 4 | 采纳 | 一手说明"这个转换早就有参考实现"：pandoc 自称 "a **universal document converter**"，输入/输出格式表里同时列出 `markdown`、`html`、`opml` 与 **`org (Emacs Org mode)`**。→ `ADR-0075` 把它写成**不自己调用**的理由（预览会变成对别人程序的承诺）与**用户可以自己跑**的一条命令：`pandoc -f gfm -t org`；我们自己的迁移器因此只承诺它会承诺的那张映射表 |
| R59 | [Obsidian Help: Outline（核心插件）](https://help.obsidian.md/plugins/outline) | 官方文档 | 5 | 4 | 印证 | 一手写着这个面板是**什么、点了会怎样**："Outline is a **core plugin that lists the headings in the active note**. To navigate to that section in the note, **click on the heading in the outline**." → `ADR-0069`/`ADR-0078` 的面板内容与点击语义照这条（折叠后的导轨也保持同一条：点一下就走到那一节）。同一页还写着行可以**拖动改顺序**（"To rearrange sections in the note, click and drag the heading within the outline"）——这条**未采纳**：我们的行只移动光标，文件一个字不改（`ADR-0060` §3），拖拽改结构是另一个决定，而且它对文件是写入 |
| R60 | [VS Code Docs: User Interface — Outline view](https://code.visualstudio.com/docs/getting-started/userinterface) | 官方文档 | 5 | 5 | 采纳 | 一手给出"视图是一个**区块**"的形状："The Outline view is a **separate section** at the bottom of the Explorer view. When expanded, it shows the symbol tree of the currently active editor. The Outline view has different **Sort By** modes, optional cursor tracking, and supports the usual open gestures. It also includes an **input box to find or filter**." 同一页把工作台列成六个有名字的区域，其中一个是 **Secondary Side Bar**。→ `ADR-0078` 的面板解剖（头部：名字 + 与这个视图有关的控件；下面：自己的滚动区）来自这条；**没有**采纳它的排序与过滤框（一篇笔记的标题是人写的，不是符号表），但"头部要带着这个视图自己的控件"这一条直接支持把折叠按钮放进头部 |
| R61 | [VS Code Docs: Custom Layout — 隐藏侧栏与活动栏](https://code.visualstudio.com/docs/configure/custom-layout) | 官方文档 | 5 | 5 | 采纳 | 一手说明**收起本身是一条命令、一个按钮，而且收起之后还留着东西**："Run the **View: Toggle Secondary Side Bar Visibility** command (or press `⌥⌘B`)… You can also choose to **hide the Activity Bar**… The VS Code title bar also has **buttons to toggle the visibility** of the main UI elements." → `ADR-0078` 的两半：折叠是一条可点、可解释的动作；收起来之后留下**导轨**（一个按节的卷标条）而不是留白 |
| R62 | [Apple HIG: Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) | 官方指南 | 5 | 5 | 采纳 | 一手规则，直接决定默认值与控件："**Consider letting people hide the sidebar.** People sometimes want to hide the sidebar to create more room for content details or to reduce distraction. When possible, let people hide and show the sidebar using the platform-specific interactions they already know… in macOS, you can include a **show/hide button**…"、"**Avoid hiding the sidebar by default** to ensure that it remains discoverable."、"**Group hierarchy with disclosure controls**"、"In general, **show no more than two levels of hierarchy** in a sidebar"。→ `ADR-0078`：`outlineFolded` **默认 false**（不许默认藏起来）、折叠按钮在面板头部（macOS 的 show/hide button）、折叠后的导轨用**长度**而不是缩进表达深度（侧栏容不下多级，导轨更容不下） |

| R63 | [Visual Studio Code Docs: User Interface — Minimap](https://code.visualstudio.com/docs/getstarted/userinterface) | 官方文档 | 5 | 5 | 采纳 | 一手说明编辑器右边缘那条东西是什么、能怎么用："A Minimap (code outline) gives you a **high-level overview** of your source code, which is useful for **quick navigation** and code understanding. A file's minimap is **shown on the right side of the editor**. You can select or drag **the shaded area** to quickly jump to different sections in your file." —— `ADR-0092` 的形态依据：**按内容的实际位置画**、在右侧、并且有读数（明暗块＝视口） |
| R64 | [VS Code API: `OverviewRulerLane` 与 `DecorationRenderOptions`](https://code.visualstudio.com/api/references/vscode-api#OverviewRulerLane) | 官方 API 文档 | 5 | 4 | 采纳 | 一手给出"窄列上的标记"的机制：`overviewRulerLane`＝"The **position in the overview ruler** where the decoration should be rendered"（`OverviewRulerLane` 分 `Left` / `Center` / `Right` / `Full` 三条道），`overviewRulerColor`＝"Use **rgba() and define transparent colors** to play well with other decorations" —— 位置是这条列的原生坐标，颜色是叠加而不是替换 |
| R65 | [Obsidian Help: Ribbon](https://help.obsidian.md/ribbon)（源文见 [obsidianmd/obsidian-help](https://github.com/obsidianmd/obsidian-help)） | 官方文档 | 5 | 4 | 印证 | 一手写出"侧栏收起之后还留着什么"："The ribbon functions as a space for common commands within Obsidian. On desktop, it's located in the left Sidebar and **remains visible even when the left Sidebar is closed**."；它的读数方式也写在同一页："**Hovering over these icons will display a tooltip**, while selecting them will activate the associated action." |
| R66 | [Electron Docs: `session` — 权限检查与权限请求](https://www.electronjs.org/docs/latest/api/session) | 官方文档 | 5 | 5 | 采纳 | 一手给出两件事：①**要两个 handler 才叫完整**——"Please note that you must also implement `setPermissionRequestHandler` to get complete permission handling. **Most web APIs do a permission check and then make a permission request if the check is denied**"（反过来那句同样写在 `setPermissionRequestHandler` 上）；②**边界是来源**——官方示例就是 `new URL(requestingOrigin).hostname === 'some-host'`，并在 `setPermissionRequestHandler` 里写着 "if the request comes from a subframe you should use `requestingUrl` to check the request origin"；同一页还有一句反直觉的细节："**isMainFrame will always be false for a fileSystem request** as a result of Chromium limitations"（所以它不能当门）。→ `ADR-0093` |
| R67 | [Material Design 3: Navigation rail（Overview / Specs / Guidelines）](https://m3.material.io/components/navigation-rail/overview) | 官方指南 | 5 | 5 | 采纳 | 一手说明**状态该画在哪儿**："M2: The navigation rail uses **icon color, weight, and fill** to communicate which destination is active"，"M3: The navigation rail uses a **pill-shaped active indicator**"，以及"**The active indicator shows which page is being displayed**"、"Use the active indicator only for the current open page"；同一族规范还给出三条我们直接用的细节：**当前节最多一个**、**可点区域永远占满整条导轨**（"The navigation item's target area always spans the full width of the nav rail, even if the item container hugs its contents"）、**收起的那条不能藏**（"The collapsed nav rail … should not be hidden"），以及徽标的口径（"communicate dynamic information about the destination, such as **counts** or status"）。→ `ADR-0108`：折叠导轨的当前节从"把标记本身染蓝"改成**标记背后一枚药丸**（与大纲面板当前行同一枚），颜色只表达状态、不再表达深浅 |
| R68 | [Flutter API: `NavigationRail` 与 `NavigationRailLabelType`](https://api.flutter.dev/flutter/material/NavigationRail-class.html) | 官方实现文档 | 4 | 4 | 印证 | 一手写出窄条能装什么："A Material Design widget that is meant to be displayed at the **left or right of an app to navigate between a small number of views**, typically between three and five"；`NavigationRailLabelType` 把标签分成 `none` / `selected` / `all` 三档，其中 `selected` 是"**Only the selected NavigationRailDestination will show its label. The label will animate in and out** as new NavigationRailDestination s are selected." → `ADR-0108`：导轨平时不写字，**只在指针问起时**（一张卡片）说出一个名字，是已被实现承认的一种形态，不是我们省事 |
| R69 | [VS Code Docs: User Interface — Sticky Scroll](https://code.visualstudio.com/docs/getstarted/userinterface) | 官方文档 | 5 | 4 | 印证 | 一手给出"这条窄东西的职责是回答我在哪"："**Sticky Scroll shows the starting lines of currently visible nested scopes** at the top of the editor. It **facilitates navigation by indicating where you are in a file** and lets you quickly jump back to the top of the current scope."（与 R63 同一页的另一节：minimap 画全文的形状，sticky scroll 画当前的层级）→ `ADR-0108` 的两层：**写作画成块**（形状来自文件本身），**小节画成标记+药丸**（状态来自光标） |
| R70 | [VS Code Docs: Custom Layout — Pinned tabs](https://code.visualstudio.com/docs/configure/custom-layout) | 官方文档 | 5 | 5 | 采纳 | 一手写出"固定"这条承诺的**每一条**："If you'd like an editor tab to **always be visible**, you can pin it to the editor tab bar. You can pin an editor tab from either the context menu or using the command **View: Pin Editor**"；以及它到底答应什么——"Pinned tabs help access files that are important to you as: Pinned tabs **always appear first before non-pinned tabs**. They **do not scroll out of view** if you have many tabs opened. They **do not close when using editor tab commands such as Close Others or Close All**. They **do not close even when you exceed a set limit of opened editors**."；取消的方式也写在一处："Unpin an editor by **clicking on the pin icon**"。→ `ADR-0109`：固定的标签页排在最前（§1）、不被 20 个上限挤掉（§2）、在自己的标签上有一枚可按的图钉（§1）；我们没有采纳它的 `pinnedTabSizing`（shrink/compact）与"独立一行"，因为一屏里最前面那几个名字本身就是读者要认的东西 |
| R71 | [Apple HIG: Drag and drop](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop) | 官方指南 | 5 | 5 | 采纳 | 一手把"拖放的两个结果"写成规则："Depending on various factors, the drag and drop action might **move** the selected content to the destination or **copy** it. After a successful drop, **moved content exists only in the destination; copied content exists in both locations**. As a general rule, dropping selected content **within the same container moves it**, whereas dropping content in a different container copies it."；"**Determine when dragging and dropping content within your app results in a move or a copy** … prefer the one that is **least likely to result in frustration or data loss**"；"When a physical keyboard is attached, **check for the Option key at drop time**. When people hold the Option key while dragging, they can force a drag-and-drop operation within the same container to behave like a copy. **If people stop holding Option before dropping content** in the same container, the drag operation **results in a move**."；还有三条我们照做的: "Show people **whether a destination can accept** dragged content … provide visual cues that help people identify **one at a time**"、"**Scroll the contents of a destination** when necessary … the content can **automatically scroll** as people move the item over it"、"After a drop, **maintain the content's selection state in the destination** … people expect the content they drop to **remain selected**"。→ `ADR-0112`（Option = 复制、落点线虚线、光标不可用的原因）、`ADR-0111`（一次只高亮一个落点）；自动滚动记在 `F-CI-003` 的待做里（R71 明确要求，下一轮做） |
| R72 | [VS Code: Keyboard shortcuts for macOS（官方 PDF）](https://code.visualstudio.com/shortcuts/keyboard-shortcuts-macos.pdf) | 官方文档 | 5 | 4 | 采纳 | 一手列出这条和弦："**⇧⌘T** — **Reopen closed editor**"（同页另有一条 `⌘K Enter` — "Keep preview mode editor open"，说明这一族"编辑器可以被关掉再要回来"是 VS Code 明确的产品行为）。→ `ADR-0115`：我们要回刚关掉那篇的**和弦就是这一个**（`Mod+Shift+T`），并且**重开即切过去**（同一条行为）；取回方式：官方 PDF（20 s 内 207 KB），用本机的 `pdftotext -layout` 转文本后 `rg` 命中——这一轮也顺手证明"官方 PDF 也是可引用的一手来源" |

| R73 | [Obsidian Help: Tabs](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/User%20interface/Tabs.md) | 官方文档 | 5 | 5 | 参考 | 一手写出标签页这一族的完整形状：与浏览器同构（`Cmd/Ctrl+T`、`Cmd/Ctrl+click` 开新标签）、拖拽排序与成组、右键 **Split right / Split down**、**Pin**（"Links in a pinned tab always open in a separate tab"）、**Stack notes**（"slide them over other tabs"，注明受 Andy Matuschak 的 sliding notes 启发）、可拖出成 pop-out 窗口；`custom layouts that persist until the next time you open the app`；手机端不画条而有 **tab counter**。→ `docs/research/tabs-in-note-apps.md` |
| R74 | [Obsidian Help: Workspaces](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Plugins/Workspaces.md) | 官方文档 | 5 | 4 | 参考 | 一手写出"标签页太多"的第二个补丁：核心插件按任务存/取整套布局——"manage and switch between different application layouts depending on your task, for example journaling, reading, or writing"，而一套 workspace 里装的是 "open files and tabs, and the width and visibility of each sidebar"。→ 调研文档 §5（命名布局留作第二步） |
| R75 | [VS Code Docs: User interface](https://code.visualstudio.com/docs/getstarted/userinterface) | 官方文档 | 5 | 5 | 参考 | 一手写出"标签页爆炸"的唯一现成解法：单击/快速打开 = **preview mode**，"reuses an existing tab (preview tab)"，双击或开始编辑 "a new tab is dedicated to that file"，斜体标记，`workbench.editor.enablePreview` / `…enablePreviewFromQuickOpen` 可关；另有 Pin（"always be visible"）、wrapped tabs、标签序号。→ 调研文档 §4、§6 建议的第一步 |
| R76 | [Anytype Docs: Tabs](https://doc.anytype.io/anytype/features/tabs) | 官方文档 | 5 | 5 | 参考 | 一手写出"为什么"（别的家只写"怎么做"）："Open multiple Objects side by side in a tab bar… just like in a browser"，并逐条列出理由——keep context open（"read your notes in one tab, write the report in another"）、compare side by side、stack work in progress、**restore your session**；开法四种（`Ctrl/Cmd+click`、右键、中键、`Ctrl/Cmd+T`） |
| R77 | [Zettlr Docs: Document Tab Bar](https://docs.zettlr.com/en/split-view/document-tab-bar.html) | 官方文档 | 5 | 4 | 参考 | 一手写出"每个 split 各有一条"（"Each individual split element has a tab bar on top of its file editor or viewer area"），以及固定这条承诺的边界：Pinned tabs 带图钉、永远排在最前，"essentially means that you cannot accidentally close it" |
| R78 | [siyuan-note/siyuan README](https://raw.githubusercontent.com/siyuan-note/siyuan/master/README.md) | 官方仓库 | 4 | 3 | 参考 | 功能列表里的原句："**Multi-tab, drag and drop to split screen**"——第三方数据点：标签页与分屏是同一件事的两种形态 |
| R79 | [Logseq 帮助：右侧栏](https://docs.logseq.com/) | 官方文档 | 4 | 4 | 参考 | 帮助数据包里的原文："You can **shift + click** to open any page, heading, or reference"（右侧栏是主叙事）；它证明"标签条"与"第二块面"在竞品里是**并存**而不是二选一 |
| R80 | [logseq/logseq issue #10291](https://github.com/logseq/logseq/issues/10291) | 官方仓库 issue | 3 | 4 | 参考 | 用户对界面的自述佐证 Logseq 有顶部标签条与 `Ctrl+click` 开新标签："the tabs **on top of the screen** becoming unclickable"、"after opening a new tab by **control + clicking** on a page on left sidebar" |
| R81 | [Emacs `etc/NEWS.27`](https://git.savannah.gnu.org/cgit/emacs.git/plain/etc/NEWS.27) | 官方仓库文件 | 5 | 3 | 参考 | "The new command `tab-bar-mode` enables the tab bar at the top of each frame"——标签条是**可选模式**，buffer + window 仍是本体：给"要不要把它做成默认"提供另一种立场 |
| R82 | [Tana Docs](https://tana.inc/docs) | 官方文档 | 4 | 3 | 参考 | "The same data can be shown as an outline, table, cards, calendar, list, **tabs**, or side menu"——同一个词在另一族产品里指**视图类型**，提醒"要不要 tabs"必须先说清是哪种 |

| R83 | [Org Manual: Capture](https://orgmode.org/manual/Capture.html) | 官方手册 | 5 | 5 | 参考 | "Capture lets you **quickly** store notes with little interruption of your work flow. Org's method for capturing new items is heavily inspired by John Wiegley's excellent **Remember** package."——Org 自己也是把 Remember 改名为 Capture 的；"capture"是**动词**，不是屏幕名 |
| R84 | [Org Manual: Refile and Copy](https://orgmode.org/manual/Refile-and-Copy.html) | 官方手册 | 5 | 4 | 参考 | "When **reviewing the captured data**, you may want to **refile** or to copy some of the entries into a different list"——Org 的两个动词（capture → refile）一句话说全，是"老用户母语"的第一手依据 |
| R85 | [Org Manual: Tracking TODO state changes](https://orgmode.org/manual/Tracking-TODO-state-changes.html) | 官方手册 | 5 | 3 | 参考 | 在 Org 里 "note" 还有一层含义：挂在待办上的带时间戳按语（"take a note… inserted after the headline as an itemized list"）——提醒"笔记"这个词在 Org 世界里不等于"一个文件" |
| R86 | [org-roam Manual](https://www.orgroam.com/manual.html) | 官方手册 | 5 | 4 | 参考 | "We term the basic denomination in Org-roam a **node**… A node is any headline or top level file with an ID."——Org 系里最接近"笔记"的对象词是 node，而且**文件与标题同为一个 node 的两种形态** |
| R87 | [bastibe/org-journal README.org](https://cdn.jsdelivr.net/gh/bastibe/org-journal@master/README.org) | 官方仓库 | 4 | 3 | 参考 | "Every **journal entry** must have a `CREATED` property"；条目挂在本机 Emacs Calendar 上——`ADR-0007` 用的正是这套词汇（journal / entry / CREATED） |
| R88 | [Obsidian Help: Daily notes](https://cdn.jsdelivr.net/gh/obsidianmd/obsidian-help@master/en/Plugins/Daily%20notes.md) | 官方文档 | 5 | 4 | 参考 | "Daily notes is a core plugin that opens a note based on today's date… Use daily notes to create **journals**, to-do lists, or daily logs"——Obsidian 把这一面叫 daily **note**，把"当日记用"只当作一种用法：与 `ADR-0025`「日记是读取口径、不是容器」同构 |
| R89 | [Logseq 文档](https://docs.logseq.com/) | 官方文档 | 4 | 4 | 参考 | 文档里的名词：「Getting started with the **Journals** page」「**All pages**」「Left sidebar」——这一族的鼻祖式叫法是 Journals / Pages 成对出现 |
| R90 | [Apple App Store 检索接口（中国区）](https://itunes.apple.com/search?term=%E9%9A%8F%E6%89%8B%E8%AE%B0&country=cn&entity=software) | 官方接口 | 5 | 5 | 参考 | 一手店数据：搜"随手记"得到的是**记账**类（"随手记-快捷自动记账"，Finance；"随手记Pro–个人家庭生意记账"，金蝶）；"手记" = **Apple 的 Journal**；"备忘录" = Apple Notes；"Pages" = **"Pages 文稿：创建文稿"**。→ 命名提案的碰撞证据 |
| R91 | [Apple 支持（中文）：备忘录使用手册](https://support.apple.com/zh-cn/guide/notes/welcome/mac) | 官方文档 | 5 | 4 | 参考 | 目录项「**创建快速备忘录**」——Apple 给"随手记一条"这个**动作**的中文名字；本文据此把"随手记"归到动作位而不是场所位 |
| R92 | [Notion 帮助（中文）：Notion 中的区块是什么？](https://www.notion.com/zh-cn/help/what-is-a-block) | 官方文档 | 5 | 5 | 参考 | 中文页面服务端渲染，可取原文：「Notion 中的一切都是"**区块**"…… 当你在 Notion 中创建第一个**页面**并开始输入时……」。→ 中文里"页面"是 Notion 的词，背后是块模型 |
| R93 | [flomo 浮墨笔记官网](https://flomoapp.com/) | 官方产品页 | 4 | 4 | 参考 | 中文捕获优先产品的措辞：「快速**记录**想法，及时**回顾笔记**。从一张**卡片**开始，打造你的知识川流」——动作词用"记录"，对象词用"笔记/卡片" |
| R94 | [Tana Docs](https://tana.inc/docs) | 官方文档 | 4 | 3 | 参考 | 导航同时列出 "**Daily notes**" 与 "**Nodes**"——时间面与对象面各有其词，且对象词不是 note/page |
| R95 | [Anytype Docs](https://doc.anytype.io/) | 官方文档 | 4 | 3 | 参考 | 导航：「Create **Objects**」「Types」「Views」——有的产品干脆不用 note/page 这套词 |
| R96 | [Drafts 官网](https://getdrafts.com/) | 官方产品页 | 4 | 4 | 参考 | 标语 "**Where Text Starts**"：把"草稿"这个最临时形态的名字直接当产品名，是"动作族命名"的极端例子 |
| R97 | [Sunsama User Manual: Daily Planning](https://help.sunsama.com/docs/usage-guides/daily-planning/) | 官方文档 | 5 | 5 | 采纳 | 日计划是**显式仪式**，不是被动首页：回顾昨天、加入任务、检查预测工作量、排序并最终确定；可在设置时间提醒，也可一天中重新进入。→ Today 不承载完整计划仪式，除非用户主动进入该模式 |
| R98 | [Apple Newsroom: Apple launches Journal](https://www.apple.com/newsroom/2023/12/apple-launches-journal-app-a-new-app-for-reflecting-on-everyday-moments/) | 官方发布材料 | 5 | 4 | 参考 | 设备端个性化建议帮用户选择一个时刻去写，但**用户决定采用哪些建议、写什么**；这支持"可解释、可拒绝的建议"，不支持 AI 自动替用户选择或落笔 |
| R99 | [Hacker News: I tried every todo app and ended up with a .txt file](https://news.ycombinator.com/item?id=44864134) | 社区讨论 | 3 | 5 | 反方 | 真实用户同时报告：即时打开、搜索、待办与工作日志合一很有价值；也会忘记打开、积累陈旧任务、感到负担，或需要提醒/重复任务/日历等结构。→ 任何"今日"面都必须帮助重新进入，而不是只增加一个待清队列 |
| R100 | [al3rez: I tried every todo app and ended up with a .txt file](https://al3rez.com/todo-txt-journey) | 实践者随笔 | 3 | 4 | 反方 | 作者把 todo 与 work log 放在同一个按日期分段的文本里，强调**即时**、可搜索、可迁移；这是个人经验，不是普遍需求证明，但它揭示了"工具维护成本"与"每天重新打开"这一真实张力 |
| R101 | [Gemini Notebook Help: Create a notebook](https://support.google.com/notebooklm/answer/16206563?hl=en) | 官方文档 | 5 | 4 | 参考 | "A notebook is a collection of sources for a specific project"；"Each notebook is independent"，同一时间不能跨多个 notebook 访问信息。→ 证明 source/project notebook 是一种完整契约，不证明默认首页必须先是项目选择器 |
| R102 | [Notability: Home Screen](https://support.gingerlabs.com/en-us/articles/16300003-notability-home-screen) | 官方文档 | 5 | 4 | 参考 | "The home screen is where every session starts. Start a new note, pick up where you left off, or check what's on your schedule"；Home 同时有 Events、Favorite Notes、Recent Notes 和学习卡。→ 证明混合 home shelf 可落地，也暴露多个同等入口的竞争风险 |
| R103 | [Notion Help: Navigate with the sidebar](https://www.notion.com/help/navigate-with-the-sidebar) | 官方文档 | 5 | 4 | 参考 | "Home: Click to see the pages and tasks that need your attention."→ 证明 attention hub 是明确的 Home 职责；原文没有证明每次启动都落在 Home |
| R104 | [Microsoft Support: Navigate your notes with OneNote](https://support.microsoft.com/en-us/onenote/onenote-help-and-learning/navigate-your-notes-with-onenote) | 官方文档 | 5 | 4 | 参考 | "If you've previously used OneNote on your computer or device, it will open the last notebook and page that you last worked in."→ 证明 resume-last-document 是成熟契约 |
| R105 | [Day One: Today view](https://dayoneapp.com/guides/day-one-ios/today-view/) | 官方文档 | 4 | 4 | 参考 | "Today shows entries created on the current date"；Today 还包含 Photos、Calendar、Location 与 "On This Day" 往年同日记录。→ 证明按日重新遇见是独立于 capture 的能力 |
| R106 | [Evernote Home](https://evernote.com/features/home) | 官方产品页 | 4 | 3 | 参考 | "Home surfaces the information you need, when you need it, to help you navigate your day"；"A dashboard made just for you"，支持多个 scratch pad、pinned note 和可配置 widget。→ 证明 dashboard home 存在，同时提示它会扩大首屏职责 |
| R107 | [印象笔记 Mac 版简介](https://www.yinxiang.com/hc/articles/%E6%AC%A2%E8%BF%8E%E4%BD%BF%E7%94%A8%E5%8D%B0%E8%B1%A1%E7%AC%94%E8%AE%B0-mac%E7%89%88/) | 官方文档 | 5 | 4 | 参考 | "新建笔记按钮：在选中的笔记本中新建一条笔记。如果没有选中特定的笔记本，将会在默认笔记本中创建笔记"；快捷方式可固定笔记、笔记本或标签。→ 证明"默认落点"和"快速访问"是两个分开的决策 |
| R108 | [AFFiNE README](https://raw.githubusercontent.com/toeverything/AFFiNE/master/README.md) | 官方仓库 | 4 | 3 | 参考 | "Write, Draw and Plan All at Once"；Docs、canvas 和 tables hyper-merged。→ 只证明融合工作面的产品定位，未说明首屏默认落点 |
| R109 | [AppFlowy Quickstart](https://mintlify.wiki/AppFlowy-IO/AppFlowy/getting-started/quickstart) | 官方文档 | 4 | 3 | 参考 | "Your workspace opens with a default view"；新建页面可选 Document、Grid、Board、Calendar。→ 证明 workspace default view 存在，但没有说默认 view 具体是什么 |
| R110 | [语雀：工作台，焕然一新！](https://www.yuque.com/yuque/blog/pwsl4q) | 官方历史发布材料 | 4 | 4 | 参考 | "打开电脑，进入语雀工作台，是许多朋友开启自己一天工作的标志"；工作台是进入团队、知识库或文档的"集散枢纽"，左侧可置顶常用知识库，最近列表分文档、资源、话题。→ **2021 年官方历史行为**，不能证明当前版本的默认首页 |
| R111 | [飞书：认识飞书桌面端](https://www.feishu.cn/hc/zh-CN/articles/968054622804) | 官方文档 | 5 | 3 | 参考 | "飞书整合了即时消息、视频会议、日历、云文档等功能，提供了一站式协同体验"；导航栏包含消息、日历、云文档、多维表格、工作台等。→ 证明 collaboration/workspace hub；官方同时说明不同企业成员看到的导航及排序可能不同，不能据此推断统一首页 |
| R112 | [Supermemory: What is Supermemory?](https://supermemory.ai/docs/overview/what-is-supermemory) | 官方文档 | 5 | 4 | 参考 | "Supermemory is the long term and short term context and memory infrastructure for agents"；提供 memory、retrieval 与 user profiles。→ 这是 **agent memory infrastructure**，不是消费者笔记应用的 home 契约，不能拿来证明 OrgDown 首屏 |
| R113 | [Trilium: Note Inbox](https://docs.triliumnotes.org/user-guide/concepts/notes/note-inbox) | 官方文档 | 5 | 4 | 参考 | "The inbox is the default destination for quickly captured notes"；未选位置的新笔记进入 inbox，没有 inbox 时回退到 today's day note，再回退到顶层。→ 证明默认落点可以与默认首页分离 |
| R114 | [flomo 官网](https://flomoapp.com/) | 官方产品页 | 4 | 4 | 参考 | "持续不断记录，意义自然浮现"；"无需格式、无需排版、无需分类"；产品强调快速记录和回顾。→ 证明 capture-first 的完整承诺必须包含回顾，否则只是堆积 |
| R115 | [GoodNotes: Getting Started](https://support.goodnotes.com/hc/en-us/articles/7378598719759-Getting-Started-with-Goodnotes-for-Android-Windows-and-Web) | 官方文档 | 5 | 4 | 参考 | 登录后 "Continue to Library View"；Library 包含 Documents、Favorites、Shared、Marketplace、Trash。→ 证明 library shelf 是首屏契约，而不是 resume-last-document |
| R116 | [Miro: Home page](https://help.miro.com/hc/en-us/articles/360017571294-What-is-on-your-dashboard) | 官方文档 | 5 | 4 | 参考 | "Home surfaces your most relevant content first, like recently opened boards"；访问 `miro.com/app` 且没有直接打开 board 时 "you start at Home"；Home 取代 Recent，侧栏有 Starred、Browse、Spaces。→ 证明 recent-content-first workspace hub |
| R117 | [Hacker News: Apple Notes Will Gain Markdown Export at WWDC, and, I Have Thoughts](https://news.ycombinator.com/item?id=44196463) | 社区讨论 | 3 | 5 | 反方 | 用户记录约 6000 条笔记后觉得系统既压迫又无意义；多数内容只需要成为当天记录，而不是独立、精心维护的笔记。→ 证明"每条捕获都必须结构化"会把收藏变成囤积 |
| R118 | [Hacker News: Remembering what you Read: Zettelkasten vs. P.A.R.A](https://news.ycombinator.com/item?id=24261476) | 社区讨论 | 3 | 5 | 反方 | 作者三个月后承认主动归档会落后，但 just-in-time 组织仍然有效："I can organize just the notes that I'm about to use." → 支持在材料即将被使用时组织，而不是要求持续维护所有内容 |
| R119 | [Hacker News: How Notion pulled itself back from the brink of failure (2019)](https://news.ycombinator.com/item?id=27543106) | 社区讨论 | 3 | 5 | 采纳 | 一位用户建议分成两层：第一层追求速度与简单，第二层追求结构与组织，并定期把重要内容从第一层提升到第二层。→ 支持"零摩擦捕获 + 有意图的提升"而不是二选一 |
| R120 | [Hacker News: Evernote just slashed 54 jobs, or 15 percent of its workforce](https://news.ycombinator.com/item?id=18020342) | 社区讨论 | 3 | 5 | 反方 | 近 15000 条笔记的用户报告：搜索没有合理考虑新近度与频率、组织层级变笨重，最终整个库像 "a pile"。→ 证明规模增长后，检索质量与重新遇见是核心能力 |
| R121 | [Hacker News: Ask HN: How do you organize everything you want to do?](https://news.ycombinator.com/item?id=18892610) | 社区讨论 | 3 | 5 | 反方 | 长期实践 GTD 的用户说 "It's easy to fall in love with tools"，并描述系统维护会生成新的焦虑层；明确的下一个动作可以降低启动能量。→ 支持最小推荐和可解释的 next action，不支持用统计与队列制造压力 |
| R122 | [Hacker News: Managing my motivation as a solo dev](https://news.ycombinator.com/item?id=40591362) | 社区讨论 | 3 | 4 | 采纳 | 用户记录并恢复上次停下的位置，"don't have to go looking for a problem/rabbit hole." → 证明中断后的精确恢复点有独立价值，不能只给最近文档列表 |
| R123 | [Hacker News: Evernote to be acquired by Bending Spoons](https://news.ycombinator.com/item?id=33625990) | 社区讨论 | 3 | 4 | 反方 | 用户称几乎不会再看 95% 的笔记，需要时主要靠关键词搜索；同时抱怨搜索并不可靠。→ 搜索是必要兜底，但"可搜索"不等于"会被重新遇见" |
| R124 | [Hacker News: The power of keeping a coding journal (2014)](https://news.ycombinator.com/item?id=36302893) | 社区讨论 | 3 | 4 | 反方 | 用户把 Markdown 笔记当作 working-memory dump，"zero friction to writing them down" 比可发现性更重要。→ 捕获面必须接受未结构化、可能永不重读的材料 |
| R125 | [Hacker News: I deleted my second brain](https://news.ycombinator.com/item?id=44404957) | 社区讨论 | 3 | 5 | 反方 | 用户尝试多套方法后认为严格系统令人疲惫，多数笔记 "write once, read never"；最终使用 inbox/archive 加搜索，并区分个人速记与真正需要共享的文档。→ 支持低维护归档，也支持 Notes 与个人捕获分工 |
| R126 | [Hacker News: Incremental note-taking](https://news.ycombinator.com/item?id=27683964) | 社区讨论 | 3 | 5 | 采纳 | 评论区分了 "Captured ideas are better than missed ones" 与 source-of-truth 的更新承诺：后者会抑制写入；还指出近期工作笔记最常被找回。→ 支持捕获时不做 durable commitment，按新近度提供回到工作的路径 |
| R127 | [Hacker News: Ask HN: Best solutions for keeping a personal log?](https://news.ycombinator.com/item?id=21907813) | 社区讨论 | 3 | 4 | 采纳 | 用户期望捕获工具立即出现、收下内容、退回后台，之后再提醒补充上下文或分组；标签可选而非必填。→ 支持"先接住，再在合适时机处理"的交互顺序 |
| R128 | [Hacker News: Ask HN: How do you keep track of your creative thoughts?](https://news.ycombinator.com/item?id=18838496) | 社区讨论 | 3 | 4 | 采纳 | 用户说过去写下的想法从不回看，后来发现关键是有一个每天回来修订与提炼的系统。→ 证明重新遇见需要刻意机制，不能假设捕获会自动产生价值 |
| R129 | [Hacker News: The Fall of Roam](https://news.ycombinator.com/item?id=30329542) | 社区讨论 | 3 | 4 | 参考 | 用户认为 Obsidian 的随机笔记能有效重新遇见旧内容。→ 证明 random resurfacing 是可行机制，不证明它应成为 Today 的主推荐算法 |
| R130 | [Hacker News: PKM apps need to get better at resurfacing information](https://news.ycombinator.com/item?id=45196413) | 社区讨论 | 3 | 5 | 采纳 | 用户在自己工具里加入随机旧笔记，用于重新发现或淘汰信息。→ 支持 resurfacing 同时服务于复用与清理，而不是只增加阅读量 |
| R131 | [Hacker News: How to record and retrieve anything you've ever had to look up twice](https://news.ycombinator.com/item?id=47215531) | 社区讨论 | 3 | 4 | 采纳 | 纸本笔记用户明确指出，真正困难的是重新遇见旧信息，"processing and triage" 需要专门投入。→ 再次把 resurfacing 与 capture 分开，并保留人工决定 |
| R132 | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | Agent skill / 官方仓库 | 4 | 5 | 采纳 | 把设计审查拆成页面与 app screen 两套规则，并要求用真实浏览器检查生产构建；页面专属的图片、动效与 gallery 规则不直接套用到工作界面。→ 采纳其 critique 问题与测量纪律 |
| R133 | [taste-skill app-screen guidance](https://github.com/Leonxlnx/taste-skill/blob/main/skills/taste-skill/references/app-screens.md) | Agent skill / 官方文档 | 4 | 5 | 采纳 | 工作界面应先回答一个问题，最大的对象就是答案；颜色放在数据、状态和一个主操作上，表面保持平整，最常用的动作离答案一步。→ 作为工作页审查清单 |
| R134 | [taste-skill issue #106](https://github.com/Leonxlnx/taste-skill/issues/106) | 社区 issue | 3 | 5 | 采纳 | `xiNeRoar`（2026-09-03）报告 agent 无法稳定遵守全部规则，并询问是否有程序化强制方式。→ 说明 prose skill 不能代替可执行验收；OrgDown 以 probes 作为约束 |
| R135 | [taste-skill issue #173](https://github.com/Leonxlnx/taste-skill/issues/173) | 社区 issue | 3 | 4 | 反方 | `amazingcreationsltd`（2026-10-25）在使用设计 skill 后仍认为生成结果 "terrible"，并附截图。→ 证明通用审美规则不能替代产品自己的信息模型与识别性；不据此推断失败率 |
| R136 | [taste-skill issue #86](https://github.com/Leonxlnx/taste-skill/issues/86) | 社区 issue | 4 | 5 | 采纳 | `ag-linden`（2026-07-23）指出框架耦合、单一强调色与语义状态色的冲突，以及全硬禁令会让 agent 把整份规则当成建议。→ 采用可解释的 judged defaults；保留语义色与既有品牌色 |
| R137 | [taste-skill issue #179](https://github.com/Leonxlnx/taste-skill/issues/179) | 缺陷报告 | 4 | 5 | 采纳 | `chri5bot`（2026-10-28）报告 `inspect.mjs` 从 cwd 提供本地构建，导致根相对资源 404、截图与结论失真。→ 只在确认生产构建正确加载后采信视觉检查结果 |
| R138 | [taste-skill discussion #178](https://github.com/Leonxlnx/taste-skill/discussions/178) | 社区讨论 | 2 | 3 | 参考 | `BalajiDevanathan`（2026-10-28）称其浪费时间与 token，产出像高中网站；维护者请求更具体的反馈。→ 作为负向情绪与复核提醒，不作为可复现缺陷 |
| R139 | [Typora issue #1313](https://github.com/typora/typora-issues/issues/1313) | 社区 issue | 3 | 5 | 采纳 | `deryb`（2018-03-14）报告自动展开链接会推开后文并使光标难以定位。→ 光标行揭示语法时，必须控制行高变化与后文位移 |
| R140 | [Logseq issue #9677](https://github.com/logseq/logseq/issues/9677) | 社区 issue | 3 | 4 | 采纳 | `Intrepid77`（2023-06-16）报告移动端 document mode 缺少段落/块的缩进与区分，阅读结构混乱。→ 手机文档不能用桌面留白来承担层级 |
| R141 | [Logseq forum: Add a "Read \| Edit" mode toggle](https://discuss.logseq.com/t/35147) | 社区 forum | 3 | 5 | 采纳 | `Bruno_Dery`（2026-08-04）报告自动 inline 编辑/渲染切换使其难以追踪光标，尤其是有视觉限制时；链接和代码展开会推下后文。→ 保留单页局部揭示，但必须提供稳定的焦点和可预测的阅读位置 |
| R142 | [Obsidian forum: Move mobile sidebar tab switcher & controls back to top](https://forum.obsidian.md/t/110427) | 社区 forum | 3 | 5 | 采纳 | `gigikaw888`（2026-01-24）、`chubyduck`（2026-02-12）、`DRRO`（2026-02-14）报告底部控件造成够不到、遮挡文件名、误滑与视觉杂乱。→ 手机底栏必须让出最后一文本行，不能覆盖文档身份 |
| R143 | [Obsidian forum: pointless horizontal scroll bar](https://forum.obsidian.md/t/114049) | 社区 forum | 3 | 4 | 采纳 | `dnocs`（2026-05-08）报告侧栏缩窄后出现可滚入空白区域的横向滚动条，认为其没有意义且增加视觉杂乱。→ 横向溢出一律视为缺陷，不以“技术上可滚动”为通过 |
| R144 | [Typora Support: Outline / Catalog](https://support.typora.io/Outline/) | 官方文档 | 5 | 5 | 采纳 | 一手写出大纲是长文档的导航工具：可从菜单打开/关闭，列出 Headers 并按其层级缩进；滚动或编辑时标出当前活动小节；支持过滤和 Flat / Collapse 显示。→ `ADR-0306`：保留当前节、跳转、过滤与按需打开；不把大纲变成正文的第三列 |
| R145 | [Obsidian Help: Outline](https://help.obsidian.md/plugins/outline) | 官方文档 | 5 | 4 | 采纳 | 原文："Outline is a core plugin that lists the headings in the active note." 并说明点击 heading 跳转、拖动 heading 重排小节。→ `ADR-0306`：大纲是 active note 的结构工具，默认不改变正文轴；拖拽重排本轮不采用 |
| R146 | [VS Code Docs: User Interface — Minimap](https://code.visualstudio.com/docs/getstarted/userinterface) | 官方文档 | 5 | 5 | 采纳 | 原文把 Minimap 定义为 "high-level overview ... useful for quick navigation and code understanding"，并说明它在编辑器侧边、可拖动阴影区域跳转；同一套 UI 另有可过滤的 Outline tree view。→ 把“结构导航”和“全文地图”分成两个概念；OrgDown 的窄轨只承担地图与定位，完整树按需打开 |
| R147 | [Obsidian forum: Plugin Dynamic Outline](https://forum.obsidian.md/t/plugin-dynamic-outline/96353) | 社区产品帖 | 3 | 5 | 采纳 | 作者自述目标："a more dynamic and less intrusive approach to document outlines"，并称固定右侧栏在空间与便利性上受限，尤其是长笔记。→ 证明“固定侧栏占空间”是真实用户/作者报告；只作为存在证据，不推断多数用户偏好 |
| R148 | [Obsidian forum: SlickOutline](https://forum.obsidian.md/t/plugin-slickoutline-a-compact-floating-outline-with-reading-progress/118820) | 社区产品帖 | 3 | 5 | 采纳 | 作者把插件描述为 "without keeping the Outline sidebar open" 的 compact floating panel，可快速展开/收起并显示阅读进度。→ `ADR-0306` 的按需临时层方向；不复用阅读进度或浮动卡片装饰 |
| R149 | [Anytype Community: A floating catalog function](https://community.anytype.io/t/a-floating-catalog-function-for-anytype/27494) | 社区项目帖 | 2 | 4 | 参考 | 社区作者称自 2022 年以来持续有人请求悬浮目录，并用 custom CSS 做了 workaround；明确不是官方 roadmap 功能。→ 悬浮目录有真实需求的存在证明；不当作流行度或官方行为证据 |
| R150 | [OpenAI Codex: Skills](https://developers.openai.com/codex/skills) | 官方文档 | 5 | 4 | 采纳 | 官方原文：“Skills extend what Codex can do.” 并说明 skill 是包含 instructions、resources 与 scripts 的文件夹，用于完成特定任务。→ 它能约束过程与提供检查，不是一个替产品做视觉决策的模型 |
| R151 | [AUV-Bench: Aesthetic Understanding and Generation Evaluation for User Interfaces](https://arxiv.org/abs/2609.34854) | arXiv 预印本（v1） | 4 | 5 | 采纳 | 摘要报告覆盖 1,395 个可执行 Web 界面、12 个多模态模型；精确诊断链成功率峰值 24.7%，并把“看出问题”与“修好问题”的落差命名为 **Judgment-Action Gap**。→ 当前模型可以参与批评，但不能被当成可靠的自动艺术指导；该文尚未标注同行评议 venue |
| R152 | [Design2Code: Benchmarking Multimodal Code Generation for Automated Front-End Engineering](https://arxiv.org/abs/2403.03163) | 同行评议论文（NAACL 2025） | 5 | 5 | 采纳 | 在 484 个真实网页上评估截图到代码；模型的主要短板是视觉元素召回与正确布局生成，而不是只差语法。→ 通过编译不等于还原设计，必须用截图与结构检查验收 |
| R153 | [AesthetiQ: Enhancing Graphic Layout Design via Aesthetic-Aware Preference Alignment](https://openaccess.thecvf.com/content/CVPR2025/html/Patnaik_AesthetiQ_Enhancing_Graphic_Layout_Design_via_Aesthetic-Aware_Preference_Alignment_of_CVPR_2025_paper.html) | 同行评议论文（CVPR 2025） | 5 | 4 | 采纳 | 论文把布局生成视为需要理解**上下文审美要求**的任务，并用偏好对齐改善结果。→ 同一个间距或颜色在别的产品里成立，不代表在 OrgDown 里也成立；审美判断必须绑定产品语义 |
| R154 | [NN/g: Visual Hierarchy in UX](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) | 权威方法 | 5 | 5 | 采纳 | 视觉层级通过颜色/对比、尺度与分组建立；最重要的元素应最大，设置过多“大对象”会互相抵消。→ 文档首屏必须让“正在写的那一行”成为答案，而不是让标题、工具条和材料卡平均发声 |
| R155 | [NN/g: Design Systems 101](https://www.nngroup.com/articles/design-systems-101/) | 权威方法 | 5 | 4 | 采纳 | 设计系统提供复用组件、共同语言与一致性，但需要维护、使用说明与持续治理，不是一次性交付。→ OrgDown 的组件与 token 解决一致性；识别性仍要由产品自己的视觉论点决定 |
| R156 | [NN/g: Design Critiques](https://www.nngroup.com/articles/design-critiques/) | 权威方法 | 5 | 5 | 采纳 | 有效 critique 需要明确范围与共同目标，并以对话而非命令清单推进。→ 每轮先写“这一屏要让人先看到什么”，再讨论具体修复 |
| R157 | [Apple Human Interface Guidelines: Layout](https://developer.apple.com/design/human-interface-guidelines/layout) | 平台规范 | 5 | 5 | 采纳 | 按相对重要性排布；对齐表达关系；用负空间、容器或分隔线分组；采用渐进披露；控件与内容应有不同表现；不同 size class 可以改变可见 chrome。→ Mac、compact 与 phone 共享语义，不共享同一套装饰 |
| R158 | [Apple Human Interface Guidelines: Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) | 平台规范 | 5 | 4 | 采纳 | 侧栏需要空间，并在空间受限时让位给更适合窄屏的导航形态。→ 大纲不常驻正文，不把文档挤成第三列；窄屏按需打开 |
| R159 | [Apple Human Interface Guidelines: Typography](https://developer.apple.com/design/human-interface-guidelines/typography) | 平台规范 | 5 | 4 | 采纳 | 使用层级明确、可动态调整的内建文本样式；层级服务于阅读，而不是字号越多越好。→ 保留经过验证的声明式字阶，不用随手字号制造“设计感” |
| R160 | [Dieter Rams: Ten Principles for Good Design](https://www.vitsoe.com/us/about/good-design) | 一手设计原则 | 5 | 5 | 采纳 | 原文把审美质量视为可用性的组成部分，并要求产品可理解、不打扰、尽可能少设计；少不是空，而是去掉不承担关系的部分。→ 删除解释性文案，保留能说明结构的标题、状态与后果 |
| R161 | [W3C WCAG 2.2: Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | 标准 | 5 | 4 | 采纳 | 普通文本至少 4.5:1，大文本至少 3:1。→ 细字、元数据与深色主题不能为了“安静”跌破可读性下限 |
| R162 | [Butterick's Practical Typography: Summary of Key Rules](https://practicaltypography.com/summary-of-key-rules.html) | 权威排版指南 | 4 | 4 | 参考 | Web 正文常见范围为 15–25px、行距 120–145%、平均每行 45–90 个字符。→ 用作阅读密度的 sanity check；中文、离线字体与编辑器约束仍以项目 token 为准 |
| R163 | [NN/g: The Aesthetic-Usability Effect](https://www.nngroup.com/articles/aesthetic-usability-effect/) | 权威方法 | 5 | 5 | 采纳 | 用户倾向把更吸引人的界面判断为更易用，这种效应也可能掩盖真实可用性问题。→ 审美评审与任务可用性必须同时做，不能只凭“看起来高级”结案 |
| R164 | [Tractinsky, Katz & Ikar: What is beautiful is usable](https://doi.org/10.1016/S0953-5438(00)00031-X) | 同行评议论文 | 5 | 4 | 采纳 | *Interacting with Computers*（2000）的经典实证研究支持“感知美观与感知可用性相关”。→ 设计感不是装饰层，但也不能替代行为验收 |
| R165 | [Kurosu & Kashimura: Apparent usability vs. inherent usability](https://doi.org/10.1145/223355.223680) | 同行评议论文（CHI '95 companion） | 5 | 4 | 采纳 | 早期实验比较外观与固有可用性，支持界面外观会影响用户对可用性的判断。→ 同时测量任务完成与视觉印象，避免只优化其中一个 |
| R166 | [Jansson & Smith: Design fixation](https://doi.org/10.1016/0142-694X(91)90003-F) | 同行评议论文 | 5 | 5 | 采纳 | *Design Studies* 12(1), 3–11（1991）用设计实验提出 **design fixation**：先前的示例、概念或解法会限制设计者探索其他方案。→ 既有页面与组件会形成强先例；做新产品面时必须明确要求偏离既有构图，而不只是继续复用 |
| R167 | [Chrysikou & Weisberg: Following the Wrong Footsteps](https://doi.org/10.1037/0278-7393.31.5.1134) | 同行评议论文 | 5 | 5 | 采纳 | *Journal of Experimental Psychology: Learning, Memory, and Cognition* 31(5), 1134–1148（2005）的实验标题即把**图片示例的设计固着效应**作为研究对象。→ “给 agent 看参考图”既可能启发，也可能把结果拉回示例；参考图必须配一个独立的视觉论点和反例检查 |
| R168 | [Yun et al.: The Price of Format: Diversity Collapse in LLMs](https://aclanthology.org/2025.findings-emnlp.836/) | 同行评议论文（Findings of EMNLP 2025） | 5 | 5 | 采纳 | 摘要报告结构化模板（role markers、special tokens）会让开放任务的输出趋同，即使提高 temperature 仍然存在；结构 token 约束输出空间，而**最少格式化的输出最多样**。→ 过细的 skill 模板能稳定流程，也会压低方案多样性；需要“先发散，再收敛”，不能让所有设计任务套同一张表单 |
| R169 | [Chen et al.: Understanding Design Fixation in Generative AI](https://arxiv.org/abs/2502.05870) | arXiv 预印本（v1） | 4 | 5 | 参考 | 作者提出并实验研究 **GenAI design fixation**，认为生成模型也会受熟悉或既有解法约束，限制新颖与多样输出。→ 作为机制旁证，不是 OrgDown 因果证据；该文未标注同行评议 venue |
| R170 | [Shin et al.: Interrogating Design Homogenization in Web Vibe Coding](https://arxiv.org/abs/2603.13036) | arXiv 预印本（v1） | 4 | 5 | 参考 | 作者分析 LLM “vibe coding” 网页设计中的同质化风险，指出无摩擦生成可能加剧趋同，并提出 **productive friction**。→ 与本项目相关但仍属预印本；用来说明风险假设和评审设计，不当作已证实的普遍规律 |
| R171 | [pingdotgg/t3code](https://github.com/pingdotgg/t3code) | 官方仓库 | 5 | 4 | 采纳 | 一手确认 T3 Code 的对话界面是应用内自绘：消息时间线、Composer、工具调用与审批行都有自己的组件；长列表使用 `@legendapp/list`，提示编辑器使用 Tiptap。它是 harness 与交互结构的参考，不是一个可直接安装的聊天组件包；OrgDown 因而决定接外部 harness，而不自建通用运行时（`ADR-0318`） |
| R172 | [assistant-ui](https://github.com/assistant-ui/assistant-ui) | 官方仓库 / 文档 | 5 | 4 | 参考 | MIT 许可的 React AI Chat 原语库；`Thread`、`Message`、`Composer` 与 `ExternalStoreRuntime` 支持保留宿主自己的消息状态。它是未来需要流式、分支或附件能力时的 headless UI 候选，不是 harness；当前不引入，也不把会话持久化或视觉主题交给它 |
| R173 | [T3 Code web package.json](https://github.com/pingdotgg/t3code/blob/main/apps/web/package.json) | 官方仓库文件 | 5 | 3 | 参考 | 依赖清单中没有 `assistant-ui` 或聊天组件包；有 `@legendapp/list`、`@tiptap/*`、`@base-ui/react`，支持"借鉴结构而非复制外壳"的判断 |

### 本轮（2026-10-25 · Today 产品哲学；2026-10-26 结案）的用法

这一轮最初不是问"Today 上还能放什么"，而是问"打开应用时，产品到底替用户完成了哪一件事"。
R3 被重新用作 Things 对 Today / Inbox / Upcoming 的官方定义：Today 是一个**有限承诺**，
Inbox 是临时捕获区，未来工作可以休眠。R89 被重新用作 Logseq 的官方默认行为：每次打开都从
Journals 开始，说明"每日面可以是首页"；但它不能证明 OrgDown 应该复制这一层，因为 OrgDown 的
**随记**已经承担了按时间捕获与重新遇见。R88 补上 Obsidian 的 Daily notes：每日笔记可以被当作
journal、todo 或 daily log，形态不是命运。

R97 给出另一条边界：Sunsama 的日计划是一段有开始和结束的**仪式**，不是被动首页。R98 给出
Apple Journal 的建议契约：建议降低选择成本，但用户仍然选择并写作。R99 与 R100 只作为真实用户
张力的证据，不能当作流行度统计：即时访问、文本可迁移、todo 与 work log 合一有价值；陈旧任务、
维护成本和"忘记打开"同样是真实失败模式。

这组研究先推出过一个候选假设：Today 只做**中断后的重新进入面**，不是仪表盘、第二套待办或
强制日计划。随后 `ADR-0264` 否定了额外这一层：可恢复文稿直接恢复；没有可恢复文稿时进入随记。
`docs/research/today-product-philosophy.md` 现在记录的是这段历史和最终取舍，不再把 Today 写成
当前首页。

### 本轮（2026-10-25 · 扩展首屏契约）的用法

R101–R116 是对第一轮产品集合的补充，不是"最佳笔记应用"排名。它们只用于回答四个问题：
启动时默认进入哪里、未选位置的新内容默认落在哪里、中断后怎样恢复、旧材料怎样重新出现。
逐产品对照、证据级别与适用边界写在 `docs/research/first-screen-contracts.md`。

R101、R104、R115、R116 分别证明 source/project notebook、resume-last-document、
library shelf 与 recent-content Home 是已经落地的不同契约；R102、R103、R106 证明 attention hub
和混合 home shelf 可落地，但也显示多个同等入口会争夺首屏。R113 与 R114 把"默认落点"和
"默认首页"分开：Inbox 可以是新笔记的落点，capture-first 也必须配合回顾。R110 与 R111 是中文
协作产品的旁证，但前者是 2021 年历史材料，后者会随企业管理员配置变化，均不能当作统一默认行为。
R112 的 Supermemory 属于 agent memory infrastructure，单独归类，不参与消费者首屏的迁移。

这些产品共同证明的是"首屏可以有不同契约"，而不是 OrgDown 应该叠加所有契约。OrgDown 最终选择
恢复活动文稿及其位置；没有可恢复内容时进入随记。回看是主动目的地，通过「整理 / 发现」两种视图
承载材料处理和跨时间发现，不加载到首页（`ADR-0264`）。

证据级别必须随结论一起读：

| 结论 | 证据级别 | 不能推出什么 |
| :--- | :--- | :--- |
| OneNote 恢复上次的 notebook/page | verified official | 所有用户都偏好恢复上次页面 |
| GoodNotes 登录后进入 Library View | verified official | 资料库比恢复上次内容更高效 |
| Miro 无 board URL 时进入 Home | verified official | Home dashboard 适合所有知识工具 |
| Trilium 无位置的新笔记进入 Inbox | verified official | Inbox 应该是默认首页或必须清空 |
| 语雀 2021 工作台是工作集散枢纽 | partial historical official | 当前语雀仍默认进入该工作台 |
| AFFiNE 把 Docs、canvas、tables 融合 | partial official positioning | 它的首屏默认落点是什么 |
| AppFlowy 有 workspace default view | partial official | default view 具体是哪一屏 |
| Supermemory 为 agent 提供长期记忆 | verified official | 它定义了消费者笔记产品的 Home |

采集失败也要留痕：OneNote 的旧 `support.office.com` 地址没有返回可用正文，改用当前
`support.microsoft.com` 页面；GoodNotes 与 Miro 的原始页面需要经 `r.jina.ai` 才能取得正文。
这些处理只改变取证路径，不改变引用的官方内容。没有取到原文的产品行为不进入结论。

### 本轮（2026-10-25 · 真实用户痛点）的用法

R117–R131 是一组自选择的 Hacker News 评论，用来发现失败模式与用户语言，不用于估计
流行度。每条都在 2026-10-25 重新通过 Hacker News Algolia item API 核对了评论正文、
作者、时间与 `https://news.ycombinator.com/item?id=<id>` 地址。证据摘录与产品推断分开写在
`docs/research/user-pain-evidence.md`。

这组证据支持五类彼此不同的痛点：捕获摩擦、积累后无法找到、维护系统本身变成工作、
中断后无法接上、旧材料无法重新遇见。它同时反驳了"一个首页满足所有痛点"的做法：
R117、R120、R121、R125 说明聚合更多内容会加重压迫；R118、R119、R126 支持捕获与提升
分层；R122 支持精确恢复；R128–R131 支持单独的 resurfacing 与 triage 机制。最终归属是：
恢复活动文稿、随记承担捕获、回看承担整理与发现、待办与日历承担承诺。

### 本轮（2026-09-16 · 命名调研）的用法

R83–R87 是"老用户母语"的一手依据：Org 给的是**动词**（capture → refile → review）与**对象**
（entry / headline / file / node / journal entry），没有"这一屏叫什么"这一栏；R85 还提醒"note"
在 Org 里另有所指。R88–R96 是这一族产品给两个面的命名对照（Daily notes / Journals / Pages /
页面 / 手记 / 备忘录 / 记录 / Objects）。结论与建议写在
`docs/research/naming-capture-and-notes.md`：**场所名不动、把"随手记"放到动作位**，中文若要给
文档面换名，Apple 已替中文选过的是"**文稿**"而不是"页面"。命名是产品决定，本文只给依据与代价。

### 本轮（2026-09-16 · 标签页调研）的用法

R73、R75–R78、R80 说明"多开 + 切换条 + 固定 + 第二块面 + 会话恢复"是这一族的共同形状；
R75 是**唯一一手写明的防爆炸机制**（preview tab），因此成为建议里的第一步；
R74 是第二个补丁（命名布局），本轮只登记不动手；R82 用来把"tabs"这个词的三种意思分开；
R79、R80 说明"条"和"侧栏"并存；R81 提供"标签条是可选项"的立场。结论与取舍写在
`docs/research/tabs-in-note-apps.md`，**是否保留标签页由产品决定**（`ADR-0089` 尚未被推翻）。

### 本轮（2026-09-14 · 渲染技术调研）的用法

R25–R29、R33 支撑「读的表面要真的渲染、文件不动」这一判断；R26 是实时预览的可行机制（含 `EditorView.atomicRanges`：被替换的区间在光标移动时被视为原子，原文见 CM6 装饰示例的 "Atomic Ranges" 一节）；R28–R30 解释 Logseq 为什么"高级"以及它为此付出了什么；R31–R32、R34 是另外两族的对照。R35 是**实现**强调时用的规范。R36–R37 是把**编辑面**也做成 Live Preview 的依据（2026-09-15）。结论写在 `docs/design/org-markup-rendering.md` 与 `docs/design/obsidian-alignment.md`，实现记在 `ADR-0043`、`ADR-0044`。

### 本轮（2026-09-15 · 内嵌语言）的用法

R41（`tagHighlighter` + `highlightTree`）与 R42（`LanguageDescription`）是 `ADR-0052` 的两根
支点：**一份**标签→类名映射，**一次**按需加载的语法，喂给**两个**宿主（编辑面的装饰、阅读面的
元素）。R27（Obsidian 跑在 CodeMirror 上）在这一轮从"印证"变成了"可直接照抄的机制"——它高亮围栏
代码用的就是 CM6 的语言支持，我们高亮 `#+BEGIN_SRC` 用的是同一个 API，差别只在我们的块名说
`emacs-lisp`、`sh`、`c`，而围栏说 `js`、`bash`、`c`。

R40（`parseMixed`）是**记下但未用**的一条：它是"一种语言里嵌另一种"的正规做法，我们的块只含一种。
数学习题（R38，Obsidian 用 MathJax 渲染 `$…$`）与 L5 的三条应用级能力（R39 悬停预览、R43 大纲与
反向链接）是下一层的候选，顺序写在 `docs/design/obsidian-alignment.md` §6.5。

这一轮新增的**采信范围**要写清楚：模型比对以本机浏览器里的真实渲染为准（`docs/guides/ui-probes.md`
的探针读取 `getComputedStyle` 的颜色与类名并截图），单元测试只回答"span 是否落在正确的字符上"。
两者都在 `ADR-0052` 的 Compliance 一节里列了名字。

### 本轮（2026-09-15 · 折叠槽）的用法

R44 与 R45 是同一件事在两个成熟产品里的写法，而且**说得出规则**：未折叠的箭头由指针进入
gutter/区块时出现，已折叠的箭头一直在。R46 说明这两件事 CodeMirror 都给了配置口
（`markerDOM`、`placeholderDOM`），所以 `ADR-0054` 不需要改库。三条一起支撑的结论很窄，只有
一句：**问题不在"要不要显示标记"，而在"什么时候显示、用什么材料画"**——而"材料"这一半问的是
`docs/design-system.md`，不是问任何一个编辑器。

### 本轮（2026-09-15 · 字面与字形）的用法

这一轮的起点不是资料而是**实测**：同一个句子在编辑器里量到 220.82px（等宽），在阅读面里
207.25px（系统字），字号与行高也不一样（16/22.4 对 17/26）——也就是"同一个文件，写和读不是同一套
文字"。R47 给的是把这件事**归类**的那句话：等宽不是"编辑器用哪种字"，而是"哪些内容的字符要对齐"
（code blocks and inline code）。于是规则写成三条：正文两面同字面同节奏；等宽只给代码；再往前
一步，**表格的源码也在其中**——那是我们自己的推理（`Tab` 按显示宽度对齐、文件里存的是空格），
R47 的原则支持它，Obsidian 没有这条。

同一轮还顺手把"哪些块算代码"从三处抄写收成 core 的一个函数（`blockPanelOf`）：这条规则一旦两面
各写一遍，`EXAMPLE` 在一个面是代码、在另一个面是散文，是没人能预料的差异。

### 本轮（2026-09-15 · 悬停预览）的用法

这一轮只用了一条资料，而且用得很窄：R39（Obsidian 的 Page preview）里那句**编辑视图要按住
Ctrl/Cmd 才预览**。它决定了整层交互的形状——阅读面悬停即预览、编辑面必须带修饰键，
松手即收起；其余（延迟 260ms、12 行/480 字、默认在下方、陈旧链接不显示、卡片不带控件）
都是我们自己的判断，记在 `ADR-0056` 的 Decision 与 Alternatives 里，没有假托给任何参考。

### 本轮（2026-09-15 · 大纲）的用法

起点是一句很主观的话——"折叠大纲的那个侧边条太丑了"——所以这一轮调研要回答的其实是
**"好看"能不能拆成可核对的几条**。答案是能，而且参考实现把每一条都写下来了：

* **缩进是几个像素，不是几列**：R49 直接给出 VS Code 的默认值（8px/级，范围 4–40）；
* **结构由引导线说明，而引导线默认只在指针进入时出现**：R49 的
  `renderIndentGuides: 'onHover'`；R51 说明这类线是"把嵌套层级可视化"的构件，不是装饰；
* **"当前那一行"要有三种状态**（静默 / 悬停 / 当前），而且当前不只是换颜色：
  R50 的 `--nav-item-background-active` 与 `--nav-item-weight-active` 就是这两半；
* **面板要有名字**：R52 的 Google Docs 面板标题就是 Outline，R43 的 Obsidian Outline 也是
  右侧栏里的一个面板；
* **当前节必须看得见**：R48 的 Typora 为这件事专门做了一条命令，我们把它做成默认
  （面板自带滚动 + `revealOffset`）。

反过来说，这一轮也**没有**把这些当一个清单照抄：Typora 的 Flat / 可折叠大纲、标题过滤，
以及 VS Code 的 sticky scroll（`enableStickyScroll`，默认开、最多 7 行）都记下未采纳——
前两条是新的产品决定（面板里再折叠一次，等于给同一份结构两套折叠语义），后者与我们
已经有标题与自己滚动条的面板重复。唯一一条**规范级**的改动来自 R53：当前行从
`aria-current="true"` 改为 `"location"`。

结论写在 `ADR-0069`，规则写进 `docs/design-system.md` §7「大纲」。

### 本轮（2026-09-15 · 大纲面板与导轨）的用法

这一轮接着上一轮问同一个问题的后半段：上一轮回答的是"一棵树怎么画"（缩进、引导线、当前行、
面板要有名字），这一轮回答的是**"这个面板本身长什么样、能不能收起来"**。四条资料各管一半，
而且都对得上我们已有的词汇：

* **面板 = 头部 + 自己的身体**：R60 把 Outline 说成 Explorer 里的一个 **section**，"when
  expanded, it shows the symbol tree" —— 展开/收起的对象是**区块的正文**，不是整个东西消失；
  R59 说清这个区块里装的是**当前笔记的标题**、点一下就跳过去。于是我们的头部是「图标 + 大纲 +
  节数 + 折叠按钮」，下面是自己的滚动区（`ADR-0078` §1）。
* **收起是一条命令、一个按钮，而且收起之后要有东西留下来**：R61 的
  `View: Toggle Secondary Side Bar Visibility` / `⌥⌘B` / title bar 按钮是三处入口，
  而隐藏 Activity Bar 是**另一个**开关 —— 这正是我们"面板收起来变成导轨"的出处（§2）。
* **默认不能藏**：R62 那句 "Avoid hiding the sidebar by default to ensure that it remains
  discoverable" 直接决定了 `outlineFolded` 的默认值为 `false`（§3）。
* **侧栏容不下多级**：R62 的 "no more than two levels of hierarchy in a sidebar" 加上
  R59 的"这个面板就是标题列表"，决定了导轨**不画缩进、只画长度**：44px 宽的条里，深度只能花在
  刻度长短上（§2）；这条是我们自己的推论，两页资料都只说"别太多级"，没有一个替我们规定画法。

"像别人那样"到这一轮**没有**变成照抄：VS Code 的 Sort By 与过滤框、Obsidian 的拖动改顺序
都没有进来（前者是代码符号表的工具，后者是对文件写入的另一种决定），三条限制写在
`ADR-0078` 的 Alternatives 里。

### 本轮（2026-09-16 · 折叠导轨为什么还是丑）的用法

起点还是那句主观的话——"折叠大纲的那个侧边条也太丑了吧"——但这次要回答的不是"树怎么画"，
而是**"一条 48×817 的空柱子怎么才能不像没画完"**。上一轮（`ADR-0092`）已经把它从"等距的
几根短横线"改成"按行放置的标尺"，实测下来仍然有两处说不通，两处都在参考里找得到对应：

* **导轨不该只画标题**：R63 的 minimap 是"整个文件的形状"，不是"文件里符号的形状"；
  R69 的 Sticky Scroll 才是"我在哪一层"。一条 41 行、5 个标题的笔记，导轨上原来只有 5 根
  3px 的短线加一条 700px 的发丝线——那是在画目录，不是在画文件。于是新增一层**写作的块地图**
  （连续写下的行合成一块，长度就是它有多长），小节标记仍在上层（`ADR-0108` §1、§2）。
* **"当前"不该靠把标记本身染蓝**：R67 把这件事写得很直白——M2 用 "icon color, weight, and fill"
  表示激活，M3 换成 "a **pill-shaped active indicator**"，并且限定 "Use the active indicator
  only for the current open page"。我们原来的画法是染蓝 + 放大 1.5 倍，33×5px 的一条饱和蓝，
  读起来就是滚动条滑块。现在药丸在大纲面板里本来就有一枚（当前行），导轨用同一枚（§3）。
* **深度不该只花在长度上**：R67 的同一条规则（"color, weight, and fill"）提示的是"一个维度不够"；
  在 48px 宽的列里，长度 22/17/12/8 的差别要拿尺子量，所以再叠一层**粗细 4/3/2**（§4）。
* **窄条只写一个名字是一种形态**：R68 的 `NavigationRailLabelType.selected` 就是"只有选中的那个
  显示标签，并且动画进出"——导轨不写字、指针问起时用一张卡片说一个名字，不是我们省事（§5）。

这一轮同样**没有**照抄：M3 的徽标（"counts or status"）我们记下未用——节数放在头部左侧已经
回答了同一件事，再在图标角上挂一枚数字是同一个数出现两次；"drag the shaded area"（R63 的视口
阴影）仍是未做的那一条（两个面报告滚动的方式不同，写在 `ADR-0108` 的 Consequences 里）。

### 本轮（2026-09-16 · 固定笔记）的用法

这一轮要回答的是"固定"到底是一条什么承诺，所以调研只找**写得下承诺**的那一页。R70 是 VS Code
的 Custom Layout，它把四件事一次说完：固定排在未固定的**前面**、不随标签多而滚出视野、在
"Close Others / Close All"里不关、**超过打开上限也不关**，取消就是"点那枚图钉"。`ADR-0109`
的四条规则（§1 排序、§2 不被挤掉、§3 显式关闭仍然关、§4 重命名与删除跟着走）都对着这几句写，
其中 §3 是我们自己的判断：一条"关不掉"的标签在只有键盘时是一个陷阱，VS Code 说的是"批量关闭
命令不会碰它"，不是"你关不掉它"。

这一轮也**顺手发现了一个真缺陷**，而它不是任何资料提的：`ADR-0089`（"打开的东西属于工作区"）
写下的承诺——重开应用回到上一篇——在真机上从来没有生效过，因为工作区的配置是**首帧之后**才读
进来的，而打开列表在挂载时就用**默认值**播了种，然后又把这份默认值写回文件。资料在这里帮不上
忙（这是本仓库自己的时序），所以修法写在 `ADR-0109` 的 §5：`status` 在配置文件读进来之前一直
是 `resolving`，`HomePage` 在渲染里就决定"回到哪一篇"而不是在一个 effect 里和重定向抢。

同一页（R70）随后又支撑了这一轮的后半段（`ADR-0110`）：重排与"关闭其他/全部"。它把两件事都写成
一句话——固定的标签"**do not close when using editor tab commands such as Close Others or Close
All**"，以及"**You can pin and unpin editors by dragging and dropping their tabs between the two
rows**"。所以我们的拖放不只是在排序：**落进固定组就是固定，拖出去就是取消固定**——分界线因此不是
装饰，而是标签跨过的那条线；而"关闭其他/全部"两条命令必须把固定的标签留下，否则每次收拾桌面都
要重新钉一遍。

### 本轮（2026-09-16 · 拖放的两个结果）的用法

这一轮的问题只有一个：**一次拖放到底会移动还是复制**。R71 是 Apple 的一手答案，而且它把每一句都
写成了可执行的形式：

* **默认值**："dropping selected content **within the same container moves it**, whereas dropping
  content in a different container copies it"，并且"moved content **exists only in the destination**;
  copied content **exists in both locations**"——`ADR-0112` 的两半。
* **改默认值要有理由**："prefer the one that is **least likely to result in frustration or data
  loss**"。这一句是我们**没有**照它的字面做的地方：按原文，跨笔记（不同容器）应当默认复制，而
  我们保持移动（命令先立的规矩，`ADR-0099`），理由是同一个工作区里的两篇笔记不是"两个容器"，
  而且每次把一段整理进另一篇都会在源文件留下副本、撤销要撤两个文件——这比"偶尔想把原段留下"
  更常让人不快。**这个偏离写在 `ADR-0112` 的 Context 里，不是悄悄略过。**
* **修改键**："check for the **Option** key **at drop time** … If people stop holding Option before
  dropping content in the same container, the drag operation results in a move"——所以 Option 的
  状态是**每次移动都读**、松手时再读一次，而不是按下把手时锁死（我们原来差点这么做）。
* **落点要说会发生什么**："Show people whether a destination can accept dragged content … provide
  visual cues that help people identify **one at a time**"——于是"虚线 = 原件留下"成了这一族里
  唯一的第二种线型（`ADR-0112` §5），而 R71 的"一个时刻只指一个落点"正是 `ADR-0111` 已经做的。
* **落下去之后**："maintain the content's **selection state in the destination** … people expect the
  content they drop to **remain selected**"——复制的光标跟到副本上，源文件一字不动，这条与
  `ADR-0094` 早就写下的"光标跟着块走"是同一条。
* **多件一起拖**（同一天补上，`ADR-0114`）："**Support multi-item drag and drop when it makes sense.**
  People appreciate the convenience of **dragging a group of items to a destination, instead of
  dragging each item separately**."——在这一句上我们**没有**再造一套"挑块"的状态：文本编辑器本来
  就有一个"选了哪些东西"的表示（选区），所以把手搬的就是选区碰到的那些块；`Shift` 点把手从光标锚点
  延伸，与文本里 Shift 点击是同一条规则。
* **自动滚动**（同一天补上，`ADR-0113`）："**Scroll the contents of a destination when necessary** …
  the content can **automatically scroll** as people move the item over it … but if they continue the
  drag operation **outside of the container**, automatic scrolling is no longer necessary."——这一句
  逼出一个我们原本会猜错的事实：**滚动条不在编辑器上**。一篇笔记的编辑器没有自己的高度，滚的是
  页面那一列（实测 demo 笔记比窗口高 1742px），所以 `scrollerUnder(x, y)` 是"问指针底下是谁、
  往上找第一个真的能滚的祖先"，而不是"滚编辑器"；指针离开容器就自然不滚（正是后半句）。
  速度按进入边缘的深度线性增长、封顶 14px/帧；每一帧都要**重新问一次落点**——内容在动、指针没动，
  不重问的话线会留在原处而块落到别的地方。

采集不到的一条：Chrome 帮助的"固定标签页"（`support.google.com/chrome/answer/9054634`）连接
超时（15 s，0 字节），所以浏览器那一族的规则这一轮没有采信；R70 的四条已经足够支撑决定，
宁可少一条来源，也不凭印象写。

### 本轮（2026-09-16 · 把关掉的东西要回来）的用法

这一轮是 `F-OE-005` 的 `AC-OE-005.5`（"跳转器里能看到已打开的、最近关闭的、还有工作区"）里拖得最久
的一条。`ADR-0115` 只用了一条外部依据，但它恰好是**这个动作在别人家的名字**：R72（VS Code 官方
macOS 快捷键表）写着 "**⇧⌘T** — **Reopen closed editor**"。于是设计里两条最容易争的地方直接定了：
**用哪个和弦**（就是它），以及**重开之后要不要切过去**（VS Code 的行为是要，所以我们的地址跟着那篇
走）。剩下的是我们自己的判断，都写在 `ADR-0115` 里：这份清单**属于工作区**（与 `openTabs`/`pinnedNotes`
同类，`ADR-0009` 的那条纪律）、只装**没打开着的**笔记（从别处打开一篇就把它从清单里拿掉）、上限十条、
排序是"固定 → 刚关掉 → 文件时间"三层而不是混在一起。

顺带一条**方法上的收获**：这一轮第一次把**官方 PDF**当一手来源用（VS Code 的快捷键表只有 PDF 版），
取回后在本机用 `pdftotext -layout` 转成文本再 `rg`，比去猜 HTML 页面里的锚点省事得多——以后遇到
"只有 PDF 有"的官方材料就照这个来。

### 本轮（2026-09-15 · 日历 feed 的版本号）的用法

这一轮没有调研"怎么做"，而是**查证一个已经写下的承诺**。`ADR-0037` §3 同时写着两句话：
`DTSTAMP` 用生成时刻，以及"没有变化就 304"。两者不能同时成立——`ETag` 是整段文本的 sha1，
而 `DTSTAMP` 每秒都在动。诊断来自一条只偶尔失败的测试（两次请求跨过秒边界时 `200` 而不是 `304`），
不是来自任何资料；**资料用来决定怎么修**：

* R54 说明 `DTSTAMP` 本身就有两种读法（"对象被创建" / "信息最后被修订"），所以我们选的不是
  "违背标准"而是"标准里的另一半"，并且必须把这个选择写清楚而不是假装没这回事；
* R55 给出 `If-Modified-Since` 的三条硬规则（`If-None-Match` 优先、非法日期必须忽略、按源站时钟
  比较），所以"顺手把 `Last-Modified` 也发出去"不是一句口号，而是有明确边界的十行代码。

结论与更正写在 `ADR-0037` §3（含 Alternatives 里那条"保留生成时刻、把它排除在验证器之外"——
合法的弱验证器做法，被否掉的理由写在那里）。

### 本轮（2026-09-15 · 值得重温）的用法

这一轮的调研是**为了把一条边界画清楚**，不是为了找做法。US5 要的是"每天/每周挑几条值得回头的"，
而这个领域成熟的做法（R56）是**间隔重复**：它效果好，代价是**必须记下你每次复习的表现**——
一份应用自己的状态。我们的全部状态是文件（`ADR-0002`），所以那条路我们不走，而且要在界面上说清
我们说的是哪句话：**"15 天没动过"是文件自己的日期，不是"你 15 天没看过它"**——后者我们不知道，
假装知道就是编。R57 给了另一端的证据：Obsidian 的 Random note 一个字都不记，靠"重新遇见"。
我们的位置在两者之间且更靠近 R57：**不记状态，但也不是随机的**——每条候选都要能说出它为什么在
名单上（规则），而"现在为什么值得看"才交给 agent（判断）。

### 本轮（2026-09-15 · 导入 Markdown）的用法

这一轮先问的是"这件事要不要自己做"。R58 回答了"有人做过，而且做得比我们能做的好"——pandoc 在同一个格式表里
同时有 Markdown、HTML、OPML 和 Emacs Org mode，所以"再写一个 Markdown 实现"没有正当理由。但**不调用它**也有
理由，而且理由不是骄傲：导入是**预览先行**的（先给你看会变成什么，再按按钮），而 shell 出一个版本不受我们控制的
程序，会让预览变成对别人行为的承诺。于是分工写成：我们的迁移器只承诺那张映射表，并把读不懂的东西列出来（`kept`）；
想要完整转换的人，自己跑 `pandoc -f gfm -t org`，工作区就是一个文件夹，跑完放进来即可。

### 本轮（2026-09-15 · 折叠导轨重画）的用法

这一轮的起点同样是**实测**而不是资料：在跑的 demo 数据集里，折叠后的大纲是一条 44px 宽、
142px 高的浮起小卡片——一个按钮加五根几乎等长的短横线，没有轴线、没有和笔记的任何关系，
读起来像骨架屏（截图与量到的数值见 `ADR-0092` 的 Compliance）。R63 与 R64 回答的是"这条窄
列本该画什么"：**位置是它的原生坐标**（右侧、按内容所在处画、读数来自明暗而不是文字）；
R65 补上另一半——收起之后留下的东西要**和收起前落在同一处**（Obsidian 的 ribbon 在左栏关闭
后依然在，我们的展开按钮与折叠按钮量下来是同一个中心点）。R62（侧栏最多两级）在本轮里第二
次被用到，这次是"导轨不画缩进、深度只花在长度上"。

三条一起支撑的结论只有一句：**导轨是文档的标尺，不是文档目录的缩小版**——长度说深度、位置说
在哪儿、指针停上去才说话。数值（车道 14px、标记 22/17/12/8px、放大 1.8 倍）没有一条来自外部
资料：它们是本仓库自己的绘图参数，写在 `docs/design-system.md` §7 与 `ADR-0092` 里，并与
`ADR-0034` 的时间标尺共用同一份 `dockScale`。

### 本轮（2026-09-15 · 捕捉框录音与外壳权限）的用法

这一轮只采信了一份资料，因为只有一个问题需要外部答案：**桌面外壳该放行什么**。R66 同时回答了
三件事，而且三件都不是我们猜的——"只写一个 handler 就是半套"（检查在前、请求在后，所以平台
自己要求两个都实现）、"边界是来源而不是帧"（官方示例按 origin 判断，并明说子帧要用 `requestingUrl`）、
以及"`isMainFrame` 对 `fileSystem` 永远是 `false`"（所以它不能当门，否则文件夹选择器会静默坏掉）。
结论写在 `ADR-0093`：**外壳只放行功能真正用到的东西，且只对自己的来源放行**——文件夹选择器、
一次性的剪贴板读取（`ADR-0012` §5）与只用麦克风的 `media`，其余照旧拒绝。

录音本身为什么没有外部资料：它是浏览器原生能力（`MediaRecorder` + `getUserMedia`），而这个仓库
早就在用（`F-CI-005`）；这一轮新增的不是技术选型，而是把三处录音收成一份规则（`useVoiceNote`），
以及承认"功能到了、放行名单没到"是一个真问题——那条判断来自我们自己的代码与用户故事，不来自
任何文档。

### 用参考实现当判据（2026-09-14）

调研能回答"为什么差"，回答不了"边界字符到底怎么算"。后者交给了参考实现本身：本机 Emacs
（`/opt/homebrew/bin/emacs`）以 `-Q --batch` 加载 `org-element`，对同一批行跑
`org-element-parse-buffer`，把 `bold`/`italic`/`underline`/`strike-through`/`verbatim`/`code`
对象打印出来。结论（已写进 `ADR-0043` 的测试注释）：

* `(*bold*)` 是粗体（`(` 属于 `PRE`），`*bold*text` 不是（`t` 不属于 `POST`）；
* `*粗体*。接着`、`（*粗体*）` **都不是**——Org 的 `POST`/`PRE` 是 ASCII 集合；
* `see /usr/ ok` 是斜体（Org 的既有行为，不是我们的 bug）；
* `*a =b= c*` 同时含粗体与 verbatim（**允许嵌套**）；
* `**bold**` 在 Emacs 里是"粗体里的粗体"，我们暂不表达，作为已知差异记录。

## 采集但不可用（如实记录）

| 资料 | 结果 |
| :--- | :--- |
| Anthropic / Claude 官方 Citations 文档（`platform.claude.com`、`claude.com/blog`） | 该地区不可访问；已用两种方式各验证一次（内置浏览器 + `curl`），均返回 "App unavailable in region" |
| `r.jina.ai` 正文代理 | 连接超时，未使用 |
| `www.ixd.prattsi.org` | 证书域名不匹配，改用无 `www` 的地址（R13） |
| Google Calendar 帮助（`support.google.com/calendar/answer/37100`） | 连接超时两次，未取到原文；"Google/Outlook 由**他们的服务器**抓取订阅 URL，故需公网可达"这一条因此是**机制推断**（订阅方在服务端拉取），未取得一手文档，已写进 `ADR-0037` 的约束里并标注 |
| Microsoft 支持（Outlook 订阅互联网日历） | 抓取返回空内容（跳转/拦截），同上，未采信为证据 |
| 搜索引擎（Mojeek / DuckDuckGo / Bing） | 均要求 JS 或返回验证码，本轮未用于取证 |
| Typora 官方文档（`support.typora.io`、`typora.io`） | 首次采集（2026-09-14）两次连接超时（35 s / 25 s），未取到原文；Typora 的"单缓冲区所见即所得"因此**没有**进对比表（宁可缺一格，不凭印象写）。**2026-09-15 复查已取到**大纲面板那一页（R48），"详见即所见"仍未取到 |
| Outline `rich-markdown-editor` README、AppFlowy README（`raw.githubusercontent.com`） | 连接超时（各 25 s，0 字节），未采信 |
| Obsidian v0.13.14 更新日志（Live Preview 首次发布） | `obsidian.md/changelog/2021-12-17-desktop-v0.13.14/` 返回 404 页（"You found an unresolved link"），未采信；Obsidian 一侧改用 R27（Editor API 一手文档） |
| Obsidian Help `live-preview-update`、SilverBullet `Live Preview` 页面 | 都是客户端渲染的单页应用，`curl` 只拿到外壳（正文 14–35 字节），未取到正文；SilverBullet 的定位改用其官网一句话（见 `docs/design/org-markup-rendering.md` 的说明） |
| `raw.githubusercontent.com`（2026-09-15，取 Obsidian Help 的 Markdown 原文） | 连续多次连接超时（各 20–25 s，0 字节），同一份内容改走**渲染后的官方站**取到（R59）；这也说明为什么每一条都要带链接与取回方式 |
| Wikipedia 的 Chinese word segmentation / TF–IDF 两页（2026-09-15，为「新兴主题」试探） | 前者重定向到 *Text segmentation*，且页面自己挂着"需要更多引用"的模板；后者没取到可引用的定义句。**分词与词频这两件事本轮没有采信任何外部来源**：`ADR-0071` 的取舍（不做分词器、用文档频率数词）依据的是我们自己索引里的算术与 `ADR-0036`/`ADR-0070` 的纪律，所以宁可少一行，也不拿半篇维基当依据 |
| `m3.material.io`（2026-09-16，导航栏 `navigation-rail` 三页） | 是客户端渲染的应用：`curl` 拿到的正文只有一句 "This website requires JavaScript."（61 KB 外壳）。改用浏览器渲染后取到 Overview / Specs / Guidelines 三页正文（R67），并截图留档（`/tmp/orgdown-research/m3-nav-rail-*.png`）——凡"SPA 只给外壳"的站点，这一轮的做法是**渲染后读**，不是放弃 |
| `developer.android.com`（2026-09-16，Compose 的 `NavigationRail` 指南） | 两次连接超时（各 25 s，0 字节），未取到；同一件事改用 Flutter 的官方 API 文档（R68），它给的是同一族 Material 实现里的标签规则 |
| `support.google.com/docs`（2026-09-16，Google Docs 的"大纲"帮助页） | `curl` 20 s 与浏览器 45 s 各失败一次（连接超时），未取到原文；**所以这一轮没有引用 Google Docs 大纲面板的"横线长度=层级"这一观感**（它出现在别处文档 R52 里，当时取到过），宁可少一条依据，也不凭印象写 |
| `support.google.com/chrome`（2026-09-16，Chrome 的"固定标签页"帮助页） | 连接超时（15 s，0 字节），未取到原文；浏览器一侧的"固定"规则未采信，改用 R70（VS Code 的 Pinned tabs，同一天取到全文） |
| `notion.com/help`（2026-09-16，为"把块拖到页面名上就搬过去"找一手说明） | 帮助中心的页面地址猜了三个（`/help/guides/drag-and-drop`、`/help/create-a-page`、`/help/editing-formulas`）都返回 404，`/help` 本身是客户端渲染的壳（正文 3.6 KB 全是导航）。**所以 `ADR-0111` 没有引用 Notion 的拖拽**：它的依据是仓库自己的两条（`ADR-0094` 的手势 + `ADR-0099` 的落点规则）与"落点由指针底下那个元素说了算"这一条设计原则，不是"别人也这么做"（记得别人是这么做的，但没有取到可引用的原文，就不写进依据） |

| `notion.com/help/tabs`、`/help/notion-new-tab-extension`（2026-09-16，为"Notion 有没有编辑器标签页"取证） | 页面存在（HTTP 200）但正文由客户端渲染：`curl` 只拿到导航壳（正文 ≤ 4 KB，与上一次为拖拽取证时同一现象）。**所以调研文档里没有对 Notion 下任何结论**：不写"它有页内分页签"，也不写"它没有编辑器标签页" |
| `help.bear.app`（2026-09-16） | 域名解析失败（`Could not resolve host`）；`bear.app/faq/` 是 JS 壳（正文 2.8 KB）。Bear 的"多窗口还是多标签"未采信 |
| `support.craft.do`（2026-09-16） | 正文取不到；只在样式表里看到 `--topbar-tabs-height` 这个变量名，**不作为证据** |
| `wiki.heptabase.com` / `support.heptabase.com`（2026-09-16） | 只在 YouTube 标题里看到 "tab groups"，wiki 正文没有可引用的句子；未采信 |
| `help.remnote.com`（2026-09-16） | 客户端渲染的壳（正文 2.5 KB），未采信 |
| Roam Research 官网与帮助（2026-09-16） | 官网是 JS 壳（正文 4.7 KB），帮助是一张 Roam 图谱；取不到可引用的原文，"右侧栏"这一条没有进对照表 |
| Todoist 官方 Today 帮助页（2026-10-25） | 返回 404，另一路径被 Cloudflare 403 拦截；**本轮没有对 Todoist 的 Today 语义下结论**，只保留 Things 与 Sunsama 的官方证据 |
| Microsoft To Do 官方帮助（2026-10-25） | 一次 SSL 证书域名不匹配，另一路径 404；未取到原文，**不采信**，也不据此推断 Microsoft To Do 的默认首页或 Today 行为 |
| Mark et al., *The cost of interrupted work*（2026-10-25，DOI `10.1145/1357054.1357072`） | Crossref 只返回题录元数据，没有摘要；未取得可核验的行为结论。该论文**不进入**本轮证据表，也不据此断言中断成本的数值 |
| Altmann, *Task interruption and resumption*（2026-10-25） | UCI PDF 请求超时；eScholarship PDF 返回空文件。没有可引用的正文，不采信 |
| PubMed prospective-memory 页面（2026-10-25） | 被 cookie 要求阻断，未取得正文；本轮不据此推断 prospective memory 的结论 |
| 搜索引擎（DuckDuckGo html 端点，2026-09-16） | 连接失败（`Could not connect to server`）；Bing/Google 未再尝试。**因此这一轮没有做"社区怎么说"的横向取证**，只有厂商自己写下的东西 |
| `obsidian.md/changelog/2022-10-13-desktop-v1-0-0/`（2026-09-16，为取"标签页发布时的说法"） | 404；changelog 索引页是 JS 壳。改为直接引用 Obsidian Help 的 Tabs 页（R73），不写"哪个版本引入的"这一条 |
| `www.gnu.org` 的 Emacs 手册页（2026-09-16） | 403（拒绝），改从 Savannah 的 cgit 取 `etc/NEWS.27` 原文（R81），同一件事有一手证据 |
| Logseq `static/locales/*.json`（2026-09-16，想取它的**中文**界面词） | 该路径 404（`api.github.com` 的目录接口也返回 Not Found）；**所以命名调研只引 Logseq 的英文词**（Journals / Pages），中文译法未采信 |
| Amplenote 官网（2026-09-16，想看 "Jots" 这个叫法） | 页面是 JS 壳（正文 60 字节），未取到；"Jots"这条先例没有写进对照表 |
| Google Keep 帮助（2026-09-16，想看"Take a note…"的官方中文措辞） | 本轮未尝试（`support.google.com` 在此前轮次多次超时），**所以命名对照表里没有 Keep** |
| Things / Todoist 的 "Inbox"（2026-09-16） | 本轮没有取证（索引里 R3/R4 是它们的 Today/Upcoming 与 Scheduling，不是 Inbox）；**"任务类应用普遍用 Inbox"这句话因此没有写进命名文档** |

## 工具备注（2026-09-14）

`web-access` skill 的依赖检查：Chrome（端口 57980）与 Microsoft Edge（端口 9222）均已开启远程调试，CDP 可用（第一次在沙箱内检查时报"未连接"，是沙箱看不到端口所致）。公开文档仍优先走 `curl`；需要登录态或反爬的站点再走 CDP。

## 复现方式

```bash
# 取回原文（HTML）
curl -sSL -o page.html "https://example.com"

# 转成可读文本（本仓库外的一次性脚本，脚本内容见本次会话记录）
python3 html2text.py page.html 4000
```

本地快照只存在于临时目录（`/tmp/orgdown-research`），**没有**复制进仓库：这些是第三方内容，仓库里保留链接、结论与评分即可。
