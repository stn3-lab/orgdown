/**
 * Speech to text, through whatever the user already has (`F-CI-005`).
 *
 * There is no default command, on purpose. Guessing at a transcriber's name and
 * flags produces a failure the user cannot see, and every local option spells
 * "read this file" differently (`whisper-cli -f`, `mlx_whisper`, a wrapper of
 * their own). So the bridge runs what it is told to run, and says how when it
 * has not been told — the same stance `ADR-0008` takes for agents, and the
 * reason `ADR-0012` calls this a provider seam rather than a feature.
 *
 * **Two carriers name it, and the workspace wins** (`ADR-0164`):
 *
 * * the **workspace setting** (`.orgdown/config.json`), which is what somebody
 *   who installed the application can reach — a dialog, no terminal, and no
 *   restart, because the file is read per request;
 * * the **environment** (`ORGDOWN_TRANSCRIBER_COMMAND`), which is how a bridge
 *   started by hand or from a script is told, and which stays the answer when
 *   the workspace names nothing.
 *
 * The order is stated rather than sniffed: a workspace that names a program has
 * said what it wants, and an environment variable set months ago should not
 * silently override the thing the user chose in the application.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  readTranscriberChoice,
  SETTINGS_FILE,
  transcriberArgs,
} from '@orgdown/orgdown-core';

/** A transcribing program and the arguments it wants. */
export interface TranscriberDefinition {
  /** Executable, looked up on `PATH`. */
  readonly command: string;
  /**
   * Arguments, where `{file}` becomes the audio file's absolute path.
   *
   * Defaults to `{file}` alone, which is what most one-file transcriber CLIs
   * accept.
   */
  readonly args: readonly string[];
}

/** Environment variable naming the transcriber. */
export const TRANSCRIBER_COMMAND_VARIABLE = 'ORGDOWN_TRANSCRIBER_COMMAND';

/**
 * Reads the transcriber configuration.
 *
 * @param env - Environment to read.
 * @returns The definition, or `null` when nothing is configured.
 */
export const readTranscriber = (
  env: NodeJS.ProcessEnv = process.env,
): TranscriberDefinition | null => {
  const command = env[TRANSCRIBER_COMMAND_VARIABLE]?.trim() ?? '';
  if (command === '') {
    return null;
  }

  const args = env.ORGDOWN_TRANSCRIBER_ARGS?.trim();
  return {
    command,
    // One rule for "an argument line becomes argv", shared with the workspace
    // setting — a second splitter is how the two spellings drift apart.
    args: args === undefined || args === '' ? ['{file}'] : transcriberArgs(args),
  };
};

/**
 * Which engine transcribes, and where the answer came from.
 *
 * Two carriers name it (`ADR-0164`) and they are tried in order of how specific
 * the user's act was:
 *
 * 1. the **workspace setting** — a program they typed in the application;
 * 2. the **environment**, for a bridge started by hand or from a script.
 *
 * The order is stated rather than sniffed, for the reason `ADR-0164` gives: a
 * workspace that names a program has said what it wants, and something set
 * months ago should not silently override it.
 */
export type TranscriberEngine = {
  readonly kind: 'command';
  /** Which carrier named the program, for the sentence the app says. */
  readonly source: 'workspace' | 'environment';
  readonly definition: TranscriberDefinition;
};

/** What a request should do about transcription. */
export interface TranscriberChoice {
  /**
   * The engine to use, or `null` when nobody named one.
   *
   * A `null` here with a {@link TranscriberChoice.refusal} is not the same thing
   * as a `null` with nothing said: the first has an answer the user has to give,
   * the second has none yet.
   */
  readonly engine: TranscriberEngine | null;
  /** Why no engine was chosen, when the reason is not "nothing is configured". */
  readonly refusal: string | null;
}

/**
 * Reads the workspace's own answer, if it has one.
 *
 * A file that is not there, or not readable, is "nothing configured" rather than
 * an error: the user's text is what matters, and a settings file somebody is
 * halfway through editing must not stop a recording from being transcribed by
 * the program the environment named (`ADR-0002`'s spirit).
 *
 * @param workspace - Workspace root, or `null`.
 * @returns The choice, or `null` when the workspace names none.
 */
const readWorkspaceTranscriber = async (workspace: string | null) => {
  if (workspace === null) {
    return null;
  }
  try {
    return readTranscriberChoice(await readFile(join(workspace, SETTINGS_FILE), 'utf8'));
  } catch {
    return null;
  }
};

/**
 * Decides which transcriber a request should use (`ADR-0164`).
 *
 * Resolved per request rather than at startup, so choosing a program in the
 * application takes effect on the next recording — no restart, and no "you have
 * to relaunch it" note in a dialog.
 *
 * @param request - The workspace and the process-level answer to fall back to.
 * @returns The engine and its carrier, or the reason there is none.
 */
export const resolveTranscriber = async (request: {
  readonly workspace: string | null;
  /**
   * What the process was told, which is `readConfig`'s reading of the
   * environment — injected rather than re-read here, so this function has one
   * job (precedence) and a test can hand it either half.
   */
  readonly fromEnvironment: TranscriberDefinition | null;
}): Promise<TranscriberChoice> => {
  const chosen = await readWorkspaceTranscriber(request.workspace);
  if (chosen !== null) {
    const args = transcriberArgs(chosen.args);
    return {
      engine: {
        kind: 'command',
        source: 'workspace',
        definition: { command: chosen.command, args: args.length === 0 ? ['{file}'] : args },
      },
      refusal: null,
    };
  }

  return request.fromEnvironment === null
    ? { engine: null, refusal: null }
    : {
        engine: { kind: 'command', source: 'environment', definition: request.fromEnvironment },
        refusal: null,
      };
};
