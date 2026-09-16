# ADR-0248: The Request Can Be Written Down

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last item `E4` had left besides a
  published npm package: 「单步调试/断点」)
* **Scope**: `apps/api/src/plugins/cli.ts` (`--save-request`),
  `apps/api/src/plugins/run.ts` (an `onRequest` seam),
  `apps/api/src/plugins/cli.test.ts`, `docs/guides/writing-a-plugin.md` §10;
  `ADR-0192` (the tool), `ADR-0003` (a plugin is the user's own program)

## Context

A plugin is a program somebody else wrote, started by this application with one
JSON request on stdin and one JSON answer on stdout (`ADR-0003`). `ADR-0192`
gave authors a way to try one without installing it:

```bash
pnpm plugin:check examples/word-count
pnpm plugin:run examples/word-count --trigger command --path notes/间隔重复.org
```

What it could not do was the thing an author reaches for when the program
misbehaves: **step through it**. A debugger needs the input, and the input that
matters is not the shape in the guide — it is the actual request the application
would send for *this* plugin, with *this* configuration, *this* trigger, and the
file *that* run names. The tool printed only the plugin's answer, so the bytes
went through the child's stdin and were gone; the flags were
`--trigger/--path/--text/--import/--audio` and nothing wrote anything down.

## Decision

**`--save-request <file>` writes the request the run is about to send, exactly as
the plugin receives it, and prints how to step through with it.**

```bash
pnpm plugin:run examples/word-count --path AGENTS.md --save-request /tmp/request.json
```

```
这份请求写到了 /tmp/request.json——插件在 stdin 上收到的就是它。
  单步走的时候，让同一个程序读这份请求：
    node --inspect-brk plugin.mjs < /tmp/request.json
```

Three things about how it is built:

* **The host gained an `onRequest` seam, not a debug feature.** `runPlugin`
  already takes `spawnImpl` so a caller can watch *what* the application runs;
  `onRequest` is the same question about what it **says**, called with the
  request object immediately before it is written to stdin. The application's
  own start-up path passes nothing and behaves exactly as before.
* **The file is one JSON line, the bytes the plugin would read.** Not a pretty
  printed object: a plugin reads stdin, so a saved request has to be feedable
  back to it unchanged.
* **The recipe names the plugin's own command line.** `--inspect-brk` is
  inserted after `node` when the manifest runs Node, because that is the case the
  flag belongs to; for any other program the line is the program and the
  redirect, and which switch opens a debugger is the author's runtime's business.

## Consequences

* **Measured by hand**, in this checkout:

  ```
  $ node apps/api/src/plugins/cli.ts run examples/word-count --path AGENTS.md --save-request /tmp/request.json
  它说：20372 个字
  这份请求写到了 /tmp/request.json——插件在 stdin 上收到的就是它。
    单步走的时候，让同一个程序读这份请求：
      node --inspect-brk plugin.mjs < /tmp/request.json

  $ node examples/word-count/plugin.mjs < /tmp/request.json
  {"text":"20372 个字","creates":[],"writes":[]}
  ```

  The plugin, run **outside the application** on the saved request, answers what
  it answered inside — which is the whole point of writing it down.
* **Equality is tested, not assumed.** A plugin that writes its own stdin to a
  file is run through the tool; the test compares the saved request with what the
  plugin received, byte for byte, and parses it. `cli.test.ts` also holds the
  usage line (a flag nobody can find is a flag that does not exist).
* **A failing run still leaves the request behind**, measured as well: the file is
  written before the outcome is read, because a program that misbehaves is the
  reason somebody reaches for a debugger. `apps/api` is at **384 tests**.
* The usage line names the flag, so it is discoverable from the tool itself.

## Named, not hidden

* **No debugger is attached.** The tool writes the input down; starting a
  debugger, setting breakpoints and reading variables is the author's own
  program's business. Wiring `--inspect` into the host was rejected below.
* **A refused run writes nothing.** The seam fires at the spawn, so a run the
  host refuses (a missing permission, an unreadable manifest) never reaches it —
  and the tool's own sentence is the answer in that case.
* **The file holds what the plugin is given**, which includes workspace text the
  plugin legitimately receives under `workspace:read`. That is the author's own
  request on their own machine; the tool prints where it put it.
* **Not a debugging UI.** There is no breakpoint list, no variable viewer, and
  nothing in the settings — this is a command-line tool for people writing
  programs, and it stays one.

## Alternatives considered

* **Teach `plugin:run` to attach a debugger** (add `--inspect-brk` to the child's
  arguments, or set `NODE_OPTIONS`). Rejected: the tool's value is that it runs
  **the application's own path** — a plugin started with flags the application
  would not pass is a different program, and the bugs found there are not the
  application's. The seam is on the host side instead, and the author's debugger
  attaches to their program.
* **Write the request to a fixed place beside the plugin folder.** Rejected: the
  tool is run from a checkout, the plugin folder may belong to somebody else's
  repository, and a file that appears in a folder nobody asked about is a
  surprise. A path is given or nothing is written.
* **Print the request to stdout instead of a file.** Rejected: the answer is
  already on stdout and a workflow would become "copy the JSON out of your
  terminal", quoting and all, which is exactly the step that breaks.
* **Document the request shape and let the author write their own input file.**
  Rejected: the shape in the guide is not the request — configuration, the
  permission-gated fields and the trigger all change per run, and a hand-made
  request is a second implementation of something the host already knows.

## Compliance

* `apps/api/src/plugins/run.ts` (`onRequest`), `cli.ts` (`--save-request`, the
  usage line, the printed recipe), `cli.test.ts` (three tests).
* `docs/guides/writing-a-plugin.md` §10 (the tool, and how to step through),
  `docs/architecture/module-map.md` (the plugin row),
  `docs/product/zh-cn/features/F-DP-003.md`,
  `docs/product/zh-cn/backlog.md` (`E4`).
* `pnpm verify` stays the gate.
