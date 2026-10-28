/**
 * The demo workspace that ships with the app (`docs/guides/dev-datasets.md`).
 *
 * Its files are **real Org files**, committed under
 * `packages/orgdown-fixtures/workspaces/demo/`, and
 * they are loaded here as text rather than written as a fixture object: a
 * dataset that is not a workspace on disk drifts away from the one the app
 * actually reads. Being ordinary files also means the dataset can be opened in
 * Emacs to see whether it is any good.
 */

import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { relativizeDemoDates } from './relative-dates';

/** The files of one dataset, ready to be written into a carrier. */
export interface WorkspaceDataset {
  /** Short name, used for the database and for the banner. */
  readonly name: string;
  /** Workspace-relative path and contents, in a stable order. */
  readonly files: readonly { readonly path: string; readonly text: string }[];
}

/*
 * `?raw` because every file is text — entries, notes and configuration alike —
 * and `eager` because a dataset is small and a lazy loader would only add a
 * state the caller has to wait for.
 *
 * The workspace lives in `packages/orgdown-fixtures` rather than beside this
 * file because it is not only this application's: the same folder is what the
 * VS Code extension opens to be looked at in a realistic workspace, and one copy
 * that both shapes read is the point (`docs/architecture/ADRs/0031-*`).
 */
const FILES = import.meta.glob('../../../../../packages/orgdown-fixtures/workspaces/demo/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** What the glob prefixes every key with; the workspace sees the rest. */
const DATASET_ROOT = '../../../../../packages/orgdown-fixtures/workspaces/demo/';

/**
 * The dataset a development server can be started with.
 *
 * `VITE_WORKSPACE_SEED=demo pnpm dev` boots the app against a copy of this, so
 * a session can be poked at without touching the workspace in the browser or the
 * folder the user granted.
 */
export const DEMO_DATASET: WorkspaceDataset = {
  name: 'demo',
  files: Object.entries(FILES)
    .map(([path, text]) => ({ path: path.replace(DATASET_ROOT, ''), text }))
    .sort((left, right) => left.path.localeCompare(right.path)),
};

/*
 * The corpus, as a workspace you can open (`ADR-0031`).
 *
 * The corpus is the other layer: hundreds of fragments written to be awkward,
 * whose job is to be the case that breaks a parser. It is **not** folded into the
 * demo, and the reason is the one the fixture package already gives — the demo's
 * job is to look like a week somebody actually had, and a week somebody actually
 * had does not contain a headline with no space after the stars. One set doing
 * both jobs would be too tidy to catch anything and too strange to look like
 * anything.
 *
 * What the corpus does deserve is somewhere to be *looked at*. A test can say the
 * highlighter survived a fragment; only a person can say whether it read well. So
 * it gets a dataset of its own: every case is a note, flattened because a note is
 * a file in `notes/` and not a tree (`packages/orgdown-core/src/notes/paths.ts`),
 * plus one journal entry saying what this workspace is and how to walk it.
 */
const CORPUS_FILES = import.meta.glob(
  '../../../../../packages/orgdown-fixtures/corpus/**/*.org',
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

/** What the corpus glob prefixes every key with. */
const CORPUS_ROOT = '../../../../../packages/orgdown-fixtures/corpus/';

/** Every case, sorted the way the port wrote them. */
const corpusPaths = Object.keys(CORPUS_FILES)
  .map((path) => path.slice(CORPUS_ROOT.length))
  .sort((left, right) => left.localeCompare(right));

/**
 * The one entry in this dataset's journal, which says what the workspace is.
 *
 * Written here rather than added to `corpus/` because the corpus is *ported*:
 * `scripts/port-fixtures.mjs` is the only thing that writes there, and a file
 * this repository invented would be thrown away by the next port.
 */
const CORPUS_INDEX_ENTRY = [
  '#+TITLE: 2026-09-14',
  '',
  '* 2026-09-14 Monday',
  '** 09:00 语法语料：这一份工作区是给编辑器看的',
  '  :PROPERTIES:',
  '  :ID: corpus-index',
  '  :CREATED: 2026-09-14T01:00:00.000Z',
  '  :UPDATED: 2026-09-14T01:00:00.000Z',
  '  :END:',
  `  ${corpusPaths.length} 个用例，每一个都是故意难看的写法：星星后面没有空格的标题、没有闭合的 LaTeX、`,
  '  没有 :END: 的抽屉、单元格里套着表格。它们不是"示例文稿"，是解析器的边界。',
  '  打开「文稿」逐个看：F 开头按功能分（F01 标题、F02 列表、F04 块、F11 时间戳…），',
  '  IT01 是一整篇多语言文档，IT02 是坏语法 —— 那一组故意没有正确答案。',
  '',
  '  先看这三份就够了：',
  '  - [[orgdown://note/IT01-multilingual-fixture-01-whole-file][一整篇多语言文档]]',
  '  - [[orgdown://note/S01-top-level-structure-01-comprehensive-structure-test-with-transitions-and-edge-cases][顶层结构]]',
  '  - [[orgdown://note/IT02-malformed-syntax-01-whole-file][坏语法]]',
  '',
].join('\n');

/**
 * Every corpus case as a note, plus the entry that explains the workspace.
 *
 * `VITE_WORKSPACE_SEED=corpus pnpm dev` — or `pnpm dev:corpus` — opens it.
 */
export const CORPUS_DATASET: WorkspaceDataset = {
  name: 'corpus',
  files: [
    ...corpusPaths.map((path) => ({
      // Flattened: `F01-headlines/01-headlines.org` becomes one note's file name.
      path: `notes/${path.replace('/', '-')}`,
      text: CORPUS_FILES[`${CORPUS_ROOT}${path}`] as string,
    })),
    { path: 'journal/2026/2026-09-14.org', text: CORPUS_INDEX_ENTRY },
  ],
};

/**
 * Nothing at all.
 *
 * The two datasets above are workspaces somebody has written in; this one is the
 * state a person meets on the first visit, and it existed only as "delete the
 * carrier and start again" until it was measured (`F5`, `ADR-0181`). A workspace
 * of zero files is not an empty dataset object in the usual sense — there is
 * nothing to seed — but the seed marker is written either way, so the strip says
 * which workspace is on screen and the reset button has something to reset.
 */
export const EMPTY_DATASET: WorkspaceDataset = {
  name: 'empty',
  files: [],
};

/** Every dataset a development server can be started with, by name. */
export const DATASETS: Readonly<Record<string, WorkspaceDataset>> = {
  demo: DEMO_DATASET,
  corpus: CORPUS_DATASET,
  empty: EMPTY_DATASET,
};

/**
 * The dataset a seed name asks for.
 *
 * An unknown name falls back to the demo rather than refusing to start: the
 * variable is typed by hand, and a typo that opened an empty workspace would look
 * like a broken application rather than like a typo.
 *
 * The demo's dates are moved so its newest day is today
 * (`relative-dates.ts`). The corpus keeps the dates it was written with: it is
 * a parser's casebook, not a week somebody had.
 *
 * @param name - The value of `VITE_WORKSPACE_SEED`.
 * @param today - Local day the demo should end on; tests pass a fixed one.
 * @returns The dataset to seed.
 */
export const datasetFor = (
  name: string,
  today: string = toLocalDay(new Date()),
): WorkspaceDataset => {
  const dataset = DATASETS[name] ?? DEMO_DATASET;
  return dataset.name === 'demo' ? relativizeDemoDates(dataset, today) : dataset;
};
