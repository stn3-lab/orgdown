# What the Machine Remembers

OrgDown can record which application was in front while the desktop application is
open, so that a day you forgot to clock has something to offer you afterwards.
This guide is the whole of it: what is written, where, for how long, and what the
application does with it. The decision record is
[`ADR-0152`](../architecture/ADRs/0152-the-day-can-record-itself.md).

## Turning it on

设置 → **记录我在用的应用（只在桌面应用里）**. It is **off** until you turn it on,
and off means nothing is sampled at all — not sampled and discarded. Only the
packaged desktop application can do this: a browser cannot see another
application, so the switch does nothing there.

The row underneath the switch always says what today's record holds, read from
the record itself:

```
今天已记下 1 段，最近一段 10:00–10:45（Xcode）。
```

While it is on, the tray tooltip ends with `正在记录`. Turning the switch off
stops the sampler immediately and the row says `现在是关着的`.

## What a sample is

Once a minute the shell asks which application is in front, and writes one line
**only** when that changed, when the machine's idle state changed, or when five
minutes have passed since the last line (a heartbeat, so that "still the same
application" and "the recorder stopped" can be told apart):

```json
{"at":"2026-09-16T02:00:00.000Z","app":"com.apple.dt.Xcode","idle":false}
```

That is the whole record. There is no window content, no keystroke, no
screenshot, no clipboard, and no account of what you did inside a window. The
deny list that governs 「带上应用」的捕捉 governs this too: an application you protected
is written as `{"app":null,"withheld":true}` — the refusal, and nothing about what
was refused. On macOS the window **title** is not read either, because that needs
the Accessibility permission; on Linux, where it is free, the title joins the
line.

## Where it lives, and for how long

```
.orgdown/activity/2026-09-16.jsonl
```

Beside the workspace, not inside it — it is a record of the machine rather than of
your writing, and deleting it loses no statement from any file of yours. Thirty
days are kept; the recorder prunes the older days itself when it writes the first
line of a new one, and it only ever deletes files it named as days.

## What you get from it

任务 → a task's `⋯` → **计时记录…** (the task panel shows the same list). Above the
form there is a panel, `机器记下的时段（今天）`:

```
10:00–10:45   Xcode   0:45   用它  不用
```

* **用它** fills 「补一条」 with that stretch's two ends. Nothing is written yet —
  change either end if the machine got it slightly wrong, then save. The line that
  lands in your file is an ordinary Org `CLOCK:` line.
* **不用** sets that stretch aside for good, in
  `.orgdown/activity/dismissed.json`, so it is not offered again.
* A stretch that any `CLOCK:` line already covers is **not listed**: the day is
  answered for that time, and the raw record is not a second opinion about it.
  That is also why confirming a stretch makes it disappear.

Nothing in this feature writes into your text on its own. Reading the day is
reading; only a save writes, and the save is the same one you would have used by
hand.
