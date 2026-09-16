import {
  LanguageDescription,
  LanguageSupport,
  StreamLanguage,
  type StreamParser,
} from '@codemirror/language';

/**
 * What a `#+BEGIN_SRC` block may name, and how each language is loaded.
 *
 * A block says what it holds, so every surface that draws one can draw it as
 * code — the screen (the editor's live preview and the reading surface), the
 * hover preview, and the exported page — the same treatment a fenced block
 * gets in Obsidian, and by the same mechanism:
 * CodeMirror's `LanguageDescription` carries the names a block may use and a
 * `load()` that fetches a grammar only when some block actually names it
 * (`ADR-0052`). A workspace that never writes code never pays for a parser.
 *
 * Two families of grammar sit in this list, and the difference is worth
 * knowing before adding a language:
 *
 * * `@codemirror/lang-*` are Lezer grammars — real incremental parsers, written
 *   for this editor.
 * * `@codemirror/legacy-modes` are CodeMirror 5's stream modes, wrapped in
 *   {@link StreamLanguage}. A stream mode tokenises line by line and knows much
 *   less about structure than a parser does. It is still the difference between
 *   code that reads as code and a grey slab, which is why the long tail is
 *   covered this way instead of being left out.
 *
 * Adding a language is adding one entry here; nothing else in the application
 * knows the list exists.
 */

/**
 * A stream mode, presented as a language description.
 *
 * The wrapper is what lets the two families stand side by side: callers only
 * ever see a `LanguageDescription`, so which kind of grammar a language happens
 * to have stays a fact about that language.
 *
 * @param name - Canonical name, as it is written in a block.
 * @param alias - Other spellings a block may use, lower case.
 * @param mode - Loads the stream mode.
 * @returns The description to register.
 */
const streamed = (
  name: string,
  alias: readonly string[],
  mode: () => Promise<StreamParser<unknown>>,
): LanguageDescription =>
  LanguageDescription.of({
    name,
    alias,
    load: async () => new LanguageSupport(StreamLanguage.define(await mode())),
  });

/** The languages a source block can name, longest-lived first. */
export const ORG_LANGUAGES: readonly LanguageDescription[] = [
  LanguageDescription.of({
    name: 'JavaScript',
    alias: ['js', 'jsx', 'mjs', 'cjs', 'node'],
    load: async () => (await import('@codemirror/lang-javascript')).javascript({ jsx: true }),
  }),
  LanguageDescription.of({
    name: 'TypeScript',
    alias: ['ts', 'tsx', 'mts', 'cts'],
    load: async () =>
      (await import('@codemirror/lang-javascript')).javascript({ typescript: true, jsx: true }),
  }),
  LanguageDescription.of({
    name: 'JSON',
    alias: [],
    load: async () => (await import('@codemirror/lang-json')).json(),
  }),
  LanguageDescription.of({
    name: 'Python',
    alias: ['py', 'python3'],
    load: async () => (await import('@codemirror/lang-python')).python(),
  }),
  LanguageDescription.of({
    name: 'HTML',
    alias: ['htm'],
    load: async () => (await import('@codemirror/lang-html')).html(),
  }),
  LanguageDescription.of({
    name: 'CSS',
    alias: ['scss', 'less'],
    load: async () => (await import('@codemirror/lang-css')).css(),
  }),
  streamed('Shell', ['sh', 'bash', 'zsh', 'shell-script', 'console'], async () =>
    (await import('@codemirror/legacy-modes/mode/shell')).shell,
  ),
  streamed('YAML', ['yml'], async () =>
    (await import('@codemirror/legacy-modes/mode/yaml')).yaml,
  ),
  streamed('TOML', [], async () => (await import('@codemirror/legacy-modes/mode/toml')).toml),
  streamed('SQL', ['mysql', 'postgres', 'postgresql', 'sqlite', 'plsql'], async () =>
    (await import('@codemirror/legacy-modes/mode/sql')).standardSQL,
  ),
  streamed('Dockerfile', ['docker'], async () =>
    (await import('@codemirror/legacy-modes/mode/dockerfile')).dockerFile,
  ),
  streamed('Diff', ['patch'], async () => (await import('@codemirror/legacy-modes/mode/diff')).diff),
  /*
   * C, C++, Java, C# and Objective-C share one mode in the legacy set. Naming
   * the entry after what it covers is honest about what a reader gets: the
   * braces and the keywords are right, the finer distinctions are not drawn.
   */
  streamed(
    'C-like',
    ['c', 'h', 'cpp', 'c++', 'cc', 'hpp', 'java', 'cs', 'csharp', 'objective-c', 'objc'],
    async () => (await import('@codemirror/legacy-modes/mode/clike')).cpp,
  ),
  streamed('Go', ['golang'], async () => (await import('@codemirror/legacy-modes/mode/go')).go),
  streamed('Rust', ['rs'], async () => (await import('@codemirror/legacy-modes/mode/rust')).rust),
  streamed('Ruby', ['rb'], async () => (await import('@codemirror/legacy-modes/mode/ruby')).ruby),
  streamed('Lua', [], async () => (await import('@codemirror/legacy-modes/mode/lua')).lua),
  streamed('R', [], async () => (await import('@codemirror/legacy-modes/mode/r')).r),
  streamed('PowerShell', ['pwsh', 'ps1'], async () =>
    (await import('@codemirror/legacy-modes/mode/powershell')).powerShell,
  ),
  /*
   * Emacs Lisp is named the way Org names it, and drawn with the Lisp mode the
   * legacy set carries. That mode was written for Common Lisp: `defun`, the
   * quote reader and the comment character all come out right, and the buffer
   * forms Emacs adds are drawn as the symbols they are. A real Elisp grammar
   * would know more; this one is what exists, and saying so is better than
   * drawing the most common block in an Org file as plain text.
   */
  streamed('Emacs Lisp', ['elisp', 'emacs-lisp', 'lisp', 'common-lisp', 'cl'], async () =>
    (await import('@codemirror/legacy-modes/mode/commonlisp')).commonLisp,
  ),
  streamed('Scheme', ['scm', 'guile', 'racket'], async () =>
    (await import('@codemirror/legacy-modes/mode/scheme')).scheme,
  ),
  streamed('Clojure', ['clj', 'cljs', 'edn'], async () =>
    (await import('@codemirror/legacy-modes/mode/clojure')).clojure,
  ),
];

/**
 * What a block's argument names, if anything.
 *
 * `#+BEGIN_SRC` is followed by a language and then by switches: `python` in
 * `#+BEGIN_SRC python :results output`, nothing at all in a bare
 * `#+BEGIN_SRC` or in an `#+BEGIN_EXAMPLE`. Only the first word is a language,
 * which is why the rest is dropped before looking anything up.
 *
 * @param argument - Everything after `#+BEGIN_SRC`, as written.
 * @returns The canonical name of the language, or `null` when the block names
 *   none this application knows.
 */
export const languageNameOf = (argument: string): string | null => {
  const word = argument.trim().split(/\s+/u)[0] ?? '';
  if (word === '') {
    return null;
  }
  /*
   * Matched exactly rather than fuzzily: `#+BEGIN_SRC c` is the C language, and
   * a fuzzy match would let a two-letter name mean whatever else contains it.
   */
  return LanguageDescription.matchLanguageName(ORG_LANGUAGES, word, false)?.name ?? null;
};

/**
 * The language a block named, when this application has a grammar for it.
 *
 * @param argument - Everything after `#+BEGIN_SRC`, as written.
 * @returns The description, or `null`.
 */
export const orgLanguage = (argument: string): LanguageDescription | null => {
  const name = languageNameOf(argument);
  if (name === null) {
    return null;
  }
  return LanguageDescription.matchLanguageName(ORG_LANGUAGES, name, false);
};
