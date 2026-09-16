/**
 * The TODO keywords a document uses (`F-TPM-001` AC4, `F-TPM-003`).
 *
 * Org has no states built in. A document *declares* them:
 *
 * ```org
 * #+TODO: TODO DOING | DONE
 * ```
 *
 * Everything before the `|` is still work, everything after it is finished, and
 * a word that was never declared is not a keyword at all — which is why this
 * has to be read rather than assumed. A document that says nothing gets Org's
 * own defaults, so an ordinary file behaves the way an ordinary Org file does.
 *
 * Keywords may carry fast-access keys and logging notes — `WAIT(w@/!)` — and
 * only the name before the parenthesis is the keyword, because that is the part
 * that appears in a headline.
 */

/** A document's keywords, split into what is left to do and what is finished. */
export interface TodoKeywordSet {
  /** States that mean "not finished", in the order the document lists them. */
  readonly open: readonly string[];
  /** States that mean "finished", in the order the document lists them. */
  readonly done: readonly string[];
}

/**
 * What a document that declares nothing means.
 *
 * Org's own pair, and the pair OrgDown writes, so an Inbox entry with a
 * `TODO` headline is a task without the user configuring anything.
 */
export const DEFAULT_TODO_KEYWORDS: TodoKeywordSet = { open: ['TODO'], done: ['DONE'] };

/** Org's three spellings for the declaration, all of which mean the same. */
const DECLARATION = /^\s*#\+(?:TODO|SEQ_TODO|TYP_TODO):\s*(.+?)\s*$/i;

/**
 * Reads the keyword name out of a declaration token.
 *
 * `WAIT(w@/!)` declares the keyword `WAIT`; the parenthesis is Org's settings
 * for it, not part of its name.
 *
 * @param token - One whitespace-separated token from the declaration.
 * @returns The keyword name, empty when the token held nothing.
 */
export const keywordNameOf = (token: string): string => token.split('(')[0]?.trim() ?? '';

/**
 * Reads the keywords a document declares.
 *
 * The first declaration wins, which is what Org does: the line is a setting,
 * and a file that repeats it means the same thing twice rather than something
 * new. An empty or unreadable declaration is treated as none, so a half-written
 * line cannot leave the document with no keywords at all.
 *
 * @param text - The document, or any text that might declare keywords.
 * @returns The keywords, or Org's defaults when none were declared.
 */
export const readTodoKeywords = (text: string): TodoKeywordSet => {
  for (const line of text.split('\n')) {
    const match = DECLARATION.exec(line);
    if (match === null) {
      continue;
    }

    const open: string[] = [];
    const done: string[] = [];
    let target = open;

    for (const token of (match[1] ?? '').split(/\s+/)) {
      if (token === '|') {
        target = done;
        continue;
      }
      const name = keywordNameOf(token);
      if (name !== '') {
        target.push(name);
      }
    }

    if (open.length > 0 || done.length > 0) {
      return { open, done };
    }
  }

  return DEFAULT_TODO_KEYWORDS;
};

/**
 * Says which side of the `|` a keyword sits on.
 * @param keywords - The document's keywords.
 * @param keyword - Keyword found in a headline.
 * @returns `'open'`, `'done'`, or `null` when it is not a keyword here.
 */
export const keywordState = (
  keywords: TodoKeywordSet,
  keyword: string,
): 'open' | 'done' | null => {
  if (keywords.open.includes(keyword)) {
    return 'open';
  }
  return keywords.done.includes(keyword) ? 'done' : null;
};

/**
 * The keyword a state is written as, when the document can express it.
 *
 * `'doing'` is a state Org does not name: it is any open keyword after the
 * first, so a document that declares `TODO DOING | DONE` has one, and a
 * document that declares only `TODO | DONE` does not — for that document the
 * answer is `null`, and the caller leaves the task where it is rather than
 * writing a keyword Org would not recognise as one.
 *
 * @param keywords - The document's keywords.
 * @param state - State to write.
 * @returns The keyword, or `null` when this document cannot say that.
 */
export const keywordForState = (
  keywords: TodoKeywordSet,
  state: 'open' | 'doing' | 'done',
): string | null => {
  if (state === 'open') {
    return keywords.open[0] ?? null;
  }
  if (state === 'doing') {
    return keywords.open[1] ?? null;
  }
  return keywords.done[0] ?? null;
};

/**
 * Says which state a headline's keyword means.
 *
 * The first open keyword is "to do" and any later one is "in progress", which
 * is the only reading a linear set supports: Org keeps the order the user
 * wrote, and the order is what says which state comes after which.
 *
 * @param keywords - The document's keywords.
 * @param keyword - Keyword found in a headline.
 * @returns The state, or `null` when the keyword is not one of them.
 */
export const stateOfKeyword = (
  keywords: TodoKeywordSet,
  keyword: string,
): 'open' | 'doing' | 'done' | null => {
  const side = keywordState(keywords, keyword);
  if (side === 'done') {
    return 'done';
  }
  if (side === null) {
    return null;
  }

  return keywords.open.indexOf(keyword) === 0 ? 'open' : 'doing';
};

/**
 * The open keywords a document names after "in progress".
 *
 * The open side of a declaration is a **ladder**, and the order is the meaning
 * Org gives it: the first word is what a task starts as, the second is what it
 * becomes when somebody starts working on it, and any word after that is a state
 * the document invented for work that is **not a next action** — `WAITING`,
 * `SOMEDAY`, a word of the user's own.
 *
 * ```org
 * #+TODO: TODO DOING WAITING | DONE      ; WAITING is parked
 * #+TODO: TODO WAITING | DONE            ; WAITING is this document's
 *                                        ; in-progress state — it said so by
 *                                        ; putting it second
 * ```
 *
 * That second reading is the literal one, and it is worth stating out loud: we
 * cannot know what a word means, only where the document put it. The interface
 * shows the document's own word wherever it shows a state, so a user who meant
 * "waiting" and wrote it second can see why and move it.
 *
 * @param keywords - The document's keywords.
 * @returns The parked keywords, in the order they were declared.
 */
export const parkedKeywords = (keywords: TodoKeywordSet): readonly string[] =>
  keywords.open.slice(2);

/**
 * Whether a keyword names a state that is not a next action.
 * @param keywords - The document's keywords.
 * @param keyword - Keyword found in a headline.
 * @returns `true` when the document declared it after "in progress".
 */
export const isParkedKeyword = (keywords: TodoKeywordSet, keyword: string): boolean =>
  keywords.open.indexOf(keyword) > 1;

/**
 * The declaration a set would be written as.
 *
 * `#+TODO: TODO DOING | DONE` — the spelling the reader accepts, and the one the
 * manual documents. A keyword is written bare: the settings Org allows inside
 * parentheses are per-keyword behaviour this product neither reads nor writes,
 * and inventing one would be a promise about what Emacs does with it.
 *
 * @param keywords - The keywords to write.
 * @returns One line, without its newline.
 */
export const formatTodoKeywords = (keywords: TodoKeywordSet): string =>
  `#+TODO: ${[...keywords.open, '|', ...keywords.done].join(' ')}`;

/** A keyword name that can be written: no spaces, no parentheses, not empty. */
const IS_KEYWORD_NAME = /^[^\s()|]+$/u;

/**
 * Whether a set can be declared at all.
 *
 * A document with no open keywords has no tasks in it, and one with a keyword
 * written as two words would be read back as two keywords — so an impossible set
 * is refused here rather than written and discovered later.
 *
 * @param keywords - Candidate set.
 * @returns `true` when every keyword is a name and at least one is open.
 */
export const isTodoKeywordSet = (keywords: TodoKeywordSet): boolean =>
  keywords.open.length > 0 &&
  [...keywords.open, ...keywords.done].every(
    (keyword) => IS_KEYWORD_NAME.test(keyword) && keywordNameOf(keyword) === keyword,
  ) &&
  new Set([...keywords.open, ...keywords.done]).size ===
    keywords.open.length + keywords.done.length;

/**
 * Writes a document's keyword declaration (`F-TPM-001`).
 *
 * The line is **replaced where it is**, whichever of Org's three spellings it
 * used, because moving it would move the words around somebody's file for no
 * reason. A document that declared nothing gets one at the top, above a
 * `#+TITLE:` and above any heading — where Org writes settings.
 *
 * Keywords already used in the file are **not** rewritten: this edits the
 * declaration, and a keyword that is no longer declared is a heading Emacs stops
 * counting. That is the user's call to make, and the interface says so before
 * writing.
 *
 * @param content - Whole document.
 * @param keywords - The set to declare.
 * @returns The new content, unchanged when the set cannot be declared.
 */
export const setTodoKeywords = (content: string, keywords: TodoKeywordSet): string => {
  if (!isTodoKeywordSet(keywords)) {
    return content;
  }

  const lines = content.split('\n');
  const declaration = lines.findIndex((line) =>
    /^\s*#\+(?:TODO|SEQ_TODO|TYP_TODO):/i.test(line),
  );
  /* The names without their `#+TODO:` prefix, so a spelling already there stays. */
  const names = formatTodoKeywords(keywords).replace(/^#\+TODO: /u, '');

  if (declaration !== -1) {
    /*
     * The spelling stays: `#+SEQ_TODO:` and `#+TYP_TODO:` mean the same thing to
     * Org, and rewriting the word would be this product editing somebody's file
     * to say what it already said.
     */
    const spelling = /^\s*#\+(?:TODO|SEQ_TODO|TYP_TODO):/i.exec(lines[declaration] as string)?.[0];
    lines[declaration] = `${spelling ?? '#+TODO:'} ${names}`;
    return lines.join('\n');
  }

  /*
   * In the header, after the last `#+` keyword already there — which is where Org
   * writes one, and where a reader looks for it. A document with no header gets
   * it above the first heading, because a setting belongs in front of the
   * content it is about.
   */
  let header = 0;
  for (const [index, line] of lines.entries()) {
    if (/^\s*#\+/u.test(line)) {
      header = index + 1;
      continue;
    }
    if (line.trim() === '' && index <= header) {
      continue;
    }
    break;
  }
  lines.splice(header, 0, `#+TODO: ${names}`);
  return lines.join('\n');
};
