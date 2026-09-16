/**
 * What crosses the pipe (`ADR-0003`, `ADR-0192`).
 *
 * One JSON object goes in on standard input, one comes back on standard output.
 * Everything a plugin can be told and everything it can ask for is here — the
 * host builds requests with these types and reads answers against them, so a
 * plugin author's editor and the application agree by construction rather than
 * by both having read the guide.
 */

import type { KeptReason } from '@orgdown/orgdown-import';
import type { PluginTrigger } from './manifest.ts';

/**
 * The protocol version, which is the `manifestVersion` of this wire shape.
 *
 * A plugin that sees a number it does not know should stop rather than guess:
 * the field exists so that a future host can change the shape without a plugin
 * silently reading the wrong key.
 */
export const PLUGIN_PROTOCOL_VERSION = 1;

/**
 * Why a run is happening.
 *
 * The four triggers plus `manual` (the settings' 运行 button) and `import` (a
 * file the user handed over in the import dialog). A plugin that does one thing
 * when asked and another on its daily turn needs this (`ADR-0136` §5).
 */
export type PluginTriggerSource = PluginTrigger | 'manual' | 'import';

/** One journal entry, as a `capture` trigger hands it over (`ADR-0134`). */
export interface PluginRequestCapture {
  readonly id: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** The entry's text, as it was written. */
  readonly content: string;
}

/** One file the user handed to an import dialog (`ADR-0163`). */
export interface PluginRequestImport {
  /** The file's name, as the user chose it. */
  readonly name: string;
  /** Lowercase extension without the dot. */
  readonly extension: string;
  /** The file's contents, **base64** (a JSON object holds no bytes). */
  readonly bytes: string;
}

/** One recording a `transcribe` trigger points at (`ADR-0185`). */
export interface PluginRequestAudio {
  /** Workspace-relative path. */
  readonly path: string;
  /** The file's own name, without a directory. */
  readonly name: string;
  /**
   * The absolute path.
   *
   * A plugin runs in its own folder, so a relative path names nothing it can
   * open — and this is why a plugin is handed the **path** rather than the
   * bytes.
   */
  readonly absolute: string;
}

/**
 * One moment of the machine's record, as a run hands it over (`ADR-0244`).
 *
 * Three facts, which is what `ADR-0152` says the record is about: an
 * application identity, a moment, and whether the machine was idle. The record
 * can also carry a **window title** on the platforms that give one away for
 * free, and that field is deliberately not here — a title can name a document
 * or a page, and a plugin that asked for the day's record did not ask for the
 * contents of somebody's windows.
 */
export interface PluginRequestActivitySample {
  /** When it was taken, ISO 8601 with the local offset. */
  readonly at: string;
  /** Frontmost application, or `null` when nothing could be learned. */
  readonly app: string | null;
  /** Whether the machine had been untouched long enough to count as away. */
  readonly idle: boolean;
  /** `true` only when the deny list refused the look (`ADR-0012` §5). */
  readonly withheld: boolean;
}

/**
 * The machine's own record for one day (`activity:read`, `ADR-0244`).
 *
 * **One day: the day the run is happening on**, in the reader's own timezone
 * (`ADR-0007`). Asking for another day is a new interface, and it is not here
 * because nothing has asked for it yet — the application's own surfaces offer
 * today, and a plugin that wakes on a schedule wakes on a day.
 */
export interface PluginRequestActivity {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /**
   * That day's samples, oldest first.
   *
   * Empty is a real answer: the record is written only while the user has it
   * switched on in the shell's settings (`ADR-0152`), so "nothing was recorded"
   * and "you may not look" are different sentences and this is the first one.
   */
  readonly samples: readonly PluginRequestActivitySample[];
}

/**
 * What the plugin is shown.
 *
 * `config` is always here and needs no permission: it is the user's answer to
 * this plugin's own questions, not workspace text (`ADR-0125` §5.2). Every other
 * field is a thing a permission had to allow, and is absent when this run has no
 * such material.
 */
export interface PluginRequestInput {
  readonly trigger: PluginTriggerSource;
  readonly config: Readonly<Record<string, string | number | boolean>>;
  /** A workspace file, when one was named for this run (`workspace:read`). */
  readonly path?: string;
  /** That file's contents (`workspace:read`). */
  readonly text?: string;
  /** The entry a `capture` trigger woke it for (`workspace:read`). */
  readonly capture?: PluginRequestCapture;
  /** The file an import handed over. */
  readonly import?: PluginRequestImport;
  /** The recording a `transcribe` run points at (`workspace:read`). */
  readonly audio?: PluginRequestAudio;
  /** The day's record, when the plugin declared `activity:read` (`ADR-0244`). */
  readonly activity?: PluginRequestActivity;
}

/** The request: the whole of what a plugin is given. */
export interface PluginRequest {
  readonly version: number;
  /** The plugin's own id, so a folder with several programs can tell. */
  readonly plugin: string;
  readonly input: PluginRequestInput;
}

/**
 * A file the plugin asks to create (`ADR-0140`).
 *
 * A path that already exists is refused by the application rather than
 * overwritten, and one this plugin has produced before is refreshed instead
 * (`ADR-0150`).
 */
export interface PluginAnswerCreate {
  readonly path: string;
  readonly text: string;
}

/**
 * A file the plugin asks to change (`ADR-0026`).
 *
 * Reported unless the path is one this plugin produced (`ADR-0150`); the
 * application writes, so the change lands in the same undo history as the user's
 * own edits.
 */
export interface PluginAnswerWrite {
  readonly path: string;
  readonly content: string;
}

/** Something an import could not read, so the plan can say so (`ADR-0163`). */
export interface PluginAnswerKept {
  readonly reason: KeptReason;
  readonly text: string;
}

/**
 * The answer: what the plugin made of the request.
 *
 * Every field is optional, and an empty object is a valid answer — a plugin that
 * only wants to say something in `stderr`, or to do nothing at all, does not
 * have to invent a shape. Nothing here writes anything: the application is what
 * takes `captures`, `creates` and `writes` and puts them into files
 * (`ADR-0036`), which is why the answer is a set of requests rather than a
 * result.
 */
export interface PluginAnswer {
  /** What to show the user, in the plugin's own words. */
  readonly text?: string;
  /** Entries to append to the journal (`journal:capture`). */
  readonly captures?: readonly string[];
  /** New files to write (`workspace:write`). */
  readonly creates?: readonly PluginAnswerCreate[];
  /** Existing files to change (`workspace:write`). */
  readonly writes?: readonly PluginAnswerWrite[];
  /** What an import could not read. */
  readonly kept?: readonly PluginAnswerKept[];
}
