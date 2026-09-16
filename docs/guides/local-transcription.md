# Local transcription

OrgDown turns a recording into text with **a program you already have**. Nothing
is uploaded, there is no API key, and there is no OrgDown account — the bridge
hands your audio file to the program and returns what it printed
(`ADR-0008`, `ADR-0012` §6, `ADR-0164`).

## Configure it in the application

**设置 ▸ 转写**: the program's name, and its arguments. Type them and leave the
field (or press Enter) — the choice is written into `.orgdown/config.json`, which
travels with the workspace and is read by the bridge **on the next recording**, so
nothing has to be restarted.

| Field | What goes in it |
| :--- | :--- |
| 程序 | The executable, as your shell would find it: `whisper-cli`, `mlx_whisper`, or a full path. |
| 参数 | What the program wants, with `{file}` where the recording goes. Empty means the recording's path is the only argument. |

Then record something in the Inbox, and press **转文字** under the player. The
transcript is written into the entry as plain text, directly after the link to
the recording — so it is searchable, quotable and editable like anything else
you wrote. It goes through the ordinary save, so one `Cmd+Z` takes it back.

## Configure it for a bridge you start yourself

A bridge started by hand, from a script or in CI can be told instead — useful
where there is no window to click in:

```bash
ORGDOWN_WORKSPACE="$HOME/notes" \
ORGDOWN_TRANSCRIBER_COMMAND=whisper-cli \
ORGDOWN_TRANSCRIBER_ARGS="-f {file} --output-txt -l zh" \
pnpm --filter @orgdown/api dev
```

**The workspace wins when both say something.** A workspace that names a program
has said what it wants, and a variable exported months ago should not silently
override a choice somebody made in the application. The environment is what runs
when the workspace names nothing.

## Take the engine from a plugin instead

If you would rather have the engine be a thing you can install, update and turn
off, a plugin can be it (`ADR-0185`, the port `ADR-0125` §4 asked for). Install a
plugin that declares `triggers: ["transcribe"]` — `examples/whisper-transcribe/`
is one, and it runs whatever program you put in its own config — and press
**转文字** with nothing in the settings above. The order is:

**workspace setting → a transcriber plugin → the environment.**

The plugin is handed the recording's **path** (never its bytes): an engine is a
program on this machine either way. With **two** transcriber plugins enabled the
application refuses and names both, rather than deciding for you which engine
produced the words you are reading. If it refuses, either fill in the setting
above or turn one of them off.

## Which program

Any command that prints text to standard output works. These are the ones people
commonly have; check your own installation's usage before copying the arguments,
because flags differ between builds:

| Program | Typical arguments |
| :--- | :--- |
| `whisper-cli` (whisper.cpp) | `-f {file} --output-txt -l zh` — note that some builds write a `.txt` next to the input and print little |
| `mlx_whisper` | `{file}` |
| A wrapper script of your own | whatever your script expects; `{file}` is the path |

If a program only *writes* a transcript file instead of printing it, wrap it in
a two-line script that runs the program and then `cat`s the result — the bridge
reads standard output.

## When it does not work

| What you see | What it means |
| :--- | :--- |
| 「还没有选转写程序：在「设置 ▸ 转写」里填一个本机程序的命令…」 | Nothing is chosen: neither the workspace nor the environment names a program. |
| 「附件不在了」 | The attachment was moved or deleted outside the app. |
| 「转写失败：…」 | The program's own first line of error output, verbatim. |
| 转写超时 | The program did not finish within `ORGDOWN_TRANSCRIBER_TIMEOUT_MS` (ten minutes by default). |

## Why it is built this way

A bundled model would mean shipping gigabytes and choosing a language for you.
A hosted service would mean uploading your voice. Driving the transcriber you
already trust keeps the audio on your machine, keeps the choice yours, and keeps
OrgDown out of the credential business — the same reasoning as
[ADR-0008](../architecture/ADRs/0008-local-agents-for-intelligence.md).
