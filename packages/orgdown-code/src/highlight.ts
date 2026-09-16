import type { Parser } from '@lezer/common';
import { blockPanelOf, documentBlocks } from '@orgdown/orgdown-core';
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight';
import { languageNameOf, orgLanguage } from './languages.ts';

/**
 * One run of code that is drawn differently, in offsets from the block's start.
 *
 * A span is a fact about the code, not about a surface: the editor turns it into
 * a CodeMirror decoration and the reading surface turns it into an element, and
 * both use the same `classes` this module decided.
 */
export interface CodeHighlightSpan {
  readonly from: number;
  readonly to: number;
  /** Tailwind utilities, e.g. `text-syntax-keyword`. Never empty. */
  readonly classes: string;
}

/**
 * What a code block's six colours mean.
 *
 * The vocabulary is deliberately smaller than the set of tags a grammar can
 * emit: a grammar distinguishes `bool`, `null` and `integer`, and a reader wants
 * to see "a literal" three times. Roles that are structure rather than meaning
 * are coloured with tokens the rest of the interface already uses.
 *
 * The class strings are Tailwind utilities, which is why they are written as
 * literals here: the scanner finds them by reading this file, exactly as it does
 * for {@link ORG_TOKEN_CLASSES}.
 */
const ORG_CODE_HIGHLIGHTER = tagHighlighter([
  {
    tag: [
      tags.keyword,
      tags.controlKeyword,
      tags.moduleKeyword,
      tags.operatorKeyword,
      tags.definitionKeyword,
      tags.self,
      tags.modifier,
    ],
    class: 'text-syntax-keyword',
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp, tags.escape],
    class: 'text-syntax-string',
  },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment],
    class: 'text-syntax-comment italic',
  },
  {
    tag: [tags.number, tags.integer, tags.float, tags.bool, tags.null, tags.atom],
    class: 'text-syntax-number',
  },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.macroName],
    class: 'text-syntax-function',
  },
  {
    tag: [tags.typeName, tags.className, tags.namespace, tags.tagName, tags.heading],
    class: 'text-syntax-type',
  },
  // An attribute and a property are the same idea in two grammars: a name that
  // belongs to the thing before it.
  { tag: [tags.propertyName, tags.attributeName], class: 'text-syntax-function' },
  {
    tag: [tags.constant(tags.variableName), tags.labelName, tags.inserted],
    class: 'text-syntax-number',
  },
  {
    tag: [tags.operator, tags.punctuation, tags.bracket, tags.separator, tags.meta],
    class: 'text-text-secondary',
  },
  { tag: [tags.invalid, tags.deleted], class: 'text-functional-error' },
]);

/**
 * How much code is worth parsing.
 *
 * A block longer than this is drawn as it is written: the grammar would be run
 * again on every keystroke, and past a certain size the colour stops helping
 * anyone read anyway. The number is a judgement, not a measurement — it is
 * about 1200 lines of code.
 */
export const MAX_HIGHLIGHTED_CODE_CHARS = 50_000;

/** Spans already computed, keyed by language and text, most recent last. */
const cache = new Map<string, readonly CodeHighlightSpan[]>();

/** How many blocks are remembered. A note holds a handful; this is generous. */
const CACHE_LIMIT = 120;

/** Loads in flight, keyed by canonical language name, so one import serves all. */
const inFlight = new Map<string, Promise<Parser | null>>();

const cacheKey = (language: string, code: string): string => `${language}\u0000${code}`;

const remember = (key: string, spans: readonly CodeHighlightSpan[]): readonly CodeHighlightSpan[] => {
  cache.set(key, spans);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (!oldest.done) {
      cache.delete(oldest.value);
    }
  }
  return spans;
};

/**
 * Draws code with the grammar of the language the block named.
 *
 * Offsets are the block's own: a caller that knows where the block sits in a
 * document adds its start, and a caller that is rendering the block alone adds
 * nothing.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @param code - The block's contents, exactly as written.
 * @param parser - The grammar to read them with.
 * @returns Spans in ascending order, merged where two neighbours agree, and
 *   empty when the language is unknown or the block is too long to be worth it.
 */
export const highlightsOf = (
  argument: string,
  code: string,
  parser: Parser,
): readonly CodeHighlightSpan[] => {
  const language = languageNameOf(argument);
  if (language === null || code.length > MAX_HIGHLIGHTED_CODE_CHARS) {
    return [];
  }

  const key = cacheKey(language, code);
  const known = cache.get(key);
  if (known !== undefined) {
    return known;
  }

  const spans: CodeHighlightSpan[] = [];
  highlightTree(parser.parse(code), ORG_CODE_HIGHLIGHTER, (from, to, classes) => {
    if (from >= to || classes === '') {
      return;
    }
    const previous = spans[spans.length - 1];
    /*
     * Two neighbours with the same look are one span on screen. Merging here
     * keeps the DOM (and the editor's decoration set) from growing a node per
     * token for no visible difference.
     */
    if (previous !== undefined && previous.to === from && previous.classes === classes) {
      spans[spans.length - 1] = { from: previous.from, to, classes };
      return;
    }
    spans.push({ from, to, classes });
  });

  return remember(key, spans);
};

/**
 * The spans for a block, if its language has already been loaded.
 *
 * The synchronous half of this module exists for the editor, which has to answer
 * "what do I draw" during a state update and cannot wait for an import: a
 * grammar that is not here yet is a block drawn plain for one more frame, not a
 * reason to block.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @param code - The block's contents.
 * @returns The spans, or `null` when there are none to be had yet.
 */
export const cachedHighlights = (
  argument: string,
  code: string,
): readonly CodeHighlightSpan[] | null => {
  const language = languageNameOf(argument);
  if (language === null || code.length > MAX_HIGHLIGHTED_CODE_CHARS) {
    return null;
  }
  return cache.get(cacheKey(language, code)) ?? null;
};

/**
 * Loads the grammar a block named.
 *
 * Safe to call for every block on every render: the import happens once per
 * language, and a language this application does not know resolves to `null`
 * rather than throwing.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @returns The parser, or `null` when nothing can be drawn for this block.
 */
export const loadCodeParser = (argument: string): Promise<Parser | null> => {
  const description = orgLanguage(argument);
  if (description === null) {
    return Promise.resolve(null);
  }

  const started = inFlight.get(description.name);
  if (started !== undefined) {
    return started;
  }

  /*
   * A grammar that fails to load is a grammar this build does not have — a
   * missing chunk offline, say. The block stays plain text, which is what it was
   * before, so the failure is answered rather than thrown at a reader.
   */
  const pending = description
    .load()
    .then((support) => support.language.parser)
    .catch(() => null);
  inFlight.set(description.name, pending);
  return pending;
};

/**
 * Makes sure the spans for a block exist, computing them if the grammar came in
 * with this call.
 *
 * The one function a caller needs when it cannot compute spans itself: read
 * {@link cachedHighlights} for the synchronous answer, and ask this for the
 * answer after the grammar arrives. Both surfaces go through it, so neither can
 * end up with a grammar that was loaded and a block that is still plain.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @param code - The block's contents.
 * @returns Whether there is now something to draw.
 */
export const ensureHighlights = async (argument: string, code: string): Promise<boolean> => {
  const parser = await loadCodeParser(argument);
  if (parser === null) {
    return false;
  }
  highlightsOf(argument, code, parser);
  return cachedHighlights(argument, code) !== null;
};

/**
 * The spans for a block, computing them if its grammar is already here.
 *
 * The synchronous answer a host needs when it cannot wait — an exporter walking
 * a document — and the reason `LanguageDescription.support` exists: once a
 * grammar has been loaded, its parser is reachable without a promise.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @param code - The block's contents.
 * @returns The spans, or `null` when the grammar is not loaded.
 */
export const codeHighlights = (
  argument: string,
  code: string,
): readonly CodeHighlightSpan[] | null => {
  const known = cachedHighlights(argument, code);
  if (known !== null) {
    return known;
  }
  const parser = orgLanguage(argument)?.support?.language.parser;
  return parser === undefined ? null : highlightsOf(argument, code, parser);
};

/**
 * Loads every grammar a document's source blocks name (`ADR-0064`).
 *
 * A host that computes spans synchronously — an exporter that walks a document
 * once — cannot wait for an import in the middle of its walk. It can wait
 * *before* it starts: this reads the document, finds the languages it uses and
 * loads them, after which {@link cachedHighlights} answers for every block in
 * it.
 *
 * Which blocks those are comes from core (`documentBlocks` and
 * `blockPanelOf`), the same answer the editor and the reading surface get, so a
 * host cannot prepare one set of languages and draw another.
 *
 * Loading is idempotent: a grammar that is already here resolves immediately,
 * which is what makes this cheap to call per export.
 *
 * @param content - The whole document.
 * @returns Nothing; the grammars are cached when it resolves.
 */
export const prepareCodeLanguages = async (content: string): Promise<void> => {
  const lines = content.split('\n');
  for (const block of documentBlocks(content)) {
    if (block.kind !== 'block' || blockPanelOf(block.name) !== 'code') {
      continue;
    }
    const parser = await loadCodeParser(block.argument);
    if (parser === null) {
      continue;
    }
    // Compute the spans too: a caller that prepared asked to be able to draw
    // this document, and the code it is about to draw is right here.
    const last = block.closed ? block.end - 1 : block.end;
    highlightsOf(block.argument, lines.slice(block.start + 1, last + 1).join('\n'), parser);
  }
};
