/**
 * What to say about files a view cannot read (`ADR-0188`).
 *
 * Two directories are the application's own: `notes/` and `journal/`. Each has
 * a view over it, and each view reads one shape of file. Anything else in them
 * is text somebody put there — moved in from another program, written before a
 * setting changed, saved by hand — and a view that silently ignores it is
 * hiding a file that exists (`ADR-0002`).
 *
 * The sentence names the files (three at most, then a count) and says what the
 * view does read, because "this file is not a note" is only useful next to
 * "a note is `notes/<name>.org`". It also says the files were not touched: a
 * reader who has just been told their text is invisible needs to know whether
 * anything is at risk.
 */

/** Which folder the files were found in. */
export type UnreadableFolder = 'journal' | 'note';

/** How many names before the sentence switches to a count. */
const NAMES_SHOWN = 3;

/**
 * The sentence to show, or `null` when there is nothing to say.
 *
 * @param folder - Which view is speaking.
 * @param files - Workspace-relative paths it cannot read.
 * @returns One sentence, or `null` when `files` is empty.
 */
export const unreadableSentence = (
  folder: UnreadableFolder,
  files: readonly string[],
): string | null => {
  if (files.length === 0) {
    return null;
  }

  const names = files.slice(0, NAMES_SHOWN).join('、');
  const rest = files.length > NAMES_SHOWN ? `，另外还有 ${files.length - NAMES_SHOWN} 个` : '';
  const what =
    folder === 'journal'
      ? '时间线读的是按日期命名的日记文件（journal/<年份>/<日期>.org）'
      : '笔记是 notes/<名字>.org';

  return `${folder === 'journal' ? '日记目录' : '笔记目录'}里还有 ${files.length} 个文件这里读不了：${names}${rest}。${what}，这些文件没有被读过、也没有被改过。`;
};
