# ADR-0244: The Machine's Record Has Its Own Word

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the next step `ADR-0152` recorded under
  `B4`: "给插件读这份记录的运行输入")
* **Scope**: `packages/orgdown-plugin-sdk` (`PLUGIN_PERMISSIONS`,
  `PluginRequestActivity`), `apps/api/src/plugins/run.ts`,
  `apps/web/src/features/plugins/components/PluginsSection.tsx`,
  `examples/activity-digest/` (new), `docs/guides/writing-a-plugin.md`;
  `ADR-0003` (a plugin is a program the user owns), `ADR-0152` (the record)

## Context

`ADR-0152` gave the shell a memory: while the user has it switched on, once a
minute it writes what was in front and whether the machine was left alone into
`.orgdown/activity/<day>.jsonl`, and **only the stretches the user confirms
become text** (`CLOCK:` lines, through the application's own writers).

That record is not workspace text in the sense the plugin contract means. It is
not something the user wrote; it is what the shell watched, it lives beside the
workspace's own files, and it expires after thirty days (`ADR-0002`: material for
turning into text, not an archive). So the permission that hands a plugin the
workspace's **files** (`workspace:read`) is the wrong sentence for it, and the
step `ADR-0152` named — *hand the record to a plugin* — had never been built:

| What a plugin could be handed | Before this record |
| :--- | :--- |
| a workspace file's text | yes (`workspace:read`, `ADR-0134`) |
| the entry a capture is about | yes (`capture`) |
| a recording, by path | yes (`transcribe`, `ADR-0185`) |
| **the machine's own record of a day** | **no** |

Which left the one thing the record is *for* — turning a day of machine-recorded
time into something a person can read — available to this application's own
dialog and to nobody's plugin.

## Decision

### 1. A fifth permission, for a fifth kind of material

`PLUGIN_PERMISSIONS` gains `activity:read`, in the contract
(`packages/orgdown-plugin-sdk`), which is what the host reads and what the
settings screen labels. A plugin without the word is not handed the field at
all; a plugin with it is handed the day.

### 2. What it is handed

```json
{
  "input": {
    "activity": {
      "day": "2026-09-17",
      "samples": [
        { "at": "2026-09-17T09:00:00.000Z", "app": "com.apple.dt.Xcode", "idle": false, "withheld": false }
      ]
    }
  }
}
```

* **One day: the day the run is happening on**, in the reader's own timezone
  (`ADR-0007`). That is the day the application's own surfaces offer, and a day
  is what a scheduled plugin wakes on.
* **Three facts**: an application identity, a moment, whether the machine was
  idle — plus `withheld`, which is how the record says the user's own deny list
  refused the look. That is the record's own description of itself (`ADR-0152`
  §"Two things it deliberately does not carry").
* **No window titles.** The file can hold one on the platforms that give it away
  for free, and it is deliberately dropped on the way to a plugin: a title can
  name a document or a page, and "give me the day's record" is not "show me what
  was in somebody's windows". `run.test.ts` writes a title into the fixture and
  asserts it does not arrive.
* **An empty list is an answer.** The record exists only while the user has it
  switched on, so "nothing was recorded" and "you may not look" are different
  sentences — and the plugin can tell them apart, because the second one has no
  field at all.

### 3. The plugin proposes; the application writes

The record is read-only for plugins: there is no `activity:write`, and what a
plugin makes of a day comes back as a `captures` proposal under
`journal:capture` (`ADR-0036`, `ADR-0125` §4). The repository's own example,
`examples/activity-digest/`, does exactly that: it folds the day into stretches
and answers with one entry, which the application writes through its own journal
writer. Its two numbers (a fifteen-minute gap ends a sitting, a five-minute
sitting is worth mentioning) are **the plugin's own** and the file says so —
`ADR-0152`'s numbers live in core, and a plugin may disagree with them without
pretending the application agreed.

## Consequences

* **Measured end to end** (`scripts/plugin-activity-probe.mjs`, packaged
  application, a workspace built for it): 设置 shows the permission as
  「读取这台机器记下的时段」; pressing 运行 writes
  `** 07:06 机器记下的时段（2026-09-17，共 10 分钟）：09:00–09:05 com.apple.dt.Xcode；11:00–11:05 com.apple.Safari`
  into the journal, and the workspace's record for another day never appears.
* **Falsifiable, measured and reverted**: commenting out the one line that hands
  the input over makes the probe fail with
  「工作区里没有那条时段记录」 — the plugin answers its own error instead, and
  nothing is written. The line was restored and the probe passed again.
* **The host's tests** grew by four: the day that is handed over (with the title
  dropped and another day ignored), the field being absent without the word, an
  empty day and a clean run rather than an error, and the example plugin run as
  a real process twice (`apps/api`: **381 tests**).
* **The interface cannot be a word behind again**: a new web test reads the
  contract's list and fails if any permission is printed as its raw word in the
  settings screen (`apps/web`: **2309 tests**).
* **The vocabulary test noticed.** `apps/api/src/plugins/manifest.test.ts` pins
  the closed list, so adding a word fails there until somebody writes it down —
  which is the point of pinning it.

## Named, not hidden

* **One day only.** Asking for another day (or for the last thirty) is a new
  interface and a new decision; nothing has asked for it, and the application's
  own surfaces offer today.
* **The application identity is what the shell could learn** — a bundle
  identifier or an executable name, `null` when it learned nothing. It is not a
  human-readable name, and the guide tells plugin authors not to invent one.
* **A declared permission, not a sandbox.** A child process could read the file
  itself if it knew the path; the word exists so that the person enabling the
  plugin is told before it runs, the same stance `ADR-0003` §4 takes about
  `network`. Nothing here claims otherwise.
* **Not measured on Windows or Linux.** The shape is the shell's on every
  platform, but what the recorder writes there has not been looked at here —
  the gap `E11` already carries.
* **No new writer.** Nothing in this record lets a plugin add to, edit or delete
  the machine's record; only the shell writes it, and only the user's confirmed
  stretches become text.

## Alternatives considered

* **Let `workspace:read` cover it.** Rejected: the user's "read my workspace's
  files" and "read what I did today" are different sentences, and a permission
  whose name is a lie is worse than one more word. The record is not the user's
  text, it is kept beside it, and it expires.
* **Hand over the file's path** (the way a recording is handed over, `ADR-0185`).
  Rejected: the JSONL lines are the host's own encoding — they already grew a
  `windowTitle` and a `withheld` since `ADR-0152` — and a plugin that read the
  file directly would freeze that format as a public interface. It would also
  hand over the thirty days the host deliberately did not offer.
* **Hand over the raw sample, titles included.** Rejected: a title can be a
  document name, and the record's own contract says it carries an identity, a
  moment and idleness — publishing more than the record claims to be is how a
  local-first application stops being trusted.
* **Include it for every plugin, with no permission.** Rejected: an unannounced
  machine log in every plugin's request is exactly what `ADR-0125` §5.2 says the
  permissions are for.
* **Let a plugin write the confirmed stretches into `CLOCK:` lines.** Rejected:
  that write belongs to the application (`ADR-0028`, `ADR-0036`), and a plugin
  writing time into a file is a decision about somebody's records that no plugin
  asked for.

## Compliance

* `packages/orgdown-plugin-sdk/src/manifest.ts` (`activity:read`),
  `src/protocol.ts` (`PluginRequestActivity`, `PluginRequestActivitySample`).
* `apps/api/src/plugins/run.ts` (`activityOf`, the permission check),
  `run.test.ts` (three tests), `example.test.ts` (two),
  `manifest.test.ts` (the pinned list).
* `apps/web/src/features/plugins/components/PluginsSection.tsx` (the label) and
  `PluginsSection.test.tsx` (every permission has a label).
* `examples/activity-digest/` (manifest, `plugin.mjs`, README),
  `docs/guides/writing-a-plugin.md` §2 and §9.1,
  `docs/guides/ui-probes.md` (the probe's row), and
  `scripts/plugin-activity-probe.mjs`.
* `pnpm verify` stays the gate.
