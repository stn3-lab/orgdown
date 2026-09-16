import { describe, expect, it } from 'vitest';
import { cachedHighlights, highlightsOf, loadCodeParser } from './highlight.ts';
import { languageNameOf } from './languages.ts';

/** The classes a given piece of the code was drawn with. */
const classesOf = (
  spans: readonly { readonly from: number; readonly to: number; readonly classes: string }[],
  code: string,
  text: string,
): readonly string[] =>
  spans.filter((span) => code.slice(span.from, span.to) === text).map((span) => span.classes);

describe('languageNameOf', () => {
  it('reads the language out of what the block wrote', () => {
    expect(languageNameOf('python')).toBe('Python');
    expect(languageNameOf(' python :results output ')).toBe('Python');
    expect(languageNameOf('js')).toBe('JavaScript');
    expect(languageNameOf('emacs-lisp')).toBe('Emacs Lisp');
    expect(languageNameOf('C++')).toBe('C-like');
    expect(languageNameOf('sh')).toBe('Shell');
    // One letter is a language here, so the lookup cannot be a fuzzy one:
    // `c` has to mean C rather than whatever else happens to contain a c.
    expect(languageNameOf('c')).toBe('C-like');
  });

  it('answers nothing for a block that names no language', () => {
    expect(languageNameOf('')).toBeNull();
    expect(languageNameOf('   ')).toBeNull();
    expect(languageNameOf('text')).toBeNull();
    expect(languageNameOf('nonsense')).toBeNull();
  });
});

describe('highlightsOf', () => {
  it('draws a name, a literal and a remark as such', async () => {
    const parser = await loadCodeParser('js');
    expect(parser).not.toBeNull();

    const code = 'const greeting = "hi";\n// say it\n';
    const spans = highlightsOf('js', code, parser!);

    expect(classesOf(spans, code, 'const')).toEqual(['text-syntax-keyword']);
    expect(classesOf(spans, code, '"hi"')).toEqual(['text-syntax-string']);
    expect(classesOf(spans, code, '// say it')).toEqual(['text-syntax-comment italic']);
  });

  it('keeps every span inside the code and in order', async () => {
    const parser = await loadCodeParser('python');
    const code = 'def add(a, b):\n    return a + b  # sum\n';
    const spans = highlightsOf('python', code, parser!);

    expect(spans.length).toBeGreaterThan(0);
    for (const span of spans) {
      expect(span.from).toBeGreaterThanOrEqual(0);
      expect(span.to).toBeGreaterThan(span.from);
      expect(span.to).toBeLessThanOrEqual(code.length);
      expect(span.classes.length).toBeGreaterThan(0);
    }
    for (let index = 1; index < spans.length; index += 1) {
      expect(spans[index]!.from).toBeGreaterThanOrEqual(spans[index - 1]!.to);
      // Merged neighbours: two spans never touch with the same look.
      expect(
        spans[index]!.from === spans[index - 1]!.to &&
          spans[index]!.classes === spans[index - 1]!.classes,
      ).toBe(false);
    }
  });

  it('remembers what it worked out, so re-reading a block costs nothing', async () => {
    const parser = await loadCodeParser('python');
    const code = 'x = 1\n';

    expect(cachedHighlights('python', code)).toBeNull();
    const spans = highlightsOf('python', code, parser!);
    expect(cachedHighlights('python :results output', code)).toBe(spans);
  });

  it('draws nothing for a language nobody has a grammar for', () => {
    expect(cachedHighlights('nonsense', 'x = 1')).toBeNull();
    expect(cachedHighlights('', 'x = 1')).toBeNull();
  });

  it('leaves a block too long to read alone', async () => {
    const parser = await loadCodeParser('python');
    const code = '# filler\n'.repeat(6_000);
    expect(code.length).toBeGreaterThan(50_000);
    expect(highlightsOf('python', code, parser!)).toEqual([]);
    expect(cachedHighlights('python', code)).toBeNull();
  });
});
