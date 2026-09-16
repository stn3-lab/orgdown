/**
 * Embedding one document in another (`F-OE-006` US5).
 *
 * Org's own answer, and the reason this is not a new syntax: `#+INCLUDE:` names
 * a file, optionally a part of it, and a reader sees that text in place. The
 * product story (`F-OE-006` US5) asks for exactly this — another note's block,
 * kept in step with its source — and the way to keep it in step is to **not copy
 * it**: the directive is resolved when the document is read, so editing the
 * source changes every place that includes it, and the including file holds one
 * line instead of a stale copy (`ADR-0002`: the text is the truth, and this is
 * one text read twice).
 *
 * What lives here is the **pure** half: which lines are directives, what part of
 * a file each one asks for, and how a nested set of them is resolved through a
 * reader the caller supplies. Reading files is the caller's job — this package
 * has no IO (`ADR-0002` §3: storage is reached through a port, never called
 * directly), and a caller that passes a map can test every rule without a disk.
 *
 * Four guards, all of them about somebody else's file rather than about ours:
 *
 * * **inside the workspace** — an absolute path, a `..` segment or a backslash
 *   is refused, the same rule the share route and the plugin paths follow;
 * * **no cycles** — a file that includes itself, directly or through others, is
 *   refused at the point it would repeat;
 * * **a depth limit** — nesting is a convenience, not a language;
 * * **a missing or unreadable file is said, not silently dropped** — the reader
 *   shows the directive and why it did not expand, because a silently empty
 *   include is a document that lies about what it is made of.
 */

import { parseOrgDocument } from './document.ts';
import { parseFootnoteDefinition } from './footnotes.ts';
import { mediaKindOf } from '../journal/attachments.ts';
import { isVerbatimBlock } from './structure.ts';
import { parseNoteFile } from '../notes/file.ts';

/**
 * What one kind of byte file is called in a refusal (`ADR-0208`).
 *
 * The sentence names what the file *is* rather than what its extension is, so a
 * reader who wrote `#+INCLUDE:` out of habit can tell what they did.
 */
const MEDIA_DESCRIPTION: Readonly<Record<string, string>> = {
  image: '是一张图片',
  audio: '是一段录音',
  video: '是一段视频',
  pdf: '是一份 PDF',
};

/** One `#+INCLUDE:` line, as Org writes it. */
export interface IncludeDirective {
  /** The file as written: a workspace-relative path. */
  readonly file: string;
  /**
   * A subtree to take, from `"file::* Title"`, or `null` for the whole file.
   *
   * The star is kept in the pointer because that is how Org spells "this
   * headline, whatever level it is" — an include that named a level would break
   * the moment somebody re-indented their document.
   */
  readonly pointer: string | null;
  /**
   * A line range from `:lines`, or `null`.
   *
   * The numbers are **lines of the file as written**, and the range is
   * **half-open**: `:lines "12-20"` keeps lines 12 through 19. That is not a
   * choice — it is what Org does, measured against Emacs 31.1 (`ox.el` narrows a
   * region from the start of line 12 to the start of line 20), and a quotation
   * that quietly takes one line too many is the kind of difference nobody
   * notices until they compare the two documents.
   *
   * `to` is `null` for the open forms Org accepts: `:lines "7"` and
   * `:lines "7-"` both mean "from line 7 to the end", and `:lines "-7"` means
   * "from the start to line 6", which is why `from` is `1` there.
   */
  readonly lines: { readonly from: number; readonly to: number | null } | null;
  /** Whether the headline itself is left out (`:only-contents t`). */
  readonly onlyContents: boolean;
  /**
   * `:minlevel N`, or `null` to use the level the include sits at.
   *
   * Org shifts every headline so the *smallest* level in the included text
   * becomes this number; without it, the number is the child level of the
   * headline the `#+INCLUDE:` is written under.
   */
  readonly minlevel: number | null;
  /**
   * Why this directive will not be expanded, when the reason is a parameter.
   *
   * Refusing loudly is the only honest option for the parameters Org has and
   * this application does not implement — `:env`, `:block`, `:coding`,
   * `:args` — because rendering the file as if they were not written would put a
   * different document on the screen than the one Emacs draws. It is also what
   * happens to spellings Org does **not** read as line ranges: measured on
   * Emacs 31.1 (Org 9.8.7), `:lines "7"` and an unquoted `:lines 7-9` both leave
   * `:lines` unset and turn the value into a *block name*, so the directive
   * expands to the whole file inside `#+BEGIN_7`. There is no rule there to
   * copy, and guessing "they meant line 7" would be this application inventing
   * an Org.
   *
   * For `:env` the measurement is worth keeping too:
   * measured on Emacs 31.1, `#+INCLUDE: "f" :env example` produces
   * `#+BEGIN_nil` — a block whose name is `nil`.
   *
   * Each entry is a clause a reader can act on; {@link resolveInclude} joins
   * them into one sentence.
   */
  readonly refusals: readonly string[];
}

/** The `#+INCLUDE:` keyword, with everything after it. */
const INCLUDE_LINE = /^[ \t]*#\+INCLUDE:[ \t]*(.*)$/iu;

/**
 * `:lines "12-20"`, `:lines "7-"`, `:lines "-7"` — the forms Org reads.
 *
 * Org's own regexp requires the quotes **and** the dash; each half may be empty,
 * and an empty half means "from the beginning" or "to the end". A spelling
 * outside those forms is refused rather than guessed at ({@link IncludeDirective}
 * `refusals`).
 */
const LINES_KEYWORD = /:lines[ \t]+"(\d*)-(\d*)"/iu;

/** Any mention of `:lines`, so a spelling Org would not read can be named. */
const LINES_MENTIONED = /:lines[ \t]+("[^"]*"|\S+)/iu;

/** `:only-contents t`, which Org also accepts as `yes`. */
const ONLY_CONTENTS_KEYWORD = /:only-contents[ \t]+(t|yes|true)/iu;

/** `:minlevel 2` — the level the included text's smallest headline becomes. */
const MINLEVEL_KEYWORD = /:minlevel[ \t]+(\d+)/iu;

/**
 * Parameters Org has and this application does not implement (`ADR-0190`).
 *
 * They are detected only so the directive can say which one stopped it. `:env`
 * and a block name change the *shape* of what is spliced in, and Org's own
 * output for `:env` in the measured version is a block called `nil`; the other
 * two are about how the file is read (`:coding`) and how a source block is
 * labelled (`:args`), which this application does not do at all.
 */
const UNSUPPORTED_KEYWORDS = [
  { pattern: /:env\b/iu, clause: ':env 还没有实现' },
  { pattern: /:block\b/iu, clause: ':block 还没有实现' },
  { pattern: /:coding\b/iu, clause: ':coding 还没有实现' },
  { pattern: /:args\b/iu, clause: ':args 还没有实现' },
] as const;

/**
 * Reads one line as an include directive.
 *
 * @param line - One line of a document.
 * @returns The directive, or `null` when the line is not one.
 */
export const readInclude = (line: string): IncludeDirective | null => {
  const match = INCLUDE_LINE.exec(line);
  if (match === null) {
    return null;
  }

  const rest = match[1] ?? '';
  /*
   * The file comes first and is quoted, as Org requires — and it may carry the
   * subtree pointer inside the quotes (`"notes/x.org::* 线索"`). A bare name is
   * accepted too: it costs nothing to be kind about the one thing Org's own
   * manual writes in quotes, and a path with spaces still has to be quoted.
   */
  const quoted = /^"([^"]*)"/u.exec(rest);
  const bare = quoted === null ? /^(\S+)/u.exec(rest) : null;
  const argument = quoted?.[1] ?? bare?.[1] ?? '';
  if (argument === '') {
    return null;
  }

  const pointerAt = argument.indexOf('::');
  const file = (pointerAt === -1 ? argument : argument.slice(0, pointerAt)).trim();
  const pointer = pointerAt === -1 ? null : argument.slice(pointerAt + 2).trim();
  if (file === '') {
    return null;
  }

  const lines = LINES_KEYWORD.exec(rest);
  /*
   * An empty half is not "the same line": Org's `:lines "7"` and `:lines "7-"`
   * both end at the end of the file, and `:lines "-7"` starts at the top. Only a
   * written number bounds a side, which is why both sides are parsed as
   * possibly-absent rather than defaulted to each other.
   */
  const from = lines === null || lines[1] === '' ? 1 : Number.parseInt(lines[1] as string, 10);
  const to = lines === null || lines[2] === '' ? null : Number.parseInt(lines[2] as string, 10);
  const minlevel = MINLEVEL_KEYWORD.exec(rest);
  /*
   * A `:lines` this application will not read is named rather than guessed at:
   * Org does not read these spellings either, and what it does instead (turning
   * the value into a block name) is not a rule worth copying.
   */
  const misreadLines =
    lines === null && LINES_MENTIONED.test(rest)
      ? `:lines ${(LINES_MENTIONED.exec(rest)?.[1] ?? '').trim()} 这个写法 Org 不认：它只读带引号又有短横的 :lines "起-止"（起或止可以留空），写 :lines "7-" 才是「从第 7 行到末尾」`
      : null;

  return {
    file,
    pointer: pointer === null || pointer === '' ? null : pointer,
    lines: lines === null ? null : { from, to },
    onlyContents: ONLY_CONTENTS_KEYWORD.test(rest),
    minlevel: minlevel === null ? null : Number.parseInt(minlevel[1] as string, 10),
    refusals: [
      ...UNSUPPORTED_KEYWORDS.filter((keyword) => keyword.pattern.test(rest)).map(
        (keyword) => keyword.clause,
      ),
      ...(misreadLines === null ? [] : [misreadLines]),
    ],
  };
};

/** One stretch of a document: its own text, or somebody else's. */
export interface TextPart {
  readonly kind: 'text';
  readonly text: string;
}

/** Text that came from another file. */
export interface IncludedPart {
  readonly kind: 'include';
  /** The file as the directive wrote it. */
  readonly source: string;
  /** What to show (and, in an export, what to write). */
  readonly text: string;
  /** Why it is not there, or `null` when it is. */
  readonly failure: string | null;
}

/** A document, split where somebody else's text was pulled in. */
export type DocumentPart = TextPart | IncludedPart;

/**
 * One piece of a document as it was written: a run of its own lines, or one
 * `#+INCLUDE:` line.
 *
 * {@link DocumentPart} is a document *after* somebody read the files an include
 * named; this is the same document *before* anything was read. Surfaces that
 * cannot wait for a read — or that draw a passage in a frame of its own and so
 * want the split without wanting the text — need that half, and they need it
 * from here rather than from a second regex in the interface: "which line is a
 * directive" is one rule, and the interface that reimplements it is the one that
 * forgets the guard.
 */
export type DocumentSlice =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'include';
      /** What the line asked for. */
      readonly directive: IncludeDirective;
      /** The line as the user wrote it. */
      readonly written: string;
      /**
       * The level an include without `:minlevel` shifts to (`ADR-0190`).
       *
       * Org's rule, measured: an include written under a headline brings the
       * other file in at **that headline's child level**, so a section that
       * includes a whole note does not have the note's headings jump out at the
       * level of its own title. At the top of a document the level is 1, which
       * is why the parameter is usually invisible.
       */
      readonly inducedLevel: number;
    };

/** One headline's position, as much of it as the level rule needs. */
interface HeadlineAt {
  readonly line: number;
  readonly level: number;
}

/**
 * The level an include on this line brings its file in at (`ADR-0190`).
 *
 * Org's rule, from `ox.el` and measured on Emacs 31.1: the file's smallest
 * headline is made to sit at the **child level of the headline the directive is
 * written under**, so a section that quotes a whole note does not have the
 * note's headings appear at the section's own level. At the top of a document
 * the level is 1 — which is why the rule is invisible until somebody quotes a
 * file from inside a section.
 *
 * @param headings - The document's headlines, in order.
 * @param line - Zero-based line the directive is on.
 * @returns The level to shift to.
 */
const levelUnder = (headings: readonly HeadlineAt[], line: number): number => {
  const above = headings.filter((heading) => heading.line < line).at(-1);
  return above === undefined ? 1 : above.level + 1;
};

/**
 * The level an include on one line of a document shifts to.
 *
 * The same answer {@link splitDocument} puts on a slice, for a caller that has
 * the text and a position rather than the slices — the editor's widget, which
 * draws one line's passage without drawing the document around it. Exported so
 * the two cannot disagree about a level.
 *
 * @param content - The document.
 * @param line - Zero-based line of the directive.
 * @returns The level to shift to.
 */
export const inducedIncludeLevel = (content: string, line: number): number =>
  levelUnder(parseOrgDocument(content).headings, line);

/**
 * Splits a document at its `#+INCLUDE:` lines.
 *
 * The runs between directives keep their own lines joined, so a caller can draw
 * each run with the ordinary text renderer and each directive with whatever it
 * does for somebody else's file. Position is preserved by construction: a
 * surface that needs to know which line of the *document* a line of a run came
 * from counts the newlines of the slices before it.
 *
 * @param content - The document, as written.
 * @returns The slices, in document order.
 */
export const splitDocument = (content: string): readonly DocumentSlice[] => {
  const slices: DocumentSlice[] = [];
  let pending: string[] = [];
  /*
   * Where each include sits, from the same parse a reader would use: the level
   * of the last headline above it. `null` means the top of the document, whose
   * child level is 1.
   */
  const headings = parseOrgDocument(content).headings;
  let line = 0;
  /**
   * The verbatim block being read, if any (`ADR-0207`).
   *
   * A directive inside one of these is that block's contents: Org's expander
   * asks whether the line is a *keyword* and inside a source, example, export or
   * verse block it is not (measured). A directive inside a quote or a drawer is
   * expanded, so this is the four names and nothing else.
   */
  let verbatim: string | null = null;

  /** Closes the run of the document's own lines before a directive. */
  const flush = (): void => {
    if (pending.length > 0) {
      slices.push({ kind: 'text', text: pending.join('\n') });
      pending = [];
    }
  };

  for (const text of content.split('\n')) {
    /*
     * Inside a verbatim block every line is text, the directive-looking ones
     * included; the block closes at its own `#+END_`, or at the end of the
     * document when it was never closed (the same reading `documentBlocks` has).
     */
    if (verbatim !== null) {
      pending.push(text);
      if (new RegExp(`^\\s*#\\+END_${verbatim}\\b`, 'iu').test(text)) {
        verbatim = null;
      }
      line += 1;
      continue;
    }
    const opening = /^\s*#\+BEGIN_([A-Za-z0-9_-]+)\b/iu.exec(text);
    if (opening !== null && isVerbatimBlock(opening[1] as string)) {
      verbatim = (opening[1] as string).toUpperCase();
      pending.push(text);
      line += 1;
      continue;
    }

    const directive = readInclude(text);
    if (directive === null) {
      pending.push(text);
      line += 1;
      continue;
    }
    flush();
    slices.push({
      kind: 'include',
      directive,
      written: text,
      inducedLevel: levelUnder(headings, line),
    });
    line += 1;
  }

  flush();
  return slices;
};

/** What a document is once its includes are resolved. */
export interface IncludeResolution {
  /**
   * The parts in order, so a reader can draw another file's text as a region of
   * its own — a framed, read-only stretch with its source named — rather than as
   * lines of the document the user is editing. That distinction is not
   * decoration: a checkbox inside an include belongs to the *other* file, and a
   * surface that let it be toggled here would edit something the reader is not
   * looking at.
   */
  readonly parts: readonly DocumentPart[];
  /**
   * The whole document with every include expanded — what an export writes.
   *
   * A directive that could not be expanded is left **as written**: the file then
   * says what it means and can be fixed, where dropping it would silently change
   * the document.
   */
  readonly text: string;
}

/** How deep includes may nest before it stops being a convenience. */
export const INCLUDE_DEPTH_LIMIT = 4;

/**
 * Whether an include target may be read at all.
 *
 * The same rule every other path in this product follows: a workspace-relative
 * path, no climbing out, no backslashes. A document that could `#+INCLUDE:` an
 * absolute path would be a document that reads the machine it is opened on.
 *
 * @param path - The path as the directive wrote it.
 * @returns `true` when it is a workspace path.
 */
export const isWorkspaceIncludePath = (path: string): boolean =>
  path !== '' &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  !path.includes('\0') &&
  path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

/**
 * The body of an included file.
 *
 * A **note** carries a header (`#+TITLE:`, `#+STATUS:`, `#+AUDIENCE:`) that
 * belongs to the file, not to the passage somebody is quoting: splicing those
 * lines into the middle of another document would put keywords where a reader
 * expects prose. Anything that is not a note is included as it stands.
 *
 * @param path - The path as the directive wrote it.
 * @param text - The file's contents.
 * @returns What an include should splice in.
 */
export const includeBodyOf = (path: string, text: string): string => {
  if (!path.toLowerCase().endsWith('.org')) {
    return text;
  }
  /*
   * A note's body is the notes module's answer, and using it here is not a
   * shortcut: this used to be a second scan that dropped **any** leading `#+`
   * line, and so threw away a directive that was the first line of somebody's
   * body (`#+INCLUDE:` is content, and so is a `#+NAME:` at the top of a file)
   * — a quoted passage that was silently one line shorter than the note. The
   * title and the preamble keywords (`#+STATUS:` and friends) still belong to
   * the file rather than to the quotation.
   */
  const note = parseNoteFile(path, text);
  if (note !== null) {
    return note.body;
  }
  /*
   * Anything else that is Org — a journal bucket, say — keeps its leading
   * keywords out of the quotation: `#+TITLE: 2026-09-14` is that file's name,
   * not a sentence, and it has no body of its own to ask the notes module for.
   */
  const document = parseOrgDocument(text);
  const { lines } = document;
  let start = 0;
  while (start < lines.length) {
    const line = lines[start] ?? '';
    if (line.trim() === '' || /^#\+[A-Za-z_]+:/u.test(line.trim())) {
      start += 1;
      continue;
    }
    break;
  }
  return lines.slice(start).join('\n');
};

/** One headline line: its stars, then the text. */
const HEADLINE_LINE = /^(\*+)(\s.*)$/;

/** The whitespace in front of a directive line, as the author wrote it. */
const indentationOf = (written: string): string => /^[\t ]*/u.exec(written)?.[0] ?? '';

/**
 * Org's indentation rule for an included passage (`ox.el`'s `ind`, measured).
 *
 * A passage keeps the indentation of the `#+INCLUDE:` line **until the first
 * headline**, and nothing after that: a headline cannot be indented without
 * becoming something else, and the text under it is already laid out where its
 * author put it. Blank lines at the start and end of the passage were removed
 * before this, so a prefixed line is inside the passage.
 *
 * One exception, also Org's: a footnote definition keeps column 0, because a
 * definition that starts anywhere else is not one (`[fn:x]` is only a
 * definition at the beginning of a line).
 *
 * @param text - The passage.
 * @param prefix - The directive's own leading whitespace; `''` for none.
 * @returns The passage, indented the way Org indents it.
 */
const indentPreamble = (text: string, prefix: string): string => {
  if (prefix === '') {
    return text;
  }
  const lines = text.split('\n');
  const firstHeadline = lines.findIndex((line) => HEADLINE_LINE.test(line));
  const end = firstHeadline === -1 ? lines.length : firstHeadline;
  return lines
    .map((line, index) =>
      index < end && parseFootnoteDefinition(line) === null ? `${prefix}${line}` : line,
    )
    .join('\n');
};

/**
 * The headline levels in a stretch of text, in document order.
 * @param text - The stretch.
 * @returns Levels, `[]` when there is no headline.
 */
const headlineLevels = (text: string): readonly number[] =>
  text
    .split('\n')
    .map((line) => HEADLINE_LINE.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => (match[1] as string).length);

/**
 * Moves every headline in a stretch of text by the same number of stars.
 *
 * Org's `:minlevel` is exactly this — `ox.el` computes
 * `offset = minlevel - min(levels)` and then inserts or deletes that many stars
 * per headline — and nothing else moves: the **content** of a section stays
 * where it is, which is what keeps a quotation from being re-indented. A stretch
 * whose headline would go below one star is left as it was: Org cannot write
 * half a star either.
 *
 * @param text - The stretch.
 * @param level - The level its smallest headline should have.
 * @returns The stretch, shifted.
 */
const shiftHeadlineLevels = (text: string, level: number): string => {
  const levels = headlineLevels(text);
  if (levels.length === 0) {
    return text;
  }

  const offset = level - Math.min(...levels);
  if (offset === 0) {
    return text;
  }

  return text
    .split('\n')
    .map((line) => {
      const match = HEADLINE_LINE.exec(line);
      if (match === null) {
        return line;
      }
      const depth = (match[1] as string).length + offset;
      return depth < 1 ? line : `${'*'.repeat(depth)}${match[2] as string}`;
    })
    .join('\n');
};

/**
 * The stretch of a file one directive asks for, at the level it asks for.
 *
 * Two rules come straight from Org and are worth stating because they look like
 * details and are not:
 *
 * * **`:lines` counts the file as written, not the note's body.** A note's
 *   `#+TITLE:` is metadata to this application ({@link includeBodyOf}), but the
 *   line numbers a person reads in Emacs include it — so the range is taken from
 *   the file first, and the header is dropped afterwards only when the range
 *   still starts at the top of the file.
 * * **The level shift is applied last**, to whatever was taken, exactly as Org
 *   narrows first and shifts after. That is what makes
 *   `::* 一节 :only-contents t` come back at the top level: the contents are the
 *   document now, and its smallest headline becomes the induced level.
 *
 * `:lines` wins over a subtree pointer when both are written: they are two ways
 * of saying "this part", and a line range is the more literal of the two.
 *
 * @param directive - What the line asked for.
 * @param source - The file exactly as it is on disk.
 * @param inducedLevel - The level an include without `:minlevel` shifts to.
 * @returns The text to splice in, or a sentence saying why there is none.
 */
const selectPart = (
  directive: IncludeDirective,
  source: string,
  inducedLevel: number,
  /** The directive's own leading whitespace (Org's `ind`). */
  prefix: string,
): { readonly text: string } | { readonly failure: string } => {
  const fileLines = source.split('\n');
  const level = directive.minlevel ?? inducedLevel;

  if (directive.lines !== null) {
    const from = Math.max(1, directive.lines.from);
    /*
     * Org narrows from the start of line `from` to the start of line `to`, so
     * the kept lines are `[from, to)` — and an end past the last line means the
     * end of the file rather than nothing (`forward-line` stops there).
     */
    const end =
      directive.lines.to === null
        ? fileLines.length + 1
        : Math.min(fileLines.length + 1, directive.lines.to);
    if (end <= from) {
      return {
        failure:
          directive.lines.to === null
            ? `这个文件没有第 ${from} 行。`
            : `第 ${from}–${directive.lines.to} 行这一段是空的（Org 的行范围到第 ${directive.lines.to} 行的开头为止）。`,
      };
    }
    const picked = fileLines.slice(from - 1, end - 1).join('\n');
    const body = from === 1 ? includeBodyOf(directive.file, picked) : picked;
    return { text: indentPreamble(shiftHeadlineLevels(body, level), prefix) };
  }

  const body = includeBodyOf(directive.file, source);
  if (directive.pointer === null) {
    return { text: indentPreamble(shiftHeadlineLevels(body.trim(), level), prefix) };
  }

  const title = directive.pointer.replace(/^\*+\s*/u, '').trim();
  const document = parseOrgDocument(body);
  const heading = document.headings.find((candidate) => candidate.title.trim() === title);
  if (heading === undefined) {
    return { failure: `这个文件里没有叫「${title}」的那一节。` };
  }

  const section = body
    .split('\n')
    .slice(heading.line, heading.subtreeEnd)
    .join('\n')
    .trim();
  if (!directive.onlyContents) {
    return { text: indentPreamble(shiftHeadlineLevels(section, level), prefix) };
  }
  // `:only-contents t` keeps what is under the headline and drops the headline.
  const withoutHeadline = section.split('\n').slice(1).join('\n').trim();
  return { text: indentPreamble(shiftHeadlineLevels(withoutHeadline, level), prefix) };
};

/**
 * Resolves every include in a document.
 *
 * @param text - The document.
 * @param read - Reads a workspace file, or answers `null` when there is none.
 *   Called with the path as written, so a caller can also record what was read.
 *   **Asynchronous** because every real reader is: a browser reads a folder
 *   through a promise, and a synchronous port would be a second implementation
 *   of the same thing (`ADR-0002`'s rule about one reader per fact).
 * @param options - The nesting limit, for callers with their own reason to lower it.
 * @returns The parts, and the document with every include expanded.
 */
export const resolveIncludes = async (
  text: string,
  read: IncludeReader,
  options: { readonly maxDepth?: number } = {},
): Promise<IncludeResolution> => {
  const parts = await resolveEach(text, [], 0, read, options.maxDepth ?? INCLUDE_DEPTH_LIMIT);
  return { parts, text: parts.map((part) => part.text).join('\n') };
};

/**
 * Resolves one document, expanding its own text and its includes in order.
 *
 * @param content - The document (or an included one).
 * @param stack - Paths already being expanded, outermost first.
 * @param depth - How deep this call is.
 * @param read - Reads a workspace file.
 * @param maxDepth - The nesting limit.
 * @returns The parts, in document order.
 */
const resolveEach = async (
  content: string,
  stack: readonly string[],
  depth: number,
  read: IncludeReader,
  maxDepth: number,
): Promise<readonly DocumentPart[]> => {
  const parts: DocumentPart[] = [];
  /*
   * Where the document is cut is {@link splitDocument}'s answer, not this
   * function's: the reading surface draws the same cuts without resolving
   * anything, and two scans would be two answers to "what is a directive".
   */
  for (const slice of splitDocument(content)) {
    if (slice.kind === 'text') {
      parts.push({ kind: 'text', text: slice.text });
      continue;
    }
    parts.push(
      await resolveInclude(slice.directive, slice.written, read, {
        stack,
        depth,
        maxDepth,
        inducedLevel: slice.inducedLevel,
      }),
    );
  }
  return parts;
};

/** Reads one workspace file, or answers `null` when there is none. */
export type IncludeReader = (path: string) => Promise<string | null>;

/** One directive, resolved against whatever the caller could read. */
export interface IncludeResolutionOptions {
  /** Files already being expanded, so a loop is caught where it repeats. */
  readonly stack?: readonly string[];
  /** How deep this directive already is. */
  readonly depth?: number;
  /** The limit, when the caller wants its own. */
  readonly maxDepth?: number;
  /**
   * The level an include without `:minlevel` shifts to (`ADR-0190`).
   *
   * A document-wide pass knows this from where the line sits
   * ({@link DocumentSlice}); a caller holding one line and nothing else — the
   * editor's widget — gets the top-of-document answer, which is what an include
   * written at the top means anyway.
   */
  readonly inducedLevel?: number;
}

/**
 * Resolves **one** directive.
 *
 * Exported because a surface that draws an include without a whole document
 * around it — the editor's widget, which has the line and not the file — needs
 * the same rules as a document-wide pass: the same workspace guard, the same
 * loop and depth rules, the same way of saying why a part is not there. A second
 * implementation living in the interface would be the one that forgets the
 * guard.
 *
 * @param directive - What the line asked for.
 * @param written - The line as the user wrote it, kept when nothing can be expanded.
 * @param read - Reads a workspace file.
 * @param options - What is already open, and how deep this is.
 * @returns The part to draw: the text, or the directive and why it did not expand.
 */
export const resolveInclude = async (
  directive: IncludeDirective,
  written: string,
  read: IncludeReader,
  options: IncludeResolutionOptions = {},
): Promise<IncludedPart> => {
  const stack = options.stack ?? [];
  const depth = options.depth ?? 0;
  const maxDepth = options.maxDepth ?? INCLUDE_DEPTH_LIMIT;
  const failed = (failure: string): IncludedPart => ({
    kind: 'include',
    source: directive.file,
    text: written,
    failure,
  });

  if (!isWorkspaceIncludePath(directive.file)) {
    return failed('只展开工作区里的文件，这个路径不在工作区里。');
  }
  if (stack.includes(directive.file)) {
    return failed(`这里没有再展开：它又绕回「${directive.file}」。`);
  }
  if (depth >= maxDepth) {
    return failed(`这里没有再展开：嵌套超过 ${maxDepth} 层了。`);
  }

  /*
   * A file this application stores as **bytes** is not a passage
   * (`ADR-0208`). Org inserts whatever the file holds — measured: an included
   * PNG arrives as its own bytes, replacement characters and all — and that is
   * a document nobody can read. The picture has a spelling of its own in the
   * text (`[[file:…]]`), so the refusal points at it.
   */
  const media = mediaKindOf(directive.file);
  if (media !== null) {
    return failed(
      `这里没有再展开：「${directive.file}」${MEDIA_DESCRIPTION[media]}，不是文字。正文里引用它用 [[file:${directive.file}]]。`,
    );
  }

  const source = await read(directive.file);
  if (source === null) {
    return failed('工作区里没有这个文件。');
  }
  /*
   * The same answer for a file whose name does not say what it is: text with a
   * NUL in it is bytes somebody renamed, and splicing it in would put
   * replacement characters in the middle of a note.
   */
  if (source.includes('\u0000')) {
    return failed('这里没有再展开：这个文件不是文本（读到的是字节），当引文展开只会得到乱码。');
  }

  /*
   * A parameter Org has and this application does not (`:env`, a block name,
   * `:coding`, `:args`) is **said**, not ignored: rendering the file as if it
   * were not written would put a different document on the screen than the one
   * Emacs draws, and the difference would look like the author's text.
   */
  if (directive.refusals.length > 0) {
    return failed(`这里没有再展开：${directive.refusals.join('；')}。这一行照原样留着。`);
  }

  const selected = selectPart(
    directive,
    source,
    options.inducedLevel ?? 1,
    indentationOf(written),
  );
  if ('failure' in selected) {
    return failed(selected.failure);
  }

  /*
   * An included document may include its own material, so the same rule runs
   * again one level down — with the stack carrying what is already open, so a
   * loop is refused at the point it would repeat rather than after the machine
   * has given up.
   */
  const nested = await resolveEach(selected.text, [...stack, directive.file], depth + 1, read, maxDepth);
  /*
   * A refusal **inside** the included file is still a refusal this document has
   * to own up to: the outer directive resolved, and its text contains a line
   * that did not. Without this the sentence would live in a part nobody draws,
   * which is the silently-empty include this module refuses to have.
   */
  const innerFailure = nested.find(
    (part): part is IncludedPart => part.kind === 'include' && part.failure !== null,
  );
  return {
    kind: 'include',
    source: directive.file,
    text: nested.map((part) => part.text).join('\n'),
    failure: innerFailure === undefined ? null : (innerFailure.failure as string),
  };
};
