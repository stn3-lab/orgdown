import { describe, expect, it } from 'vitest';
import { cachedHighlights, codeHighlights, codeHtml, prepareCodeLanguages } from './index.ts';

describe('codeHtml', () => {
  it('draws a block as the language it names', async () => {
    const code = 'const x = 1;';
    await prepareCodeLanguages(`#+BEGIN_SRC js\n${code}\n#+END_SRC\n`);

    const html = codeHtml('js :results output', code);

    expect(html).toContain('<span class="text-syntax-keyword">const</span>');
    // Nothing but the characters, wrapped: an export is a document, not a
    // program.
    expect(html.replace(/<[^>]+>/g, '')).toBe(code);
  });

  it('escapes the code, whatever the grammar did with it', async () => {
    await prepareCodeLanguages('#+BEGIN_SRC js\n#+END_SRC');
    const code = 'if (a < b) { alert("x"); }';

    const html = codeHtml('js', code);

    expect(html).not.toContain('<b');
    expect(html.replace(/<[^>]+>/g, '')).toContain('a &lt; b');
  });

  it('colours a language whose name has a space in it', async () => {
    /*
     * A regression worth keeping: the reader of a block argument takes the
     * *first word* as the language, so passing a canonical name like "Emacs
     * Lisp" back in asks for a language called `Emacs`. The first version of
     * `codeHtml` did exactly that, and every one-word language hid it.
     */
    const code = '(defun next (days)\n  days)\n';
    await prepareCodeLanguages(`#+BEGIN_SRC emacs-lisp\n${code}#+END_SRC\n`);

    expect(codeHtml('emacs-lisp', code)).toContain('<span class="text-syntax-keyword">defun</span>');
  });

  it('has no colour for a block that names no language we know', () => {
    // The characters, which is what the block was before anything coloured it.
    expect(codeHtml('', 'plain text')).toBe('plain text');
    expect(codeHtml('nonsense', 'plain text')).toBe('plain text');
  });

  it('leaves a grammar that has not been loaded alone rather than failing', () => {
    // A host that forgot to prepare still produces a correct document; it is
    // simply not coloured (`ADR-0064`).
    const code = 'def add(a, b):\n    return a + b\n';
    expect(cachedHighlights('python', code)).toBeNull();
    expect(codeHtml('python', code)).toContain('return');
  });
});

describe('prepareCodeLanguages', () => {
  it('loads the grammars the document uses, after which spans answer', async () => {
    const content = [
      '#+BEGIN_SRC js',
      'const x = 1;',
      '#+END_SRC',
      '',
      '#+BEGIN_QUOTE',
      'not code',
      '#+END_QUOTE',
    ].join('\n');

    await prepareCodeLanguages(content);

    expect(codeHighlights('js', 'const x = 1;')).not.toBeNull();

    /*
     * Only the code blocks: a quotation is text, and asking a grammar to read
     * it would be the export deciding what a block is on its own (`ADR-0063`).
     */
    expect(cachedHighlights('', 'not code')).toBeNull();
  });
});
