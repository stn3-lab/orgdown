/**
 * Trying a plugin without installing it (`F-DP-003` US3, `ADR-0192`).
 *
 * Writing a plugin had one way to find out whether it works: copy the folder
 * into a workspace, enable it in the settings, and press a button. That is a
 * slow loop, and it answers the wrong question first — a manifest the host
 * cannot read makes the plugin **not appear at all**, so the first thing an
 * author meets is silence.
 *
 * This runs the same code the application runs, against a workspace it builds
 * in a temporary directory:
 *
 * ```bash
 * pnpm plugin:check examples/word-count
 * pnpm plugin:run examples/word-count --trigger command --path notes/间隔重复.org
 * ```
 *
 * `check` reads the manifest with the host's own reader and prints what it
 * found, or the sentence explaining what is wrong with it. `run` installs the
 * folder into a temporary workspace, enables it, and calls `runPlugin` — so the
 * request, the permissions, the timeout and the reading of the answer are the
 * application's, not a second implementation in a tool. What it prints is what
 * the application would have done with the answer: what it would write, and what
 * it would refuse.
 */

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { PLUGIN_PROTOCOL_VERSION } from '@orgdown/plugin-sdk';
import { readPluginManifest, type PluginManifest } from './manifest.ts';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runPlugin, type PluginRunTrigger } from './run.ts';

/** One command line, as this tool understands it. */
interface Options {
  readonly command: 'check' | 'run';
  /** The plugin's folder, as given. */
  readonly folder: string;
  readonly trigger: PluginRunTrigger;
  /** A workspace-relative file to hand over (`workspace:read`). */
  readonly path?: string;
  /** A snippet to hand over, written into the temporary workspace as a file. */
  readonly text?: string;
  /** A file to hand over the way the import dialog does (`--trigger import`). */
  readonly importFile?: string;
  /** A recording to point the plugin at (`transcribe`). */
  readonly audio?: string;
  /** Where to write the request the host is about to send (`--save-request`). */
  readonly saveRequest?: string;
}

/** How to use it, printed when the arguments do not add up. */
const USAGE = [
  '用法：',
  '  pnpm plugin:check <插件文件夹>',
  '  pnpm plugin:run <插件文件夹> [--trigger manual|command|capture|schedule|import|transcribe]',
  '                                    [--path <工作区相对路径>] [--text <一段文字>]',
  '                                    [--import <文件>] [--audio <录音>] [--save-request <文件>]',
].join('\n');

/**
 * Reads the command line.
 *
 * @param argv - Arguments after the script name.
 * @returns What to do, or `null` when the arguments do not add up.
 */
const parseArgs = (argv: readonly string[]): Options | null => {
  const [command, folder, ...rest] = argv;
  if ((command !== 'check' && command !== 'run') || folder === undefined) {
    return null;
  }

  const options: {
    -readonly [K in keyof Options]: Options[K];
  } = { command, folder: resolve(folder), trigger: 'manual' };
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index];
    const value = rest[index + 1];
    if (value === undefined) {
      return null;
    }
    switch (flag) {
      case '--trigger':
        options.trigger = value as PluginRunTrigger;
        break;
      case '--path':
        options.path = value;
        break;
      case '--text':
        options.text = value;
        break;
      case '--audio':
        options.audio = value;
        break;
      case '--import':
        options.importFile = value;
        break;
      case '--save-request':
        options.saveRequest = value;
        break;
      default:
        return null;
    }
  }

  return options;
};

/**
 * Prints what the host read out of a manifest.
 *
 * @param manifest - What it read.
 */
const describe = (manifest: PluginManifest): void => {
  const list = (values: readonly string[]): string => (values.length === 0 ? '—' : values.join('、'));
  console.log(`${manifest.name}（${manifest.id}） ${manifest.version}`);
  console.log(`  ${manifest.description === '' ? '（没有说明）' : manifest.description}`);
  console.log(`  程序：${[manifest.command, ...manifest.args].join(' ')}`);
  console.log(`  权限：${list(manifest.permissions)}`);
  console.log(
    `  触发：${list(manifest.triggers)}${
      manifest.schedule === null ? '' : `（${manifest.schedule}）`
    }`,
  );
  console.log(`  版本范围：${manifest.engines ?? '不挑版本'}`);
  console.log(
    `  读的格式：${list((manifest.imports ?? []).map((read) => `.${read.extension}`))}`,
  );
};

/**
 * Runs one command.
 *
 * @param options - What to do.
 * @returns The exit code.
 */
const main = async (options: Options): Promise<number> => {
  let raw: string;
  try {
    raw = await readFile(join(options.folder, 'plugin.json'), 'utf8');
  } catch {
    console.error(`读不到 ${join(options.folder, 'plugin.json')}。`);
    return 1;
  }

  const read = readPluginManifest(raw);
  if ('error' in read) {
    console.error(`这份清单读不了：${read.error}`);
    return 1;
  }
  const manifest = read.manifest;
  describe(manifest);
  if (options.command === 'check') {
    return 0;
  }

  /*
   * A workspace built here, holding the plugin folder where the host expects it
   * and the enabled list saying "yes". Nothing else is in it: the run borrows
   * the workspace the developer is in, mounted read-only, which is why `--path`
   * names a file from *this* checkout.
   */
  const workspace = await mkdtemp(join(tmpdir(), 'orgdown-plugin-run-'));
  try {
    await mkdir(join(workspace, PLUGINS_DIRECTORY), { recursive: true });
    await cp(options.folder, join(workspace, PLUGINS_DIRECTORY, manifest.id), { recursive: true });
    await writeFile(
      join(workspace, PLUGINS_FILE),
      `${JSON.stringify({ version: 1, enabled: [manifest.id] }, null, 2)}\n`,
    );
    if (options.path !== undefined) {
      await mkdir(join(workspace, options.path, '..'), { recursive: true });
      await cp(resolve(options.path), join(workspace, options.path));
    }
    /*
     * `--text` is a convenience, not a second kind of input: the host hands a
     * plugin a **file**, so a snippet is written into the temporary workspace
     * and passed as the path it now is. Nothing about the plugin's view of the
     * world changes, which is the point of trying it here.
     */
    const snippet = 'notes/试一试.org';
    if (options.text !== undefined) {
      await mkdir(join(workspace, 'notes'), { recursive: true });
      await writeFile(join(workspace, snippet), options.text);
    }
    const path = options.path ?? (options.text === undefined ? undefined : snippet);
    /*
     * A recording lives **in the workspace** — that is where the application
     * finds it and what it hands over (`F-CI-005`) — so a file given by path is
     * copied to the place the real run keeps one, and the plugin sees the same
     * three fields it would there.
     */
    const recording =
      options.audio === undefined
        ? undefined
        : `journal/attachments/${basename(options.audio)}`;
    if (options.audio !== undefined && recording !== undefined) {
      await mkdir(join(workspace, 'journal/attachments'), { recursive: true });
      await cp(resolve(options.audio), join(workspace, recording));
    }
    const audio =
      recording === undefined
        ? undefined
        : {
            path: recording,
            name: basename(recording),
            absolute: join(workspace, recording),
          };
    /*
     * The import's bytes travel the way the dialog's do: base64 inside the
     * request, with the file's own name for the extension the plugin declared.
     */
    const handed =
      options.importFile === undefined
        ? undefined
        : {
            name: basename(options.importFile),
            bytes: new Uint8Array(await readFile(resolve(options.importFile))),
          };

    console.log(
      `\n给它一个 ${options.trigger} 请求（协议版本 ${PLUGIN_PROTOCOL_VERSION}，30 秒超时）…`,
    );
    let saved: string | null = null;
    /*
     * The request, written down when the author asked for it (`ADR-0248`). It is
     * the object the host is about to hand the plugin, written exactly as the
     * plugin would receive it (one JSON line), because the point is to be able to
     * run **their own program under their own debugger** on the same input:
     *
     * ```bash
     * node --inspect-brk plugin.mjs < request.json
     * ```
     */
    const result = await runPlugin({
      workspace,
      id: manifest.id,
      trigger: options.trigger,
      ...(path === undefined ? {} : { path }),
      ...(audio === undefined ? {} : { audio }),
      ...(handed === undefined ? {} : { importFile: handed }),
      ...(options.saveRequest === undefined
        ? {}
        : {
            onRequest: (request: unknown) => {
              saved = `${JSON.stringify(request)}\n`;
            },
          }),
    });

    if (options.saveRequest !== undefined && saved !== null) {
      const target = resolve(options.saveRequest);
      await writeFile(target, saved);
      console.log(`\n这份请求写到了 ${target}——插件在 stdin 上收到的就是它。`);
      /*
       * The recipe names *this* plugin's own command line, because the point of
       * writing the request down is to run the same program on the same input —
       * with whatever debugger the author has. `--inspect-brk` is Node's flag;
       * for anything else the line is the program and the redirect, and which
       * switch opens a debugger is their runtime's business.
       */
      const program = [manifest.command, ...manifest.args];
      const steppable = program[0] === 'node' || program[0].endsWith('/node');
      const line = [program[0], ...(steppable ? ['--inspect-brk'] : []), ...program.slice(1)];
      console.log(`  单步走的时候，让同一个程序读这份请求：`);
      console.log(`    ${line.join(' ')} < ${target}`);
    }

    if ('error' in result) {
      console.error(`\n没有跑完：${result.error}`);
      return 1;
    }


    console.log(`\n它说：${result.text === '' ? '（什么都没说）' : result.text}`);
    /*
     * The reading, in the application's own words: what it would write, and what
     * it would refuse. This is the half a plugin author cannot see any other way
     * — the application says it in a corner notice or a settings row.
     */
    for (const entry of result.captures) {
      console.log(`  写入时间线：${entry}`);
    }
    for (const file of result.creates) {
      console.log(`  新建文件：${file.path}（${file.text.length} 字）`);
    }
    for (const file of result.writes) {
      console.log(`  修改文件：${file.path}（${file.content.length} 字）`);
    }
    for (const kept of result.kept) {
      console.log(`  读不了（${kept.reason}）：${kept.text}`);
    }
    return 0;
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
};

const options = parseArgs(process.argv.slice(2));
if (options === null) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  process.exitCode = await main(options);
}
