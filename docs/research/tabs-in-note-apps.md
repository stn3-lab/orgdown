# 多文档打开方式：竞品调研

> 目的：决定 OrgDown 要不要保留"标签页"（`ADR-0089`）。本文**只写取到原文的结论**，
> 取不到的一律进文末的失败清单，不凭印象补。
> 采集时间：2026-09-16（Asia/Shanghai）。方式：`curl` 直取官方文档、官方仓库文件、GitHub API。
> 相关：`F-OE-005`、`ADR-0089`（一个标签页就是一篇笔记）、`ADR-0104`（只读右栏）、
> `ADR-0109`（固定）、`ADR-0110`（拖拽排序）、`ADR-0115`（关掉还能要回来）。

## 1. 结论摘要

**"能同时打开很多文档"在这个品类里是默认能力，没有人只允许开一篇。**分歧不在"要不要多开"，
在**用什么承载多开**。取到原文的八家里：

| 它们共同有的四件事 | 谁有 |
| :--- | :--- |
| 一条**切换条**（tabs） | Obsidian、VS Code、Anytype、Zettlr、SiYuan、Logseq；Emacs 从 27 起可选；Tana 的 "tabs" 是**视图**不是编辑器标签页 |
| **固定**（把"我会回来"从"我开着"里分出来） | Obsidian、Zettlr、VS Code（我们的 `ADR-0109` 已做） |
| **第二块面**（把两篇同时放在眼前） | Obsidian 的 tab group / split、Zettlr 的 split（每个 split 有自己的条）、Logseq 的右侧栏（我们的 `ADR-0104` 已做，只读） |
| **会话恢复**（下次打开还在） | Obsidian（"custom layouts that persist until the next time you open the app"）、Anytype（"open tabs come back when you relaunch"）（我们的 `openTabs`/`activeTab` 已做） |

**我们能学的一条硬机制**：VS Code 的 **preview tab**——单击只是"预览"，复用同一个标签页，双击或
开始编辑才真的占用一格。这是本轮唯一取到原文的"标签页爆炸"解法，而我们现在的规则是**满了丢最旧的**
（`ADR-0089` §2），比它粗暴。

**一条反例**：Tana 把 "tabs" 做成数据的一种**视图类型**（和 outline / table / cards 并列），
不是窗口级的标签页——同一个词在两个产品里指的不是一回事，讨论"要不要 tabs"时得先说清是哪一种。

**一个形态学提醒**：Obsidian 桌面有标签页条，**手机上不画那条条**，改成导航栏上的一个"标签计数"。
说明这条条是桌面形状的控件，不是每种屏幕都必须有。

## 2. 逐家对照

| 应用 | 有编辑器标签页 | 取到原文的形态 | 依据 |
| :--- | :--: | :--- | :--- |
| **Obsidian** | 有 | "work much like tabs in other apps, such as web browsers"；新标签 `Cmd/Ctrl+T`；拖拽排序/拖动成组；右键 **Split right / Split down**；**Pin**（"Links in a pinned tab always open in a separate tab"）；**Stack notes**（"slide them over other tabs"，注明受 Andy Matuschak 的 sliding notes 启发）；可拖出成 pop-out 窗口；手机端用"tab counter"管理 | R73、R74 |
| **VS Code** | 有 | 单击 = **preview tab**（复用一格，斜体标记），双击或开始编辑才落地；`workbench.editor.enablePreview*` 可关；**Pin**（"always be visible"）；wrapped tabs；标签序号 | R75（与既有的 R70、R72 同一族） |
| **Anytype** | 有 | "Open multiple Objects side by side in a tab bar… **just like in a browser**"；`Ctrl/Cmd+click`、中键、右键 "Open in new tab"、`Cmd/Ctrl+T`；**逐条写明"为什么"**：keep context open（"read your notes in one tab, write the report in another"）、compare side by side、stack work in progress、**restore your session** | R76 |
| **Zettlr** | 有（每个 split 各一条） | "Each individual split element has a tab bar on top of its file editor or viewer area"；文件名/标题/一级标题可切换显示；拖拽排序；**Pinned Tabs**：带图钉、永远排在最前、"essentially means that you cannot accidentally close it" | R77 |
| **SiYuan** | 有 | 官方 README 的一句功能列表："**Multi-tab, drag and drop to split screen**" | R78 |
| **Logseq** | 有（顶部）+ 右侧栏 | 官方帮助里右侧栏是主叙事："You can **shift + click** to open any page, heading, or reference"；标签页存在由官方 issue 的界面描述佐证（"the tabs **on top of the screen**"，"opening a new tab by **control + clicking** on a page on left sidebar"）——**两条并存**，不是二选一 | R79、R80 |
| **Emacs** | 27 起可选 | `etc/NEWS.27`："The new command `tab-bar-mode` enables the tab bar at the top of each frame"——标签条是**可选模式**，buffer + window 仍是本体 | R81 |
| **Tana** | 不是编辑器标签页 | "The same data can be shown as an outline, table, cards, calendar, list, **tabs**, or side menu"——`tabs` 是**视图类型** | R82 |

## 3. "tabs" 这个词在竞品里有三种意思

1. **编辑器/窗口标签页**（Obsidian、VS Code、Anytype、Zettlr、SiYuan、Logseq）：一条横杠，
   一格一份文档，切换即换眼前这份。
2. **视图或内容里的分栏**（Tana 的视图类型；Notion 一类产品里"页内分页签"也是这个意思）：
   和文档的打开状态无关，是**内容的结构**。
3. **结构性的分区**（OneNote 的笔记本分区一类）：不是"我打开着哪几篇"，是"这块知识属于哪一节"。

我们做的是第一种（`ADR-0089`：一个标签页就是一篇笔记，标签条属于窗口、不属于页面）。

## 4. 与我们现状的对照

| 机制 | 竞品 | 我们 |
| :--- | :--- | :--- |
| 切换条 | 六家里都有 | 有（`ADR-0089`） |
| 固定 | Obsidian / Zettlr / VS Code | 有（`ADR-0109`：钉住的不被上限挤掉、不被"关闭其他"带走） |
| 拖拽排序 | Obsidian / Zettlr | 有（`ADR-0110`） |
| 关掉还能要回来 | 浏览器与 VS Code 的 `⇧⌘T`（R72） | 有（`ADR-0115`） |
| 第二块面 | Obsidian split / Zettlr split / Logseq 右侧栏 | 有，但**只读**（`ADR-0104`：看而不改，双写的问题留给以后） |
| 会话恢复 | Obsidian / Anytype | 有（`openTabs`/`activeTab`） |
| **预览标签页** | VS Code | **没有**：我们满 20 格丢最旧的 |
| **命名布局**（存下一套"打开的几篇 + 侧栏状态"） | Obsidian Workspaces | **没有**（我们只有"上次的样子"） |
| 手机形态 | Obsidian：不画条，用计数 | 未做（还没有手机端） |

## 5. 三条可选路线

**A. 保留标签条，补上 preview（推荐）**
理由：这个品类的用户已经被浏览器训练过"多开 = 标签页"；六家里六家都有条；我们的 `openTabs`
恢复、固定、拖拽、重开都已经在，删掉是**净损失状态**而不是净简化。缺的那一块是防爆炸：
把"单击链接/从快速跳转进来"变成**预览格**（复用同一格），只有"开始编辑/双击/固定"才落地。
代价：多一个状态位（哪一格是预览格），以及一处必须解释清楚的规则——预览格被替换时，用户刚看的
那篇会消失（VS Code 用斜体、以及"preview"的措辞承认了这一点）。

**B. 删掉标签条，只留"第二块面 + 切换器"**
这是 Notion / Tana 那一族的样子：没有横条，靠侧栏、侧边预览和搜索切换。代价有三条：
① `F-OE-005` US-OE-005.1 与 AC-OE-005.1/AC-OE-005.5 要改写（PRD 变了，不是实现变了）；
② "读 A 写 B 来回切"这件事会退化成"每次都要重新导航一次"——竞家里唯一没有条的两家，
靠的是**频繁往返的对象都在同一个视图里**（Tana 的视图、Notion 的数据库视图），而我们的笔记
是**文件**，不是视图里的行；
③ 我们已经写进 `ADR-0089`/`0109`/`0110`/`0115` 的四条承诺要一起撤，其中"关掉还能要回来"和"固定"
在只有一份文档的界面里没有意义。

**C. 保留但克制：条只在"开了两篇以上"时出现，且默认 20 格上限降到更小**
这是把"少一块 chrome"的诉求和"能多开"的诉求折中。证据上：Obsidian 与 Logseq 的帮助都把这条
描述成**常驻**的横条（两家的原文都没有写"什么时候隐藏它"），而我们的 `ADR-0089` 已经写了
"什么都没开的时候不画条"，所以这条路我们其实**已经在走**，只是可以走得更远（比如上限降到 8，
或把预览格算作 0.5 格）。

## 6. 我建议的下一步（等你定）

1. **保留条**，并补 **preview tab**：`Cmd/Ctrl+click`、快速跳转、时间线里点链接 → 复用预览格；
   双击或开始编辑才固定成一格。这条规则一句话能说清，且是竞品里唯一一手写明的防爆炸机制。
2. **命名布局**（Obsidian 的 Workspaces）：等真的有人抱怨"每次都要重新摆一遍"再做——它是"标签页太多"
   的第二个补丁，而我们连第一个都还没打。
3. **不做**：把条换成侧栏。理由见 §5B。

如果你的判断是"这个功能本身不该有"，那我需要你给的是一条**替代承诺**：多文档来回切换时，
读者用什么保持位置（现在的答案是 `ADR-0104` 的只读右栏 + 快速跳转；它够不够，是产品判断，不是调研能定的）。

## 7. 来源

评分沿用 `docs/research/references.md` 的两维约定（内容质量 / 启发质量，1–5）。

| 来源 | 类型 | 内容 | 启发 | 取回方式 |
| :--- | :--- | :--: | :--: | :--- |
| R73 Obsidian Help: Tabs（`obsidianmd/obsidian-help` 的 Markdown 原文） | 官方文档 | 5 | 5 | `raw.githubusercontent.com` 取到原文 |
| R74 Obsidian Help: Workspaces | 官方文档 | 5 | 4 | 同上 |
| R75 VS Code Docs: User interface（preview mode / pinned / wrapped tabs） | 官方文档 | 5 | 5 | 官方站点 HTML |
| R76 Anytype Docs: Tabs（`.md` 版本） | 官方文档 | 5 | 5 | GitBook 的 Markdown 版本 |
| R77 Zettlr Docs: Document Tab Bar | 官方文档 | 5 | 4 | 官方站点 HTML |
| R78 SiYuan README（功能列表） | 官方仓库 | 4 | 3 | `raw.githubusercontent.com` |
| R79 Logseq 帮助：右侧栏（帮助数据包内的原文句子） | 官方文档 | 4 | 4 | 文档站首页的打包数据中 `rg` 命中 |
| R80 Logseq issue #10291（界面自述："tabs on top of the screen"） | 官方仓库 issue | 3 | 4 | GitHub API |
| R81 Emacs `etc/NEWS.27`（`tab-bar-mode`） | 官方仓库文件 | 5 | 3 | Savannah cgit 原文 |
| R82 Tana Docs（视图类型列表里含 `tabs`） | 官方文档 | 4 | 3 | 官方站点 HTML |

## 8. 采集但不可用（如实记录）

| 资料 | 结果 |
| :--- | :--- |
| Notion Help（`/help/tabs`、`/help/notion-new-tab-extension` 等） | 页面存在但正文由客户端渲染，`curl` 只拿到导航壳（正文 ≤ 4 KB）。**所以本文不对 Notion 下结论**：既没写"它有页内分页签"，也没写"它没有编辑器标签页" |
| Bear 帮助中心（`help.bear.app` 域名解析失败；`bear.app/faq` 是 JS 壳） | 未取到原文；Bear 的"是否只有多窗口"没有进入结论 |
| Craft 支持站（`support.craft.do`） | CSS 变量里出现 `--topbar-tabs-height`，正文取不到，**不作为证据** |
| Heptabase Wiki | 只在视频标题里看到 "tab groups"，wiki 正文没有可引用的句子，未采信 |
| RemNote 帮助站 | 客户端渲染的壳（正文 2.5 KB），未采信 |
| Roam Research（官网 / 帮助图谱） | 官网是 JS 壳，帮助是一张 Roam 图谱，本轮取不到可引用的原文；"右侧栏"这一条没有写进对照表 |
| 搜索引擎（DuckDuckGo / Bing / Google） | 本轮均不可用（连接失败或验证码），所以**没有做"社区怎么说"的横向取证**：本文只有厂商自己写下的东西 |
