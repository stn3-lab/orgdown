/**
 * Runs a transcriber and returns what it printed.
 *
 * Deliberately unlike the agent runner: a transcriber takes a file and answers
 * with text, not a conversation, so there is no prompt to deliver and no exit
 * to interpret beyond failure.
 */

import { spawn as nodeSpawn } from 'node:child_process';
import { findExecutable } from '../agents/detect.ts';
import { DEFAULT_AGENT_TIMEOUT_MS, type SpawnLike } from '../agents/cli-runner.ts';

/** Options for {@link transcribeFile}. */
export interface TranscribeOptions {
  /** Executable to run. */
  readonly command: string;
  /** Arguments, already expanded. */
  readonly args: readonly string[];
  /** Run timeout; defaults to {@link DEFAULT_AGENT_TIMEOUT_MS}. */
  readonly timeoutMs?: number;
  /** Spawn implementation; defaults to `node:child_process`. */
  readonly spawnImpl?: SpawnLike;
}

/** Collects a stream into a string. */
const readStream = async (stream: NodeJS.ReadableStream | null): Promise<string> => {
  if (stream === null) {
    return '';
  }
  let text = '';
  for await (const chunk of stream) {
    text += typeof chunk === 'string' ? chunk : String(chunk);
  }
  return text;
};

/**
 * Runs a transcriber over one file.
 *
 * @param options - Command, arguments and limits.
 * @returns The transcript, trimmed.
 * @throws {Error} When the program is missing, fails, or runs too long.
 */
export const transcribeFile = async (options: TranscribeOptions): Promise<string> => {
  const spawnImpl = options.spawnImpl ?? (nodeSpawn as unknown as SpawnLike);
  const timeoutMs = options.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;
  // Standard input stays a pipe the runner never writes to, which is the shape
  // the shared spawn type offers; the program reads its file, not its input.
  const child = spawnImpl(options.command, options.args, { stdio: ['pipe', 'pipe', 'pipe'] });

  let timer: NodeJS.Timeout | undefined;
  try {
    const stdout = readStream(child.stdout);
    const stderr = readStream(child.stderr);
    const closed = new Promise<number | null>((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code) => resolve(code));
    });

    const code = await Promise.race([
      closed,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          child.kill();
          reject(new Error('转写超时。'));
        }, timeoutMs);
      }),
    ]);

    const [out, err] = await Promise.all([stdout, stderr]);
    if (code !== 0) {
      const detail = err.trim().split('\n')[0] ?? '';
      throw new Error(detail === '' ? `转写程序以状态 ${code ?? '未知'} 退出。` : detail);
    }
    return out.trim();
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
};

/**
 * Expands the `{file}` placeholder.
 * @param args - Argument template.
 * @param file - Absolute path of the audio file.
 * @returns The arguments to run with.
 */
export const expandArgs = (args: readonly string[], file: string): readonly string[] =>
  args.map((argument) => (argument === '{file}' ? file : argument));

/**
 * Finds a transcriber on `PATH`.
 * @param command - Configured command.
 * @returns The resolved path, or `null` when it is not installed.
 */
export const resolveTranscriber = (command: string): string | null =>
  findExecutable(command);
