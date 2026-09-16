# 两个面该叫什么：Org 与主流笔记软件的叫法调研

> 目的：给界面上两个面（现在叫「时间线」和「笔记」）找依据，并评估"随手记 / Pages"这两个提案。
> 采集时间：2026-09-16（Asia/Shanghai）。方式：`curl` 直取官方文档、官方仓库、Apple 的公开接口。
> 相关：`F-CI-001`、`F-OE-005`、`ADR-0025`（界面叫它"时间线"）、`ADR-0089`、`docs/product/inbox.md`。

## 1. 结论摘要

1. **Org 不给"屏幕"起名字，它给动词和对象起名字。**官方手册的原话是 Capture → 整理时
   Refile（"When reviewing the captured data, you may want to refile…"）→ Agenda；对象是
   `headline` / `entry` / `file`；`org-roam` 把对象叫 **node**（"A node is any headline or top level
   file with an ID"）；`org-journal` 把每天那一条叫 **journal entry**。
   → 想"贴合老用户"，该贴合的是**动词**（捕获 / 整理 / 回顾），不是把屏幕改名叫"随手记"。

2. **这张"按时间排开、什么都能丢进去"的桌子，主流叫法分三族**：时间族（Daily notes / Journals /
   手记）、队列族（Inbox）、动作族（记录 / 卡片 / drafts）。**「时间线」是唯一只描述形状、既不承诺
   "今天"也不承诺"清空"的那个**——而 `ADR-0025` 正是为了让界面别再被读成"日记"才改成它的
   （原文：rail 第一行原本是「日记」，页面用日期当标题，"悄悄把这件事框成一本日记"）。

3. **"随手记"在中国已经有主，而且是两个主**：App Store（中国区）搜"随手记"，前列是**记账**类
   （"随手记-快捷自动记账"，Finance 分类；"随手记Pro–个人家庭生意记账"，金蝶）；而 Apple 的 Journal
   app 中文名是**手记**（只差一个字）。作为**场所名**它会被误读；作为**动作名**（"随手记一条"）
   它非常合适——Apple 的 Notes 里那件事叫**快速备忘录**，Drafts 的定位是 "Where Text Starts"，
   flomo 的中文是"快速记录想法"。

4. **"Pages" 的中文是 Notion 的词**（Notion 中文帮助：页面 / 区块），而 Apple 的 Pages 中文叫
   **文稿**（"Pages 文稿：创建文稿"）。我们的"笔记"是**磁盘上的文件 + 标题 + 正文**，不是 Notion 那种
   "页面 = 块 + 数据库"的模型；叫"页面"会承诺一个我们没有的编辑器。
   → 真要换，Apple 挑的那个词是**文稿**；否则**笔记**是中文里最主流、最不容易误解的
   （Apple = 备忘录，flomo = 浮墨笔记，Obsidian / Logseq 的中文界面同样用"笔记"）。

## 2. Org 系的词汇（老用户的母语）

| 词 | 出处（原文） | 它是名词还是动词 |
| :--- | :--- | :--- |
| **Capture** | Org 手册 10.1：「Capture lets you quickly store notes with little interruption of your work flow. Org's method for capturing new items is heavily inspired by John Wiegley's excellent **Remember** package.」 | 动词（流程名）。注意它自己也是**改过名**的：Remember → Capture | 
| **Refile** | Org 手册 9.1：「When **reviewing the captured data**, you may want to **refile** or to copy some of the entries into a different list」 | 动词（整理） |
| **Agenda** | Org 手册 11：「Due to the way Org works, TODO items, time-stamped items, and ta…」 | 名词，但是**视图**不是仓库 |
| **entry / headline / subtree / file / buffer** | 全书的对象词 | 名词（一个条目、一个标题行、一棵子树、一个文件） |
| **node** | org-roam 手册：「We term the basic denomination in Org-roam a **node**… A node is any headline or top level file with an ID.」 | 名词（可以是文件，也可以是标题） |
| **journal entry** | org-journal README：「Every **journal entry** must have a `CREATED` property…」 | 名词（这正是 `ADR-0007` 用的词） |
| **note（另一种意思）** | Org 手册「Tracking TODO state changes」：「take a **note** about this change… a time-stamped note… inserted after the headline as an itemized list」 | 名词：在 Org 里 "note" 也可以指**挂在一件待办上的带时间戳的按语** |

**读法**：Org 的词汇表里没有"这一屏叫什么"这一栏。它描述的是**动作**（capture / refile / review）和
**对象**（entry / headline / file / node）。所以"贴合老用户"= 动词与对象贴合，屏幕名自由。

## 3. 现代笔记软件的词汇

| 产品 | 时间那一面 | 文档那一面 | 备注（原文） |
| :--- | :--- | :--- | :--- |
| **Obsidian** | **Daily notes** | **notes** | 「Daily notes is a core plugin that opens a note based on today's date… Use daily notes to create **journals**, to-do lists, or daily logs」——它把自己的日期笔记叫 daily note，把"当日记用"说成一种用法 |
| **Logseq** | **Journals** | **Pages** | 文档里的页面名：「Getting started with the **Journals** page」、「**All pages**」、「**Left sidebar**」 |
| **Tana** | **Daily notes** | **Nodes** | 文档导航同时列着 "Daily notes" 与 "Nodes / Outline editor / Node types" |
| **Notion（中文）** | — | **页面** + **区块** | 中文帮助是服务端渲染的：「Notion 中的一切都是"区块"…… 当你在 Notion 中创建第一个**页面**并开始输入时，这就已经成为了一个文本区块」 |
| **Apple（中文）** | **手记**（Journal） | **备忘录**（Notes） | App Store：Journal = `手记`（Apple 发行，健康健美分类）；Notes = `备忘录`；Pages = **`Pages 文稿：创建文稿`**；捕获动作 = **快速备忘录**（Apple 支持中文页的目录项「创建快速备忘录」） |
| **flomo（中文）** | **记录 / 卡片** | **笔记** | 官网：「快速**记录**想法，及时**回顾笔记**。从一张**卡片**开始，打造你的知识川流」；产品名是「浮墨**笔记**」 |
| **Anytype** | — | **Objects** | 文档导航：「Create **Objects**」「Types」「Views」——连 "note" 都不用 |
| **Drafts** | **drafts** | — | 官网标语：**"Where Text Starts"**——把"草稿"直接当产品名 |

## 4. 我们自己的名字是怎么来的（内部依据）

* `ADR-0025` 写得最清楚：这一面**原本叫「日记」**，界面用今天的日期当标题，后果是"streaks 和热力图
  被当成产品的健康指标，'什么都能捕获'输给了'写今天的日记'"。改名成"时间线"，是因为它描述的是
  **形状**（一条按时间排开的流），而不是某种用途。
* `docs/product/inbox.md` 已经把"捕获"的**语气**写好了：不谈"第二大脑"，要说
  "**丢给我就好，我帮你记住**"。
* `ADR-0089` / `ADR-0104` / `ADR-0109` 把另一面（笔记）的承诺定在"文档"上：一篇笔记是**一个文件**，
  能导出、能引用、能并排看。

## 5. 评估你的两个提案

### 「随手记」当**场所名**：建议不要

* **有主**：中国区 App Store 里"随手记"就是记账（Finance 分类的前列结果），"手记"是 Apple 的 Journal
  app——两个都会先入为主。
* **太窄**：这一面要承担捕获、留存、搜索、回顾、把条目提升成笔记/待办、装链接与媒体。叫"随手记"
  会把 `ADR-0025` 明确拒绝的那种读法（"用完就清的队列"）换个说法请回来——随手记的东西，随手清掉。
* **它是动词**：`F-CI-001` 的原文是"一个日志流……条目**留在那里**直到用户删除"。名字该说的是
  "这一面是什么"，不是"你对它做了什么"。

### 「随手记」当**动作名**：建议要

* 有先例：Apple 的捕获动作叫**快速备忘录**；Drafts 把产品名直接叫"草稿"，标语 "Where Text Starts"；
  flomo 说"**快速**记录想法"；Org 说 "**quickly** store notes"。
* 中文母语者一听就懂，也正好接上 `docs/product/inbox.md` 那句"丢给我就好"。
* 落点：输入框的占位语、捕获按钮、快捷键提示（现在是"今天发生了什么？"）。这条改动**不动导航**，
  风险小、收益直接。

### 「Pages」当**文档面的名字**：要换的话，中文该叫"文稿"而不是"页面"

* "页面"是 Notion 的词，背后是块 + 数据库的模型；用户看到"页面"会期待嵌入、数据库视图、拖拽块。
* Apple 已经替中文选过：**Pages 文稿**。这个词在我们的产品里也说得通——笔记的另一半正是"排版、导出
  （docx / epub / HTML）"，而 `ADR-0027` 已经把"这篇东西出去了"当成一等公民。
* 保留「笔记」的理由：它是中文里最主流的词（备忘录 / 浮墨笔记 / 各家的中文界面），而且我们的条目
  与笔记的区分已经靠"条目 vs 笔记"表达了；换成"文稿"会显得比实际更正式。

## 6. 建议

1. **两个场所名先不动**（时间线 / 笔记），把"随手记"用在**动作**上：输入框占位语与按钮
   （"随手记一条…" / "快速记录"）。这是最小改动、最大共识的一步。
2. 如果确实要改场所名，**只改一个**，并且优先改"时间线"这一面。候选与代价：

   | 候选 | 承诺了什么 | 代价 |
   | :--- | :--- | :--- |
   | 时间线（现状） | 只描述形状 | 抽象，新用户不知道"我在这里做什么" |
   | 日记 / 手记 | 每天一条、个人日记 | `ADR-0025` 明确反对；会重新让"连续天数"变成健康指标；与 Apple 的"手记"同名 |
   | 收件箱 / Inbox | 会被清空、有处理流程 | 与"条目一直留在那里"相反（`F-CI-001`） |
   | 记录 | 动作（对应 flomo 的"快速记录"） | 与"笔记"同族但更轻，可能被读成"日志" |
   | 流 / 川流 | 形状（flomo 用过"知识川流"） | 中文里略文艺，导航里不如"记录"直观 |

3. **新项目的命名体检清单**（按这四问过一遍，就不用凭感觉）：
   ① 这个词在中文里**有没有主**（App Store / 已有产品里搜一遍）；
   ② 它描述的是**形状**，还是**承诺了一种行为或模型**（"页面"承诺 Notion，"日记"承诺每天写）；
   ③ 两个面的词是否**同一族语言**（Journals / Pages 是一族；"随手记 / Pages"混了两种）；
   ④ 老用户（Org）的**动词**有没有被保住（捕获 / 整理 / 回顾）。

## 7. 来源

| 来源 | 类型 | 内容 | 启发 |
| :--- | :--- | :--: | :--: |
| R83 Org Manual: Capture | 官方手册 | 5 | 5 |
| R84 Org Manual: Refile and Copy | 官方手册 | 5 | 4 |
| R85 Org Manual: Tracking TODO state changes | 官方手册 | 5 | 3 |
| R86 org-roam Manual（node 的定义） | 官方手册 | 5 | 4 |
| R87 org-journal README（journal entry / `CREATED`） | 官方仓库 | 4 | 3 |
| R88 Obsidian Help: Daily notes | 官方文档 | 5 | 4 |
| R89 Logseq 文档（Journals / All pages / Left sidebar） | 官方文档 | 4 | 4 |
| R90 Apple App Store 检索（随手记 / 手记 / 备忘录 / Pages） | 官方接口 | 5 | 5 |
| R91 Apple 支持（中文）：备忘录使用手册「创建快速备忘录」 | 官方文档 | 5 | 4 |
| R92 Notion 帮助（中文）：页面 / 区块 | 官方文档 | 5 | 5 |
| R93 flomo 官网（快速记录想法 / 回顾笔记 / 卡片） | 官方产品页 | 4 | 4 |
| R94 Tana Docs（Daily notes / Nodes） | 官方文档 | 4 | 3 |
| R95 Anytype Docs（Objects / Types） | 官方文档 | 4 | 3 |
| R96 Drafts 官网（"Where Text Starts"） | 官方产品页 | 4 | 4 |

## 8. 采集但不可用（如实记录）

| 资料 | 结果 |
| :--- | :--- |
| `raw.githubusercontent.com`（2026-09-16，取 Logseq 语言包、Obsidian Daily notes、org-journal） | 连续多次连接超时（25 s，0 字节）；改用 **jsDelivr 的 GitHub 镜像**取到 Obsidian Daily notes 与 org-journal README.org。这条记下来：镜像可以当备胎，但要在来源里写清是哪一份 |
| Logseq `static/locales/*.json`（想取它的中文界面词：Journals/Pages 译成什么） | 仓库里该路径不存在（404），没有找到语言包；**所以本轮的 Logseq 只引英文词**，它的中文译法没有采信 |
| Amplenote 官网（想看 "Jots" 这个叫法的原文） | 页面是 JS 壳（正文 60 字节），未取到；**"Jots"这个先例没有写进对照表** |
| Google Keep 帮助（"Take a note…" 的官方中文措辞） | 本轮未尝试（`support.google.com` 在此前的轮次已多次超时），**所以对照表里没有 Keep** |
| Things / Todoist 的 "Inbox" | 本轮没有取证（索引里的 R3/R4 是它们的 Today/Upcoming 与 Scheduling，不是 Inbox）；**所以"任务类应用普遍用 Inbox"这句话本文没有写** |
| Roam Research | 官网与帮助都是 JS 壳（上一轮已记录），本轮未再尝试 |
