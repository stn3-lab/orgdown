# 今天的时段（示例插件）

把**这台机器记下的今天**折成几条时段，交给应用写成一条记录。

```bash
cp -R examples/activity-digest <你的工作区>/.orgdown/plugins/
# 然后在应用里：设置 → 插件 → 启用「今天的时段（示例）」→ 运行
```

## 它要什么、给出什么

| 清单里写的 | 为什么 |
| :--- | :--- |
| `"permissions": ["activity:read"]` | 那份记录是**这台机器**的，不是工作区里的文本（`ADR-0244`）；不声明就拿不到 `input.activity` |
| `"permissions": ["journal:capture"]` | 它交回的是一条要写进时间线的条目（`ADR-0125` §4） |
| `"triggers": ["command"]` | 只有你去命令面板里选它（或按「运行」）才会跑 |

## 它不做什么

* **它不写 `CLOCK:` 行。** 计时是应用自己的写入器管的事（`ADR-0028`）：插件只能**提议**
  一条记录，把时段变成计时要用应用自己的「补一条」/「用它」（`ADR-0152`）。
* **它不留存、不外发。** 进程跑完就结束，记录还在原来的文件里；示例不碰网络
  （清单里也没有 `network`）。
* **它只读今天那一天。** 要别的一天是另一个接口，现在没有。

## 它自己的两个数字

`MAX_GAP_MINUTES = 15`、`MIN_MINUTES = 5` 是**这个插件的**判断，不是应用的：应用自己那份在
`packages/orgdown-core/src/workspace/activity.ts` 里（`ACTIVITY_MAX_GAP_MINUTES`、
`ACTIVITY_MIN_MINUTES`）。插件是别人的程序，可以不同意——不可以的是假装应用同意过。
