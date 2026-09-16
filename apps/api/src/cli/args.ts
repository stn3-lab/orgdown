/**
 * Arguments for the local command line (`F-CI-004.3`, `F-DP-007`).
 *
 * Parsing is separated from doing, so the shape a script has to satisfy is
 * testable on its own — and so a typo produces a usage message instead of a
 * half-finished capture.
 */

import type { CaptureContext } from '../capture/journal-capture.ts';

/** What the caller asked for. */
export type CliIntent =
  | { readonly kind: 'capture'; readonly request: CaptureRequest }
  | { readonly kind: 'search'; readonly request: SearchRequest }
  | { readonly kind: 'export'; readonly request: ExportRequest }
  | { readonly kind: 'help' }
  | { readonly kind: 'error'; readonly message: string };

/** A search as the command line describes it. */
export interface SearchRequest {
  /** Words, filters, or both — the same query the search box takes. */
  readonly query: string;
  /** Workspace override; `null` to use the environment. */
  readonly workspace: string | null;
  /** Maximum matches; `null` for the engine's own default. */
  readonly limit: number | null;
  /** Whether to answer with JSON instead of lines. */
  readonly asJson: boolean;
}

/** An export as the command line describes it. */
export interface ExportRequest {
  /** A query, or `note:<slug>` for one note. */
  readonly target: string;
  /** `md` or `html`. */
  readonly format: 'md' | 'html';
  /** File to write; `null` prints to standard output instead. */
  readonly out: string | null;
  /** Workspace override; `null` to use the environment. */
  readonly workspace: string | null;
  /** Maximum documents; `null` for the engine's own default. */
  readonly limit: number | null;
}

/** A capture as the command line describes it. */
export interface CaptureRequest {
  /** Text to store; `null` when it has to come from standard input. */
  readonly text: string | null;
  /** Whether to read standard input even if some text was also given. */
  readonly readStdin: boolean;
  /** Workspace override; `null` to use the environment. */
  readonly workspace: string | null;
  /** Whether to answer with JSON instead of a sentence. */
  readonly asJson: boolean;
  /** Context to record beside the capture. */
  readonly context: CaptureContext;
}

/** Flags that take a value. */
const VALUED_FLAGS = ['--workspace', '--from', '--url', '--app', '--window', '--limit'] as const;

type ValuedFlag = (typeof VALUED_FLAGS)[number];

/** The usage text, kept beside the parser it describes. */
export const USAGE = [
  'orgdown — 本地命令行',
  '',
  '用法:',
  '  orgdown capture <文本…>        把一段话记进 Inbox',
  '  orgdown capture --stdin        从标准输入读取（也可以写成 capture -）',
  '',
  '选项:',
  '  --workspace <目录>   工作区目录；默认取环境变量 ORGDOWN_WORKSPACE',
  '  --from <引用>        记下它来自哪一条（orgdown://journal/<id>）',
  '  --url <网址>         这条捕获针对的网址',
  '  --app <标识>         前台应用的稳定标识',
  '  --window <标题>      前台窗口的标题',
  '  --json               以 JSON 输出结果，便于脚本处理',
  '',
  '  orgdown search <查询>          在工作区里查找（与搜索框同一种查询）',
  '    例：orgdown search "tag:work todo:open"',
  '    例：orgdown search "燕麦奶" --limit 5 --json',
  '',
  '选项:',
  '  --workspace <目录>   工作区目录；默认取环境变量 ORGDOWN_WORKSPACE',
  '  --limit <条数>       最多返回几条',
  '  --json               以 JSON 输出结果，便于脚本处理',
  '  --help               显示本说明',
  '',
  '  orgdown export <查询|note:<slug>> [--to md|html] [--out <文件>]',
  '    例：orgdown export "tag:读书" > 读书.md',
  '    例：orgdown export note:interval-repetition --to html --out 间隔重复.html',
  '',
  '选项:',
  '  --workspace <目录>   工作区目录；默认取环境变量 ORGDOWN_WORKSPACE',
  '  --to <md|html>       导出格式；默认 md',
  '  --out <文件>         写入文件；省略则打印到标准输出',
  '  --limit <条数>       查询最多取几条',
  '',
  '退出码:',
  '  capture: 0 已写入，1 写入失败，2 参数或配置不可用',
  '  search:  0 有匹配，1 没有匹配，2 参数或配置不可用',
  '  export:  0 已导出，1 没有可导出的内容，2 参数或配置不可用',
  '',
].join('\n');

/**
 * Parses command-line arguments.
 * @param argv - Arguments after the program name.
 * @returns What to do, a request for help, or why the input was unusable.
 */
export const parseArgs = (argv: readonly string[]): CliIntent => {
  const [command, ...rest] = argv;

  if (command === undefined || command === '--help' || command === '-h' || command === 'help') {
    return { kind: 'help' };
  }

  if (command === 'export') {
    const words: string[] = [];
    const values = new Map<string, string>();

    for (let index = 0; index < rest.length; index += 1) {
      const argument = rest[index] as string;

      if (argument === '--workspace' || argument === '--limit' || argument === '--to' || argument === '--out') {
        const value = rest[index + 1];
        if (value === undefined) {
          return { kind: 'error', message: `${argument} 需要一个值` };
        }
        values.set(argument, value);
        index += 1;
        continue;
      }
      if (argument.startsWith('-')) {
        return { kind: 'error', message: `未知选项：${argument}` };
      }

      words.push(argument);
    }

    const format = values.get('--to') ?? 'md';
    if (format !== 'md' && format !== 'html') {
      return { kind: 'error', message: `--to 只支持 md 或 html，收到：${format}` };
    }

    const rawLimit = values.get('--limit') ?? null;
    const limit = rawLimit === null ? null : Number.parseInt(rawLimit, 10);
    if (limit !== null && (!Number.isInteger(limit) || limit <= 0)) {
      return { kind: 'error', message: `--limit 需要一个正整数，收到：${rawLimit}` };
    }

    return {
      kind: 'export',
      request: {
        target: words.join(' ').trim(),
        format,
        out: values.get('--out') ?? null,
        workspace: values.get('--workspace') ?? null,
        limit,
      },
    };
  }

  if (command !== 'capture' && command !== 'search') {
    return { kind: 'error', message: `未知命令：${command}` };
  }

  if (command === 'search') {
    const words: string[] = [];
    const values = new Map<string, string>();
    let asJson = false;

    for (let index = 0; index < rest.length; index += 1) {
      const argument = rest[index] as string;

      if (argument === '--json') {
        asJson = true;
        continue;
      }
      if (argument === '--workspace' || argument === '--limit') {
        const value = rest[index + 1];
        if (value === undefined) {
          return { kind: 'error', message: `${argument} 需要一个值` };
        }
        values.set(argument, value);
        index += 1;
        continue;
      }
      if (argument.startsWith('-')) {
        return { kind: 'error', message: `未知选项：${argument}` };
      }

      words.push(argument);
    }

    const rawLimit = values.get('--limit') ?? null;
    const limit = rawLimit === null ? null : Number.parseInt(rawLimit, 10);
    if (limit !== null && (!Number.isInteger(limit) || limit <= 0)) {
      return { kind: 'error', message: `--limit 需要一个正整数，收到：${rawLimit}` };
    }

    return {
      kind: 'search',
      request: {
        // Filters carry punctuation and spaces, so the words are joined back
        // into one query rather than treated as separate ones.
        query: words.join(' ').trim(),
        workspace: values.get('--workspace') ?? null,
        limit,
        asJson,
      },
    };
  }

  const words: string[] = [];
  const values = new Map<ValuedFlag, string>();
  let readStdin = false;
  let asJson = false;

  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index] as string;

    if (argument === '--stdin' || argument === '-') {
      readStdin = true;
      continue;
    }
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if ((VALUED_FLAGS as readonly string[]).includes(argument)) {
      const value = rest[index + 1];
      if (value === undefined) {
        return { kind: 'error', message: `${argument} 需要一个值` };
      }
      values.set(argument as ValuedFlag, value);
      index += 1;
      continue;
    }
    if (argument.startsWith('-')) {
      return { kind: 'error', message: `未知选项：${argument}` };
    }

    words.push(argument);
  }

  const text = words.join(' ').trim();

  return {
    kind: 'capture',
    request: {
      text: text === '' ? null : text,
      readStdin,
      workspace: values.get('--workspace') ?? null,
      asJson,
      context: {
        sourceUrl: values.get('--url') ?? null,
        capturedFrom: values.get('--from') ?? null,
        capturedApp: values.get('--app') ?? null,
        capturedWindow: values.get('--window') ?? null,
      },
    },
  };
};
