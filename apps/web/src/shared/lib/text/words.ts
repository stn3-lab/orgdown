/**
 * The words in a piece of writing, as far as this application can tell.
 *
 * Two callers need this and they need it to mean the same thing: the chat
 * reduces a question to search terms (`shared/lib/text/search-terms.ts`),
 * and the emerging-theme rules count which words the recent writing keeps
 * returning to (`features/emerging-themes/model/emerging.ts`). A second
 * tokenizer would let one of them recognise a word the other does not.
 *
 * It is **crude on purpose**, and the honesty matters more than the quality:
 *
 * * a language with spaces gives whole words, so a stop word is dropped as a
 *   word (`interval` is not mangled by removing `in`);
 * * a language without spaces writes the filler *inside* the token, so there the
 *   filler is removed by substring and what remains is cut into two-character
 *   pieces — which is what a Chinese sentence is actually made of, and the
 *   closest thing to a word that can be had without shipping a segmenter.
 *
 * Pieces are non-overlapping and in order, so 「复盘怎么安排」 yields 「复盘安排」
 * (the run with the filler taken out) followed by 「复盘」「安排」. The whole run comes
 * first because for a *question* it is the most specific thing to search for; for
 * a document it survives only while it is short enough to be a phrase somebody
 * would write again. There is no stemming and no dictionary: a caller that needs
 * to be right about a word has to ask a reader, which is exactly what the agent
 * step in `F-IA-005` US2 is for.
 */

/** Words that ask, connect or point, in the two languages the product speaks. */
export const STOP_WORDS: readonly string[] = [
  // Chinese: interrogatives, fillers and pronouns.
  '什么',
  '怎么',
  '怎样',
  '为什么',
  '如何',
  '哪些',
  '哪个',
  '哪几',
  '多少',
  '哪里',
  '何时',
  '是不是',
  '有没有',
  '我记得',
  '帮我',
  '请帮',
  '记得',
  '关于',
  '时候',
  '一下',
  '这个',
  '那个',
  '这些',
  '那些',
  '我们',
  '你们',
  '他们',
  '我',
  '你',
  '他',
  '她',
  '它',
  '的',
  '了',
  '吗',
  '呢',
  '是',
  '在',
  '有',
  '和',
  '与',
  '或',
  '把',
  '被',
  '给',
  '请',
  '能',
  '可以',
  '应该',
  '想',
  '要',
  // English: the same job, same idea.
  'what',
  'how',
  'why',
  'when',
  'where',
  'which',
  'who',
  'whose',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'do',
  'does',
  'did',
  'and',
  'or',
  'of',
  'to',
  'for',
  'in',
  'on',
  'at',
  'by',
  'with',
  'about',
  'the',
  'a',
  'an',
  'my',
  'your',
  'our',
  'their',
  'me',
  'you',
  'we',
  'they',
  'it',
  'this',
  'that',
  'these',
  'those',
  'can',
  'could',
  'should',
  'would',
  'please',
];

/** Longest a word may be before it stops being a word. */
export const MAX_WORD_LENGTH = 12;

/**
 * The parts of a document that are *writing*, with its markup taken out.
 *
 * Word counting over raw Org counts things nobody wrote: a link's target
 * (`orgdown://note/间隔重复` would make every note named 间隔重复 a "theme"),
 * a property drawer's keys (`:PROPERTIES:`, `:CUSTOM_ID:` — the same four words
 * in every entry), a keyword line, a planning line, a timestamp's weekday. A
 * reader skips all of it, and so does this.
 *
 * What is kept: an inline link's *label*, because that is the word the user
 * chose to write; a heading's text; a list item's text; prose.
 *
 * @param text - A document's text, as the file holds it.
 * @returns The same writing, with the markup replaced by spaces.
 */
export const proseOf = (text: string): string =>
  text
    .split('\n')
    .filter(
      (line) =>
        !/^\s*:[\w-]+:/u.test(line) && // property drawer keys and `:END:`
        !/^\s*#\+/u.test(line) && // keywords, blocks' begin/end lines
        !/^\s*(?:SCHEDULED|DEADLINE|CLOSED):/iu.test(line),
    )
    .join('\n')
    .replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/gu, '$1') // [[target][label]] → the label
    .replace(/\[\[[^\]]*\]\]/gu, ' ') // [[target]] → nothing
    .replace(/<[^<>]*>/gu, ' ') // timestamps, active and inactive alike
    .replace(/\bhttps?:\/\/\S+/gu, ' '); // bare URLs

/**
 * Punctuation, Org's own markup, and the dashes: everything that separates
 * words rather than being part of one.
 *
 * `#` and `*` are here because they are how a tag and an emphasis are written —
 * `#读书` and `*bold*` are the words 读书 and bold with markup around them — and
 * the dashes because prose uses them the way it uses a comma. What is
 * deliberately *not* here: `+` and `_`, which inside a word are part of it
 * (`C++`, `project_name`).
 */
const PUNCTUATION =
  /[?？!！。.，,、;；:：…~～"'“”‘’「」『』〔〕()（）【】[\]{}｛｝《》〈〉/\\|#*=—–‑-]+/gu;

/** One character of a script that does not put spaces between words. */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** The stop words that are written without spaces, so they appear inside a token. */
const CJK_STOP_WORDS: readonly string[] = STOP_WORDS.filter((word) => CJK.test(word)).sort(
  (left, right) => right.length - left.length,
);

/** The stop words that are whole words. */
const WORD_STOP_WORDS = new Set(STOP_WORDS.filter((word) => !CJK.test(word)));

/**
 * Whether a piece of text is worth keeping as a word.
 *
 * @param term - Candidate.
 * @returns `true` when it could name something.
 */
export const isUsefulWord = (term: string): boolean =>
  term.length > 1 && term.length <= MAX_WORD_LENGTH && !/^\d+$/u.test(term);

/**
 * Splits a run of unspaced characters into two-character pieces.
 *
 * @param run - A run of characters with no spaces in it.
 * @returns The pieces, in order.
 */
const piecesOf = (run: string): readonly string[] => {
  if (run.length <= 2) {
    return run.length === 2 ? [run] : [];
  }

  const pieces: string[] = [];
  for (let index = 0; index + 2 <= run.length; index += 2) {
    pieces.push(run.slice(index, index + 2));
  }
  return pieces;
};

/**
 * Every word a piece of writing contains, once each.
 *
 * @param text - Prose, which may be a question or a note.
 * @returns The words worth keeping, in first-seen order.
 */
export const wordsIn = (text: string): readonly string[] => {
  const withoutPunctuation = text.replace(PUNCTUATION, ' ').replace(/\s+/gu, ' ').trim();
  if (withoutPunctuation === '') {
    return [];
  }

  const words: string[] = [];
  const add = (word: string): void => {
    const cleaned = word.trim();
    if (isUsefulWord(cleaned) && !words.includes(cleaned)) {
      words.push(cleaned);
    }
  };

  for (const token of withoutPunctuation.split(' ')) {
    if (!CJK.test(token)) {
      if (WORD_STOP_WORDS.has(token.toLowerCase()) || !isUsefulWord(token)) {
        continue;
      }
      add(token);
      continue;
    }

    let rest = token;
    for (const word of CJK_STOP_WORDS) {
      rest = rest.replaceAll(word, ' ');
    }
    const cleaned = rest.replace(/\s+/gu, '').trim();
    if (cleaned === '') {
      continue;
    }
    // The run itself first, then its pieces: 「复盘安排」 before 「复盘」「安排」.
    add(cleaned);
    for (const piece of piecesOf(cleaned)) {
      add(piece);
    }
  }

  return words;
};
