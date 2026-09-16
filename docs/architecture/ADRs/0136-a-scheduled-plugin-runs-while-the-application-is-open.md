# ADR-0136: A Scheduled Plugin Runs While the Application Is Open

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the third item of the plugin review's route: `docs/architecture/plugin-architecture-review.md` §5.1 — `onSchedule`; and the one the two previous records left open)
* **Scope**: `apps/api` (`plugins/manifest.ts`, `plugins/schedule.ts` (new), `plugins/trigger.ts`, `plugins/handler.ts`, `plugins/registry.ts`, `plugins/run.ts`, `server.ts`); `apps/web` (`shared/api/plugin-bridge.ts`, `features/plugins/model/schedule-loop.ts` (new), `components/PluginScheduler.tsx` (new), `components/PluginCommands.tsx`, `components/PluginsSection.tsx`, `store/plugin-store.ts`); `examples/word-count/`; `F-DP-003` (US5), `F-LR-001`/`F-LR-002` (what waits for it), `F-CI-006`/`F-CI-007`/`F-OI-003` (connectors); `ADR-0134` (triggers), `ADR-0135` (configuration), `ADR-0036`, `ADR-0002`, `ADR-0004`

## Context

The plugin review asked for three ways to wake a plugin: `onCapture`, `onCommand`, and **`onSchedule`** — 每天/每周一次. The first two landed in `ADR-0134`, and the record that did it named this one as *the next thing*, and named the reason it is not merely a timer:

> `onSchedule` (每天/每周) is **not** in this slice — a scheduler runs when nobody is looking, and it needs its own decision about what happens to a proposal nobody was there to see.

That is the design question. Everything else — a cadence in the manifest, a last-run marker — is bookkeeping. So the decision to make is *when* a scheduled run happens, and what its result means, and both answers have to survive the rules this application already keeps: **the program writes and the plugin only proposes** (`ADR-0036`), **new entries may be written directly and changes are confirmed** (`ADR-0026`), **the host writes plugin metadata and never the user's notes** (`ADR-0003`, `ADR-0135`), and **plain text is the only truth, everything else rebuildable** (`ADR-0002`).

## Decision

### 1. There is no daemon: a schedule runs while the application is open

The application asks the bridge to check — when it starts, when its window becomes visible again, and every five minutes while it is open. The bridge decides who is due and runs them.

An application that is not running runs nothing. That is a smaller promise than "every morning at eight", and it is the honest one: a background process on somebody's machine is a thing this product does not have (`ADR-0004` keeps transport out; `ADR-0005` keeps the boundary at this machine), and a plugin whose proposal appears with no window having ever been open has nowhere to be seen. What the user gets instead is **catch-up**: the first check of a new day runs that day's run, whenever the application is next open. A machine that was asleep all week catches up once, not seven times.

### 2. The cadence is declared in the manifest, from a closed list

```json
{ "triggers": ["schedule"], "schedule": "day" }
```

`day` or `week`, and nothing else — the same discipline as permissions and triggers. The two halves must agree: **asking to be woken on a schedule without saying how often is refused**, and **declaring a cadence without the trigger is refused**. One without the other is a manifest that contradicts itself, and loading neither half is the honest answer (`ADR-0134` §1 made the same call for a capture trigger without `workspace:read`).

### 3. "Due" is a calendar question, and it is the bridge's to answer

`day`: the local day of the last run is not today. `week`: at least seven local days have passed. Local days, because that is the unit the user lives in and the unit the journal already uses (`ADR-0007`), and not hours-since, because "每天一次" that drifts to 23:47 is not what anybody means.

### 4. The last run is a file beside the plugin, and enabling writes the baseline

`.orgdown/plugins/<id>/last-run`, one ISO line — beside `config.json`, for the reasons `ADR-0135` gives: it travels with the workspace, a person can read it, and deleting it loses nothing the text says (the worst case is **one extra run**, which is exactly `ADR-0002`'s test applied to operational state).

**Enabling a plugin writes that file with the current moment.** So turning a plugin on does not secretly run it: the first scheduled run is the next due moment, and the settings can say when that was. A marker that is missing or unreadable counts as "never ran" — one extra run is a cheaper failure than a schedule that silently never fires.

### 5. A scheduled run is a run: same discipline, and it says why it is running

The plugin is started exactly as it is for a capture or a command — one process, timeout, permissions, `config` — and its answer is applied by the same rules: **`captures` are written by the application**, `writes` are reported and not applied, and nothing is written by the bridge.

The protocol gains one field so a plugin can tell the occasions apart: `input.trigger`, one of `manual` / `command` / `capture` / `schedule`. A plugin that answers a question when asked and does something else on its daily turn needs to know which one this is, and inferring it from which fields happen to be present would be a rule nobody can read.

**The marker moves after the run, including after a failed one.** A plugin that crashes every morning has had its turn; retrying every five minutes would turn one broken plugin into a machine that never settles.

### 6. Where a scheduled run is seen

The entries it asked for are in the timeline, where entries live. The run itself is listed in the settings under the same heading as a capture-triggered one (`这次打开期间自动运行过`), with the cadence chip on the row (`每天自动跑` / `每周自动跑`) and `上次运行：…`. Nothing pops up: the same rule as `ADR-0134` §6 — a plugin that interrupts is not a plugin that helps.

## Consequences

* **A whole class of plugins is now writable**: the spaced-repetition scheduler (`F-LR-001`/`F-LR-002`), a connector that fetches once a day (`F-OI-003`), an OCR or mail importer that sweeps when the application opens (`F-CI-007`/`F-CI-006`), and activity recording (`F-TPM-007`'s 自动记录). Each of them is "declare the cadence, read what you asked for, propose what you want" — the same four sentences as everything else on this tier.
* **Measured on the running application** (a real bridge over a scratch workspace, the `demo` dataset in the window, `examples/word-count` enabled with a `last-run` written three days back): opening the app runs it, the settings show `每天自动跑` and `上次运行：…`, and the run list shows what it answered. With a fresh marker nothing runs at all — which is what "每天一次" means on the same day.
  * the marker read `2026-09-15T13:03:43+08:00` before the page loaded and `2026-09-16T05:03:45Z` after ✓ — the day it ran is in a file beside the plugin, where a person can read it;
  * the page's own load sent **one** `POST /plugins/trigger {"event":"schedule"}`, the settings row read `每天自动跑 … 上次运行：2026-09-16 13:03：在一个新的日子打开应用就会跑一次`, and the run list held **one** entry — `每天一次：今天是 2026-09-16。…` — while a second check on the same day asked and ran nothing;
  * **two defects the probe found, and both would have shipped**:
    1. **one window, two turns in one day**: the shell mounted the checker twice (development's double-invoked effects), both checks read "yesterday" before either had written the marker, and the plugin ran twice. Fixed on both sides — the host now **claims the marker before the run** and **serializes the checks**, and the application skips a check that is already in flight;
    2. **the mount-time run was recorded and then thrown away**: the demo carrier resolves a moment after the shell mounts, which the `PluginCommands` effect read as "another folder" and answered with `forget()` — clearing the session's runs along with the list, so the run that had just happened vanished from the settings. That effect now **reads again** instead of forgetting, and `forget()` means "the workspace is gone" (it clears both, and a test says so).
* **Named, not hidden**: a schedule does **not** fire while the application is closed (no daemon — §1), there is no cron syntax and no wall-clock time ("每天" means *a* run that day, not 08:00), a missed period is caught up **once** rather than replayed, and a scheduled run's proposals are subject to the same rule as every other run — an entry may be written, a change may only be reported. A plugin that wants to *warn* the user at a time of day is asking for a notification, which is a different feature.
* The three trigger kinds are now one implementation in three places: who to wake comes from the manifest, when comes from the caller (an entry landed / a command was run / a check came back due), and what happens comes from `ADR-0036`'s rule regardless.

## Alternatives considered

* **A daemon, a launch agent, or the tray-only desktop shell running schedules.** Rejected: it makes a plugin's proposals appear while no window is open, which means the "what happened to the proposal nobody saw" question has to be answered with a queue — a second store for something the user cannot see (`ADR-0002`'s test, and `ADR-0134`'s own reasoning about not interrupting).
* **An exact time of day** (`"at": "08:00"`). Rejected for this slice: it turns one cadence into a time zone question, a missed-morning question, and an alarm the application has to keep, and every plugin that asked for it in the review wanted "once a day", not a clock. It is a superset that can be added without changing the file's shape.
* **Cron syntax in the manifest.** Rejected: it is a language, and what the plugins the review listed actually need is a period.
* **Hours-since-the-last-run instead of local days.** Rejected: "每天一次" that drifts into the evening is not what anybody means, and the journal's own unit is the local day (`ADR-0007`).
* **Not writing a baseline on enable** (so the first run happens at the next check). Rejected: enabling would secretly run a program, which is exactly the thing `ADR-0065` and `ADR-0134` keep separate — enable is permission to be asked, not a run.
* **Advancing the marker only after a successful run.** Rejected: a plugin that fails every morning would be retried every five minutes, and the failure is already reported by name.
* **Letting a manual run count as the period's run.** Rejected: they are different acts — one is "do this now", the other is "this is the daily turn" — and a user who runs it by hand at nine should still get the daily turn.

## Compliance

* `apps/api/src/plugins/schedule.test.ts` — `day` is due when the local day changed and not otherwise (including across a month boundary); `week` needs seven days; a missing or unreadable marker is "never ran"; a marker is written where it travels with the workspace.
* `apps/api/src/plugins/manifest.test.ts` — `schedule` is read; an unknown cadence is refused; the trigger without a cadence, and a cadence without the trigger, are both refused.
* `apps/api/src/plugins/trigger.test.ts` — only enabled, scheduled plugins that are due are woken; the marker advances even when the plugin fails; nothing is written when nothing is due; a plugin's run input says `trigger: 'schedule'`.
* `apps/api/src/plugins/handler.test.ts`, `apps/api/src/server.test.ts` — `POST /plugins/trigger { event: 'schedule' }` answers with the outcomes, and enabling writes the baseline marker.
* `apps/web/src/features/plugins/model/*.test.ts` — the loop asks only when a plugin declares a schedule (no request when none does), applies what a scheduled plugin proposes, records the run, and says the event was lost when the bridge is not there.
* `apps/web/src/features/plugins/components/*.test.tsx` — the settings show the cadence chip and `上次运行`; the checker runs on mount and never twice for the same answer.
* Measured on the running application: the numbers in Consequences, with the settings row and the run list screenshotted.
* `pnpm verify` — the whole gate.
