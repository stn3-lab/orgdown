# 写一个插件（Writing a plugin）

OrgDown 的插件不是加载进应用里的脚本，而是**你自己机器上的一个程序**，由本地桥按需启动
（`ADR-0003`）。这一页是它的全部约定。

## 1. 放在哪里

```
<workspace>/.orgdown/plugins/<id>/plugin.json
<workspace>/.orgdown/plugins/<id>/plugin.mjs
```

在应用里启用它：**设置 → 插件**。那里会列出名称、版本、说明与**你（插件）请求的权限**，开关决定是否允许应用去问它；**每次运行仍然要你按下按钮**，而且只有声明了 `workspace:read` 的插件才有文件输入框（`ADR-0065`）。

目录名应与清单里的 `id` 一致。装好之后，`GET /plugins` 会把它列出来（含它要的权限），
但**在你把它写进 `.orgdown/plugins.json` 之前不会被运行**：

```json
{ "version": 1, "enabled": ["word-count"] }
```

## 2. 清单

```json
{
  "manifestVersion": 1,
  "id": "word-count",
  "name": "字数统计",
  "version": "1.0.0",
  "description": "数一数这篇有多少字",
  "command": "node",
  "args": ["plugin.mjs"],
  "permissions": ["workspace:read"]
}
```

* `manifestVersion` 是**清单格式**的版本（目前只有 `1`）；`version` 是你这个插件的版本。
* `command` / `args` 是启动方式，工作目录就是插件自己的文件夹。
* `permissions` 取自一个**封闭词表**，写别的名字会让清单被拒绝加载（宁可不加载，也不猜）。
* `triggers`（可选）说**什么时候叫醒你**，也取自一个封闭词表；不写就是"只有人按下运行时"。见 §3。
* `engines`（可选）说**你给哪些版本的 OrgDown 写的**，npm 的版本范围写法（`">=0.2"`、`"^0.2.0"`）。
  读不懂的写法按"这个 host 判不了"处理——一样不会加载，但设置里会说明是"读不懂"而不是"不匹配"。
  不写就是"不挑版本"。见 §2.1。

| 权限 | 意思 |
| :--- | :--- |
| `workspace:read` | 请求里可以带上工作区文件的**内容** |
| `workspace:write` | 回答里可以带 `writes`（改已有文件）与 `creates`（新建文件）；路径仍必须留在工作区里 |
| `journal:capture` | 回答里可以带 `captures`（要追加的日记条目） |
| `activity:read` | 请求里可以带上**这台机器记下的时段**（`input.activity`），见 §9.1 |
| `network` | **只是声明**：子进程的 socket 不是桥能收回来的，这一条是为了让用户在启用前知道 |

还有一件**不属于权限**的事：`config.json`——插件自己的配置从 `input.config` 来（§5）。

### 2.1 你给哪个版本的 OrgDown 写的（`engines`）

```json
{ "engines": { "orgdown": ">=0.2" } }
```

* 写法就是 **npm 的版本范围**（`>=`、`^`、`~`、`>`、`<`、合取的多个用空格分开、`*`）。
  **不写** = 不挑版本，任何版本的应用都会运行你。
* 判定的结果有三种，而且**两种都会让你不跑**：**匹配**（照常跑）、**不匹配**（这台应用比你要的新或旧）、
  **读不懂**（这个写法不是 npm 的范围，例如 `"newest"`）。三种都会在设置里说清楚是哪种——
  "读不懂"不是你的错，但也不能当作"匹配"。
* 不匹配的插件**仍然列在设置里**（用户装过你，有权知道你为什么不动），但开关是关的、不能打开，
  运行会被拒绝并说明双方版本；用户把它从启用名单里拿掉（卸载）之后，那条决定**不丢**——
  升级到匹配的版本就又回来了。所以**你的 `id` 与范围的写法要稳定**。
* 判定的对象是**用户装的那个应用版本**（桌面壳把自己的 `app.getVersion()` 交给本地服务），
  不是某个内部库的版本。

## 3. 什么时候被叫醒（`triggers`）

```json
{ "triggers": ["capture", "command", "schedule", "transcribe"], "schedule": "day" }
```

| 触发 | 什么时候 | 你拿到什么 |
| :--- | :--- | :--- |
| `capture` | 有一条新记录落到时间线上之后（谁写的都算：书写框、捕捉窗、提升、日历、对话） | `input.capture` = `{ id, day, content }` |
| `command` | 用户在命令面板里选了「插件：<你的名字>」 | `input.path` + `input.text`，如果你声明了 `workspace:read`（给的是**眼前那篇笔记**） |
| `schedule` | 一个新的日子（或一周）到了、而应用正开着 | 没有额外输入：这一次没有文件、也没有记录给你 |
| `transcribe` | 用户在一段录音上按「转文字」 | `input.audio` = `{ path, name, absolute }`，需要 `workspace:read`（§9） |

三条规矩：

* **写别的名字会被拒绝加载**（和未知权限一样）。这个宿主读不懂的词不是一个可以猜的东西。
* **要 `capture` 就必须声明 `workspace:read`**：记录的内容就是工作区文本，而"请叫醒我但别给我看"是一份自相矛盾的清单——
  与其让你每次都跑却什么都做不了，不如直接不加载。
* **要 `schedule` 就必须写周期**（`"schedule": "day"` 或 `"week"`），反过来也一样：只写一半的清单会被拒绝加载。
  **定时没有守护进程**：应用开着时（打开、窗口回到前台、每 5 分钟）才会有人问"该谁了"，错过的当天补跑一次。
  真正该跑的判断由宿主做——本地日，以及写在你文件夹里的 `last-run`（§5）——所以你不用自己记"今天跑过没有"。
* **要 `transcribe` 就必须声明 `workspace:read`**（理由与 `capture` 那条一样：应用要把用户的一份文件指给你），
  而且它只拿到那个文件的**路径**，不拿到内容（§9）。
* **"今天"是本地日**（`ADR-0007`）：`input.capture.day` 给的是**用户过的那个日子**，
  而你自己算日期时也要这么算。`new Date().toISOString().slice(0, 10)` 是**UTC** 的日子——
  UTC 以东的凌晨它会说昨天、以西的傍晚它会说明天，仓库里的示例就曾经这么错过一次（`ADR-0194`）。

一次事件叫醒你**一个进程**：stdin 一个 JSON、stdout 一个 JSON、30 秒超时、没有声明的东西一律不给，与手动运行完全一样。

## 4. 协议

桥把**一个 JSON 对象**写到你的 stdin，你回**一个 JSON 对象**到 stdout。一次运行一个请求。

请求（桥 → 插件）：

```json
{
  "version": 1,
  "plugin": "word-count",
  "input": { "path": "notes/reading.org", "text": "文件内容……" }
}
```

被 `capture` 叫醒时，`input` 里是那一条记录，而不是文件：

```json
{
  "version": 1,
  "plugin": "word-count",
  "input": { "capture": { "id": "8a1b…", "day": "2026-09-16", "content": "买牛奶 #家务" } }
}
```

每一次运行（手工、命令面板、捕捉触发）都还会带上**用户给你的配置**：

```json
{
  "version": 1,
  "plugin": "word-count",
  "input": {
    "trigger": "command",
    "path": "notes/reading.org",
    "text": "文件内容……",
    "config": { "unit": "words", "limit": 120 }
  }
}
```

`input.trigger` 是**这一次为什么跑**：`manual`（有人按了运行）、`command`（命令面板）、`capture`（新记录落盘之后）、
`schedule`（轮到这一天/这一周了）、`import`（用户在导入对话框里把一个文件交给你了，见 §7）。
一个"被问就数一数、轮到我就做另一件事"的插件需要它——
从"哪些字段恰好出现了"去猜是一件没人读得懂的规则。

`input.text` **只有声明了 `workspace:read` 才会出现**；没有声明时桥根本不启动进程。

回答（插件 → 桥）：

```json
{ "version": 1, "text": "12 个字", "writes": [], "captures": [] }
```

* `text`：给用户看的结果，总是允许。
* `writes`：`[{ "path": "notes/reading.org", "content": "……" }]`，需要 `workspace:write`；
  路径不得离开工作区。
* `captures`：`["一件事", "又一件事"]`，需要 `journal:capture`。
* `creates`：`[{ "path": "journal/attachments/提纲.md", "text": "# 提纲\n" }]`，需要 `workspace:write` —— **新建文件**（见 §6）。
* `kept`：`[{ "reason": "html", "text": "<p>…</p>" }]` —— **你读不出来什么**；只有导入（§7）会用到它。

**桥不写盘**：`writes` 与 `captures` 都以"建议"的形式交回调用方，由应用用它自己的写入路径落笔——
所以这些改动和手写的改动进同一份撤销历史（`ADR-0036`）。两句要记住的话：

* **`captures` 会被应用写下去**（新条目是加法，`ADR-0026`），一次 `Cmd+Z` 可退；**`writes` 不会**——它是对别人已经写下的东西的改动，
  界面会写成「它请求修改：…（没有替你改）」，等一个人来决定。
* **你提的条目不会再叫醒插件**：提议不是事件，否则一个总是提议的插件就是死循环。

## 5. 插件自己的配置（`config.json`）

用户在**设置 → 插件**里给你写的键值对，存在 `<工作区>/.orgdown/plugins/<id>/config.json`，
跟工作区一起走、也可以手改：

```json
{ "unit": "words", "limit": 120 }
```

* **宿主不懂这些键**：它只存"一层键值对"（文本 / 数字 / `true`/`false`）。嵌套对象、`null`、列表、空键都会被拒绝——
  那是键值编辑器显示不出来的形状。schema 是你的事，写在你的 README 里。
* **每次运行都给你**：`input.config`，而且**没有额外权限可要**（这不是工作区文本，是用户给你的回答）。
* **没有文件时给你 `{}`**；**文件读不出来时桥会拒绝运行**并点名那个文件，而不是让你以为"什么都没配"。
* 界面写下的值与手改的含义一致：纯数字与 `true`/`false` 存成数字与布尔，其余是文本。
* 如果你是 `schedule` 插件，宿主还会在同一个文件夹里维护 `last-run`（一行 ISO 时间）——
  那是"上次什么时候跑的"，**不要自己写它**。

## 6. 产出一个文件（`creates`）

要"做出一样东西"（一份提纲、一页幻灯片、一份报告、一张图……），就回一个 `creates`：

```json
{
  "text": "写好了",
  "creates": [{ "path": "journal/attachments/提纲.md", "text": "# 提纲\n" }]
}
```

三条规矩：

* **只新建，不覆盖**：路径已经存在时**应用会拒绝**，并把这件事说出来（`它请求新建：…（没有替你建：已经有一个同名的了）`）。
  所以"每天产出一份"的插件要把日期写进文件名里。
* **落笔的是应用**：你只提议；应用写、并用一次 `Cmd+Z` 就能把这份新文件收回去。路径必须留在工作区里。
* **建议放在 `journal/attachments/`**：那里已经住着所有"不是文本"的文件，于是产物能被 `[[file:…]]` 引用、
  被同一个渲染器预览、被同一套导出带走。放别处也可以，只要在工作区里。

**要让一个文件保持最新，就同时用两半**（`ADR-0150`）：把**同一条路径**放进 `creates`（第一次新建）与
`writes`（之后刷新）。第一次运行时文件不在，落笔的是新建；之后运行发现它在了，新建被拒、落笔的是刷新——
而**刷新只发生在你自己产出过的那条路径上**：应用在你新建成功时记住了它，所以那条路径上的 `writes` 会被应用
执行（一样可以 `Cmd+Z`），别人写的路径则永远只被**报告**、不会被改。**你不需要自己去探测文件在不在**：
两条一起给，两个时机各自成立。

**一块工作台可以指名由你来产**（`ADR-0141`）：板的正文里写着它要产出什么（`#+OUTPUT:`），前言里可以写
`#+OUTPUT_BY: <你的 id>` —— 于是那块板的头部给的是「让「<你的名字>」产一遍」而不是 agent 那一下，运行输入是
**那块板**（`input.path`，需要 `workspace:read`）。写到文件里的是**你的 id**，不是路径：插件卸掉之后那一行还在，
重新装上就又对上——所以 id 要稳定，产出的文件也请按 §6 的规矩叫名字（不能覆盖）。

**目前只支持文本**。二进制（视频、音频）要另做一次决定：一个 30 秒超时的 JSON 管道不是搬 50 MB 视频的地方。

## 7. 读一种别的格式（`imports`）

应用自己会读 Markdown、HTML、OPML、Evernote（`.enex`）、Word（`.docx`）和 Notion 导出（`.zip`）。
**别的格式是你的**（`ADR-0163`）：在清单里说清你认领哪些扩展名，用户在「导入笔记」里选中这样一个文件时，
它就会被交给你。

```json
{
  "manifestVersion": 1,
  "id": "zotero-csv",
  "name": "Zotero 导出（CSV）",
  "command": "node",
  "args": ["plugin.mjs"],
  "permissions": [],
  "imports": [{ "extension": "csv", "name": "Zotero 导出（CSV）" }]
}
```

* **`extension` 是小写字母数字、不带点**（`csv`、`otl`、`zotero`），`name` 是对话框里给你那一行起的名字。
  写错就**拒绝加载整个清单**——和未知权限、未知触发是同一条纪律。
* **不需要任何权限**：文件是用户在导入对话框里**挑给你的**，不是工作区文本（和 `config` 同一种身份）。
* **应用自己会读的扩展名永远不会交给你**：启用插件拿不走用户已有的离线读者。

被叫醒时，`input` 里是那个文件（`trigger` 是 `import`）：

```json
{
  "version": 1,
  "plugin": "zotero-csv",
  "input": {
    "trigger": "import",
    "import": { "name": "我的文库.csv", "extension": "csv", "bytes": "S2V5LFRpdGxl…" }
  }
}
```

`bytes` 是**base64**（协议是一个 JSON 对象，里面没有字节），上限 **25 MB**，超了在启动你之前就被拒。

你的回答是**一篇 Org 文档**加一份**读不出来的清单**：

```json
{
  "text": "#+TITLE: 我的文库\n\n* 一篇论文\n  - 作者：Ada Lovelace\n",
  "kept": [{ "reason": "html", "text": "<p>…</p>" }]
}
```

* `text` 里的 `#+TITLE:` 会成为笔记的标题（没有它就用文件名）——**不要**把标题写两遍；
* `kept` 的 `reason` 只能取应用自己的那张词表：`html` / `image` / `dropped` / `embedded` / `packed` /
  `database`。写别的会被拒绝，因为导入计划的那句话只会数它认识的种类；
* **读不了就失败**：错误写到 stderr 并让退出码非零，应用会把你的句子原样显示在计划里。
  回一个空的 `text` 等于说"这个文件里没有东西"，把别人的表格导入成一堆瓦砾还不出声是唯一不可原谅的事；
* **文件永远不是你写**：应用把你的文档放进**导入计划**，用户点头才落笔（`ADR-0075`）。

仓库里的 **`examples/zotero-csv/`** 就是这个形状的可执行版本：一个 CSV 解析器（带引号、逗号与摘要里的 HTML），
真进程跑在 CI 里。

## 8. 写一个连接器

「连接器」= 把外面的东西**定期取回来、变成一个工作区里的文件、并保持最新**。没有新的机制：
定时（§3）、配置（§5）、产出一个文件（§6）与"刷新自己产出过的文件"（§6 的后半）凑在一起就是它。

仓库里的 **`examples/page-mirror/`** 是这一页的可执行版本，四个要点：

1. **清单**：`"triggers": ["schedule", "command"]` + `"schedule": "day"`（每天一次；也可以从命令面板手动跑一次），
   `"permissions": ["workspace:write", "network"]`。
2. **地址与凭据都从 `input.config` 来**：键是什么意思由你解释。**写进去的 token 是工作区里的明文**
   （`ADR-0135`）——想放密钥，就让插件去读你机器上的东西，而不是把密钥写进笔记文件夹。
3. **同一条路径同时放进 `creates` 与 `writes`**：第一次新建、之后刷新，而应用只会动**你自己产出过**的路径
   （`ADR-0140`、`ADR-0150`）。
4. **失败时什么都别输出**：把原因写到 stderr 并让退出码非零，应用会按名字报告。**一次失败的取回绝不能把盘上
   那份镜像清空**——这是连接器最容易犯、也最贵的错。

三条经验，来自写那个示例时踩过的：

* **只取 http/https**：一个能吃 `file://` 的连接器，就是一个能读这台机器上一切的连接器；
* **别猜格式**：抓来的是 HTML 就**失败并说明**，而不是把标签剥掉写进别人的笔记——那看起来像内容，但不是；
* **`save` 是用户给的路径**：不要自己发明目录；建议放 `journal/attachments/`，那里已经住着所有"衍生品"。

连接器**不是常驻进程**：一次运行一个进程，跑完就退出。需要"听"着某个东西（长连接、文件监视、增量同步）的插件，
这个宿主还没有立足点——那是平台的一条缺口，写在 `plugin-architecture-review.md` §5.1 里。

## 9. 转写一段录音（`transcribe`）

「转写」= 把一段录音变成文字。应用自己不做这件事（它不知道你机器上装了什么引擎），所以
**引擎由你提供**（`ADR-0125` §4、`ADR-0185`）：清单里声明 `"triggers": ["transcribe"]`，
用户在你那条录音上按「转文字」时，应用叫醒你。

```json
{
  "manifestVersion": 1,
  "id": "whisper-transcribe",
  "name": "本地转写（whisper）",
  "command": "node",
  "args": ["plugin.mjs"],
  "permissions": ["workspace:read"],
  "triggers": ["transcribe"]
}
```

**必须声明 `workspace:read`**：应用要把**用户的一份文件**指给你看，这不是你能自己决定的事
（和 `capture` 同一条规矩）。被叫醒时 `input` 里是那个录音（`trigger` 是 `transcribe`）：

```json
{
  "version": 1,
  "plugin": "whisper-transcribe",
  "input": {
    "trigger": "transcribe",
    "audio": {
      "path": "journal/attachments/voice.m4a",
      "name": "voice.m4a",
      "absolute": "/Users/you/notes/journal/attachments/voice.m4a"
    }
  }
}
```

* **给的是路径，不是字节**：引擎本来就是这台机器上的一个程序，它可以自己打开那个文件；把录音塞进
  一个 JSON 管道只是白拷一份工作区里最大的东西。
* **用 `absolute`** 去打开文件：你跑在自己的文件夹里，相对路径对你是没有意义的。
  `path` 是给"我想把结果写回工作区"用的，`name` 是给人读的。
* 你回的是**一段文本**：`{"text": "今天和团队讨论了排期。"}`。落笔的仍然是应用——它把这行字
  以**纯文本**写在那条录音的下面，走普通的保存路径与同一次撤销（`ADR-0036`）。**你不要写任何文件。**
* 失败就写到 stderr 并让退出码非零：应用会把你的第一行读给用户。

**跑哪个引擎由你的 `config.json` 决定**（§5），而 `{file}` 会换成录音的绝对路径——**与"在设置里
直接填一个程序"同一个拼法**：

```json
{ "command": "whisper-cli", "args": "-f {file} --output-txt -l zh" }
```

**不要猜一个默认引擎**：猜一个二进制的名字和参数，就是把按钮变成一句没人看得懂的失败
（`ADR-0164` 对工作区设置做了同一个决定）。没配就直说没配。

谁赢：**工作区里的设置 → 转写插件 → 环境变量**（`ORGDOWN_TRANSCRIBER_COMMAND`）。工作区里写了程序
就以它为准——那份设置是用户刚刚在那个工作区里做的决定。**两个插件都能转写时应用会拒绝**，
并且说出两个名字与两条出路：不替用户挑一个引擎，是为了让"这段字是谁转的"始终有答案
（`ADR-0153` 对两个同名笔记是同一条纪律）。

仓库里的 **`examples/whisper-transcribe/`** 就是这个形状的可执行版本：它读 `config.command` /
`config.args`、跑那个程序、把它的标准输出交回来；真进程测试在 CI 里跑它。

### 9.1 读这台机器记下的时段（`activity:read`）

桌面壳可以替你记下"刚才最前面的程序是什么、机器有没有被放着"（默认**关着**，开关在应用的设置里；
`ADR-0152`）。那是一份**关于这台机器的记录**，不是工作区里的文本，所以它不在 `workspace:read` 里——
你要在清单里点名要它：

```json
{ "permissions": ["activity:read", "journal:capture"] }
```

声明之后，**每一次运行**都会带上 `input.activity`：

```json
{
  "day": "2026-09-17",
  "samples": [
    { "at": "2026-09-17T09:00:00+08:00", "app": "com.apple.dt.Xcode", "idle": false, "withheld": false },
    { "at": "2026-09-17T09:05:00+08:00", "app": "com.apple.dt.Xcode", "idle": false, "withheld": false }
  ]
}
```

四条要说清楚的：

* **只有一天，就是这一次运行所在的那一天**（本地日，`ADR-0007`）。要另一天是一个新接口，现在没有。
* **`samples` 是空的也是一个答案**：用户没开那个开关，或者那一天什么都没记下来。空的含义是
  "没有记到"，不是"不给你看"——没有声明的插件根本看不到 `input.activity` 这个字段。
* **只有三件事**：一个应用身份、一个时刻、机器有没有被放着（外加 `withheld`，表示用户自己设的拒绝清单
  挡下了那一次查看）。**窗口标题不在里面**，即使某个平台顺手给了——标题可能就是一个文档名，
  而"要今天这份记录"不是"要看别人窗口里写了什么"。
* **应用身份是壳能学到的那种东西**（macOS 上通常是 bundle id，`null` 表示没学到），不是给人读的名字：
  要显示给用户看，就用应用自己那套名字，别自己编一个（同一条纪律见 §13）。

仓库里的 **`examples/activity-digest/`** 是这个形状的可执行版本：它把今天的时段折成几条
`captures` 交回来，由应用写进时间线——**插件不写文件，写的是提议**（§6 与 `ADR-0036` 同一条）。

## 10. 在装进应用之前先试一次

写好一个插件，不用先拷进工作区、启用、再按钮——那样一圈下来，而且**清单读不了的时候应用什么都不说**
（那个文件夹根本不会出现在设置里）。仓库里有两条命令，用的都是**应用自己那条运行路径**：

```bash
pnpm plugin:check <插件文件夹>
pnpm plugin:run  <插件文件夹> [--trigger manual|command|capture|schedule|import|transcribe]
                              [--path <工作区相对路径>] [--text <一段文字>]
                              [--import <文件>] [--audio <录音>]
```

`pnpm plugin:check examples/word-count` 读清单，把它读到的写出来；读不了就说**为什么**，例如
`声明了 capture 就要同时声明 workspace:read：要叫醒你，却不给你看那条记录。`

`pnpm plugin:run examples/word-count --trigger command --text "你好，世界"` 把文件夹装进一个**临时工作区**、
启用它，然后按应用的做法跑一次：它会打印发出去的请求（协议版本、触发器、超时），你的回答，
以及应用**会怎么用它**——它会写什么、会拒绝什么，都是应用里那几句话。`--text` 只是方便：
应用交给插件的是**文件**，所以那段文字会被写成临时工作区里的一个文件再交过去。

清单里能写什么、管道里会过什么，也有类型可查：`@orgdown/plugin-sdk`（`/packages/orgdown-plugin-sdk`）
是**契约本身**——`PluginManifestFile`、`PluginRequest`、`PluginAnswer`，以及 `permissions`/`triggers`/`schedule`
三张封闭词表。应用与它的设置界面 import 的就是这一份，所以词表不会两边不一样。它是**类型**，
不是运行库：你的程序自己读 stdin、自己写 stdout（就像下面这个例子），要不要用构建工具由你决定。

**想单步走的时候，先把手上的那份请求留下来**（`ADR-0248`）：`--save-request` 把宿主**正要发给你的那一行 JSON**
写到文件里——就是你这次运行真的会收到的那个对象（带配置、带这一轮的触发方式、带它交给你的文件），然后打印一句怎么用它：

```bash
pnpm plugin:run examples/word-count --path AGENTS.md --save-request /tmp/request.json
#   这份请求写到了 /tmp/request.json——插件在 stdin 上收到的就是它。
#   单步走的时候，让同一个程序读这份请求：
#     node --inspect-brk plugin.mjs < /tmp/request.json
```

拿它喂给同一个程序，你在应用里看到的行为就是你在调试器里看到的行为（实测：word-count 两边都答
`20372 个字`）。**失败的那次也会留下这份请求**——程序不听话正是你要调试它的时候。

## 11. 最小的例子

仓库里的 **`examples/word-count/`** 就是这一页的可执行形式：`plugin.json` + `plugin.mjs` + `README.md`，
无依赖、两个触发都声明、什么都不写。把它拷进工作区就能用：

```bash
mkdir -p "<工作区>/.orgdown/plugins"
cp -r examples/word-count "<工作区>/.orgdown/plugins/word-count"
```

内容大致是这样：

```js
// plugin.mjs — 数一数这篇文章有多少个字。
let raw = '';
process.stdin.on('data', (chunk) => {
  raw += chunk;
});
process.stdin.on('end', () => {
  const { input } = JSON.parse(raw);
  const body = (input.text ?? '')
    .split('\n')
    .filter((line) => !line.startsWith('#+'))
    .join('');
  process.stdout.write(JSON.stringify({ text: `${body.replace(/\s/g, '').length} 个字` }));
});
```

## 12. 出错时会发生什么

* 清单读不懂、权限名字不认识 → 插件不会被列出、也不会运行；
* 没启用、没安装 → 运行被拒绝，并说明是哪一个 id；
* 缺少清单声明过的权限 → **在启动进程之前**拒绝，并点名缺哪个权限；
* 超时（默认 30 秒）、非零退出、stdout 不是 JSON → 失败，并带上原因（非零退出会带 stderr 的第一行）。

## 13. 一句必须说清楚的话

**我们不会假装能沙箱化你的插件。** 它和你在终端里跑的任何程序权限一样——能读文件、能开 socket。
我们能做的是：在你启用之前把权限摆出来、不申报的东西一概不给、并且从不替它写你的文件。
你装插件时，是在信任一段程序，这一点我们不会用"沙箱"两个字糊过去。

尚未实现：**插件市场与一键安装**（它要自己的决定：装进来的东西谁签名、谁更新）、
**类型化 SDK 与调试工具**，以及**真正的隔离**（容器或 WASM 宿主——今天能做的只有"不申报的东西一概不给"）。
触发（`capture`/`command`/`schedule`/`transcribe`）、配置、产出文件、导入、主题、版本兼容与卸载都已可用。
