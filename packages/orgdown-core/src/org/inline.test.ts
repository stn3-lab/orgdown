import { describe, expect, it } from 'vitest';
import {
  analyzeHeading,
  codeSpanContents,
  linkAtOffset,
  parseBareLink,
  parseInlineLink,
  tokenizeOrgLine,
  tokenizeHeadlineFragment,
} from './inline.ts';

describe('analyzeHeading', () => {
  it('reports non-heading lines without inventing structure', () => {
    const facts = analyzeHeading('- a list item');

    expect(facts.isHeading).toBe(false);
    expect(facts.level).toBe(0);
    expect(facts.keyword).toBeNull();
    expect(facts.title).toBe('- a list item');
    expect(facts.tags).toEqual([]);
  });

  it('extracts level, keyword and priority from a heading', () => {
    const facts = analyzeHeading('** TODO [#A] Ship the capture box');

    expect(facts.isHeading).toBe(true);
    expect(facts.level).toBe(2);
    expect(facts.keyword).toBe('TODO');
    expect(facts.priority).toBe('A');
    expect(facts.title).toBe('Ship the capture box');
  });

  it('separates a trailing tag list from the title', () => {
    const facts = analyzeHeading('* Weekly review :work:review:');

    expect(facts.title).toBe('Weekly review');
    expect(facts.tags).toEqual(['work', 'review']);
  });

  it('keeps a colon inside a title intact', () => {
    const facts = analyzeHeading('* Note: read chapter 3');

    expect(facts.title).toBe('Note: read chapter 3');
    expect(facts.tags).toEqual([]);
  });

  it('treats a lone asterisk as text, not a heading', () => {
    expect(analyzeHeading('*not a heading').isHeading).toBe(false);
  });
});

describe('tokenizeOrgLine', () => {
  it('marks a drawer marker as one token', () => {
    expect(tokenizeOrgLine(':PROPERTIES:')).toEqual([{ kind: 'drawer', start: 0, end: 12 }]);
    expect(tokenizeOrgLine('  :END:')).toEqual([{ kind: 'drawer', start: 0, end: 7 }]);
  });

  it('does not mark a property line as a drawer marker', () => {
    /*
     * `:Note: something` is a property — or, inside a logbook, somebody's own
     * text. Marking it as Org's punctuation would mislead about what it is.
     */
    expect(tokenizeOrgLine(':Note: something').some((token) => token.kind === 'drawer')).toBe(false);
  });

  it('returns non-overlapping tokens in ascending order', () => {
    const tokens = tokenizeOrgLine('* TODO [#B] Read [[https://example.com][the docs]] :research:');

    expect(tokens.map((token) => token.kind)).toEqual([
      'heading',
      'keyword',
      'priority',
      'link',
      'tag',
    ]);

    for (let index = 1; index < tokens.length; index += 1) {
      expect(tokens[index].start).toBeGreaterThanOrEqual(tokens[index - 1].end);
    }
  });

  it('marks completed keywords and checked boxes distinctly', () => {
    expect(tokenizeOrgLine('** DONE Ship it')[1].kind).toBe('keyword-done');
    expect(tokenizeOrgLine('- [X] shipped')[0].kind).toBe('checkbox-done');
  });

  it('recognises the three checkbox states', () => {
    expect(tokenizeOrgLine('- [ ] todo')[0].kind).toBe('checkbox');
    expect(tokenizeOrgLine('- [-] doing')[0].kind).toBe('checkbox-partial');
    expect(tokenizeOrgLine('- [X] done')[0].kind).toBe('checkbox-done');
  });

  it('only marks a checkbox inside a list item', () => {
    // Somebody quoting brackets in prose is not asking for a control that edits
    // their sentence when it is clicked (ADR-0010).
    expect(tokenizeOrgLine('see [ ] here')).toEqual([]);
    expect(tokenizeOrgLine('* [ ] a heading')).toEqual([
      { kind: 'heading', start: 0, end: 1 },
    ]);
  });

  it('recognises timestamps and code spans', () => {
    const timestamp = tokenizeOrgLine('met on [2026-09-13 Sat 19:20]')[0];
    expect(timestamp.kind).toBe('timestamp');
    expect('met on [2026-09-13 Sat 19:20]'.slice(timestamp.start, timestamp.end)).toBe(
      '[2026-09-13 Sat 19:20]',
    );

    expect(tokenizeOrgLine('use =const x = 1=')[0].kind).toBe('code');
  });

  it('does not treat plain prose as markup', () => {
    expect(tokenizeOrgLine('the price is 5 * 3 dollars')).toEqual([]);
  });

  /*
   * The emphasis cases were checked against the reference implementation:
   * `org-element-parse-buffer` in Emacs answers the same way for every line
   * asserted in this block, including the ones that are *not* markup.
   */
  describe('text markup (`org-syntax` §5.17)', () => {
    const marked = (line: string) =>
      tokenizeOrgLine(line).map((token) => `${token.kind}:${line.slice(token.start, token.end)}`);

    it('splits an emphasised span into its markers and its contents', () => {
      /*
       * Two tokens rather than one wrapping all three characters: the editor
       * draws the markers quietly and the reading surface drops them, and
       * neither could do that from a span that includes them.
       */
      expect(marked('这是 *加粗* 的字')).toEqual([
        'emphasis-marker:*',
        'emphasis-bold:加粗',
        'emphasis-marker:*',
      ]);
    });

    it('knows the four kinds of emphasis', () => {
      expect(marked('a *b* c')).toContain('emphasis-bold:b');
      expect(marked('a /b/ c')).toContain('emphasis-italic:b');
      expect(marked('a _b_ c')).toContain('emphasis-underline:b');
      expect(marked('a +b+ c')).toContain('emphasis-strike:b');
    });

    it('accepts the characters Org accepts around a marker', () => {
      // A line start, a space, a bracket and a dash are all valid `PRE`.
      expect(marked('*bold*')).toContain('emphasis-bold:bold');
      expect(marked('(*bold*)')).toContain('emphasis-bold:bold');
      expect(marked('- *bold* -')).toContain('emphasis-bold:bold');
      // And a closing marker may be followed by punctuation or the line end.
      expect(marked('see *bold*, then')).toContain('emphasis-bold:bold');
    });

    it('leaves text that only looks like markup alone', () => {
      // Each of these is prose to `org-element` as well.
      expect(marked('the price is 5 * 3 dollars')).toEqual([]);
      expect(marked('a*b*c')).toEqual([]);
      expect(marked('*bold*text')).toEqual([]);
      expect(marked('x *bold with space * y')).toEqual([]);
      expect(marked('+ buy milk')).toEqual([]);
      // A line starting with `* ` is a headline before it is markup, which is
      // how `org-element` reads it too.
      expect(marked('* item * x')).toEqual(['heading:*']);
    });

    it('follows Org about scripts that have no spaces', () => {
      /*
       * Org's `POST` set is ASCII, and this is what that costs a language
       * written without spaces: `。` and the fullwidth bracket are not valid
       * after a marker, so this emphasis has to be followed by a space or by
       * the end of the line. Emacs agrees, and disagreeing would mean showing
       * emphasis in a file Emacs reads as plain text (`ADR-0002`).
       */
      expect(marked('*粗体*。接着')).toEqual([]);
      expect(marked('（*粗体*）')).toEqual([]);
      expect(marked('*粗体* 接着')).toContain('emphasis-bold:粗体');
    });

    it('keeps the outer object when markup nests', () => {
      /*
       * Org's contents are "a series of objects", so Emacs finds a bold and a
       * verbatim in `*a =b= c*`. Tokens are flat and non-overlapping here, so
       * the outer span wins and the inner one is not separately marked; the
       * document renderer is where nesting belongs (`S2` in
       * `docs/design/org-markup-rendering.md`).
       */
      expect(marked('*a =b= c*')).toEqual([
        'emphasis-marker:*',
        'emphasis-bold:a =b= c',
        'emphasis-marker:*',
      ]);
    });

    it('does not reach inside a link or a code span', () => {
      // A target and a verbatim string are not prose: what is inside them is
      // literal, and the token that owns the span is the one that wins.
      expect(marked('see [[https://example.com][*x*]] here')).toEqual([
        'link:[[https://example.com][*x*]]',
      ]);
      expect(marked('use =*not bold*=')).toEqual(['code:=*not bold*=']);
    });
  });
});

describe('tokenizeHeadlineFragment', () => {
  it('reads the trailing Org tag list without a leading star', () => {
    const line = '和客户对了一遍需求 #会议 :待跟进:';
    const tags = tokenizeHeadlineFragment(line)
      .filter((token) => token.kind === 'tag')
      .map((token) => line.slice(token.start, token.end));

    expect(tags).toEqual(['#会议', ':待跟进']);
  });

  it('does not turn an inline colon word into a tag', () => {
    expect(
      tokenizeHeadlineFragment('这是正文 :Note: 的中间').filter(
        (token) => token.kind === 'tag',
      ),
    ).toEqual([]);
  });
});

describe('codeSpanContents', () => {
  it('drops the delimiters of a code or verbatim span', () => {
    // One rule for both, because Org delimits them the same way and every
    // surface that draws one wants the value rather than the punctuation.
    expect(codeSpanContents('=const x= 1=')).toBe('const x= 1');
    expect(codeSpanContents('~two words~')).toBe('two words');
  });

  it('returns text that is not a span unchanged', () => {
    expect(codeSpanContents('plain')).toBe('plain');
    expect(codeSpanContents('=mismatched~')).toBe('=mismatched~');
    expect(codeSpanContents('=')).toBe('=');
  });
});

describe('parseInlineLink', () => {
  it('reads a link with a description', () => {
    expect(parseInlineLink('[[https://example.com][Example]]')).toEqual({
      target: 'https://example.com',
      label: 'Example',
    });
  });

  it('shows the target when there is no description', () => {
    expect(parseInlineLink('[[orgdown://note/reading]]')).toEqual({
      target: 'orgdown://note/reading',
      label: 'orgdown://note/reading',
    });
  });

  it('falls back to the target for an empty description', () => {
    expect(parseInlineLink('[[https://example.com][]]')).toEqual({
      target: 'https://example.com',
      label: 'https://example.com',
    });
  });

  it('rejects text that is not one link', () => {
    expect(parseInlineLink('see [[https://example.com]]')).toBeNull();
    expect(parseInlineLink('[[]]')).toBeNull();
    expect(parseInlineLink('[[   ]]')).toBeNull();
  });

  it('agrees with the tokenizer about where a link starts and ends', () => {
    // Two readers of the same syntax: if they drift, a link is highlighted where
    // it cannot be opened.
    const line = 'see [[orgdown://note/reading][Reading notes]]';
    const link = tokenizeOrgLine(line).find((token) => token.kind === 'link');
    if (link === undefined) {
      throw new Error('The tokenizer did not find a link.');
    }

    expect(parseInlineLink(line.slice(link.start, link.end))).toEqual({
      target: 'orgdown://note/reading',
      label: 'Reading notes',
    });
  });
});

describe('linkAtOffset', () => {
  const line = 'see [[orgdown://note/reading][notes]] here';

  it('finds the link a click landed on', () => {
    expect(linkAtOffset(line, 10)?.target).toBe('orgdown://note/reading');
  });

  it('accepts either edge, so a click just off the bracket still lands', () => {
    const link = tokenizeOrgLine(line).find((token) => token.kind === 'link');
    if (link === undefined) {
      throw new Error('Fixture line has no link.');
    }

    expect(linkAtOffset(line, link.start)?.target).toBe('orgdown://note/reading');
    expect(linkAtOffset(line, link.end)?.target).toBe('orgdown://note/reading');
  });

  it('answers nothing away from a link', () => {
    expect(linkAtOffset(line, 1)).toBeNull();
    expect(linkAtOffset(line, line.length)).toBeNull();
  });

  it('ignores an offset outside the line', () => {
    expect(linkAtOffset(line, -1)).toBeNull();
    expect(linkAtOffset(line, line.length + 5)).toBeNull();
  });

  it('does not treat a heading star as a link', () => {
    expect(linkAtOffset('* Heading', 1)).toBeNull();
  });
});

describe('named block references', () => {
  const kinds = (line: string) =>
    tokenizeOrgLine(line).map((token) => [token.kind, line.slice(token.start, token.end)]);

  it('marks `((name))` as a block reference', () => {
    expect(kinds('见 ((间隔的那句话)) 那句')).toEqual([
      ['block-reference', '((间隔的那句话))'],
    ]);
  });

  it('accepts the punctuation a name may carry', () => {
    expect(kinds('((表-1.2))')).toEqual([['block-reference', '((表-1.2))']]);
  });

  it('leaves a parenthetical aside as prose', () => {
    /*
     * `((` is also how someone writes an aside. A name is one word — letters,
     * digits and the punctuation a name may carry — so a phrase with a space or
     * a sentence with a full stop in it stays prose.
     */
    expect(kinds('（(x) 不算）').every(([kind]) => kind !== 'block-reference')).toBe(true);
    expect(kinds('((见 上文))').every(([kind]) => kind !== 'block-reference')).toBe(true);
    expect(kinds('((见上文：)').every(([kind]) => kind !== 'block-reference')).toBe(true);
  });

});

/*
 * A URL typed as itself (`ADR-0211`). The rule is Org's, measured on Emacs
 * 31.1: the address is a link, its label is the address, and the sentence's own
 * punctuation is not part of either.
 */
describe('a URL typed as itself', () => {
  it('is a token of its own, so a surface can tell it from a written link', () => {
    const tokens = tokenizeOrgLine('see https://example.com/a and that is all');

    expect(tokens.map((token) => token.kind)).toEqual(['bare-link']);
    expect(tokens[0]).toMatchObject({ start: 4, end: 25 });

    // A sentence's punctuation is *outside* the token, so a renderer that walks
    // the tokens and copies the gaps keeps it (`ADR-0211`).
    const withComma = tokenizeOrgLine('see https://example.com/a, and that');
    expect(withComma[0]?.end).toBe(4 + 'https://example.com/a'.length);
  });

  it('leaves the sentence’s punctuation out of the link', () => {
    expect(parseBareLink('https://example.com/a,')).toEqual({
      target: 'https://example.com/a',
      label: 'https://example.com/a',
    });
    expect(parseBareLink('https://example.com/c.')?.target).toBe('https://example.com/c');
    expect(parseBareLink('http://example.com/e?x=1')?.target).toBe(
      'http://example.com/e?x=1',
    );
  });

  it('keeps a bracket the address opened and drops one that closes a sentence', () => {
    // Measured: `…/Foo_(bar)` is one link in Emacs; `(https://example.com/d)` is
    // a link with the `)` left to the sentence around it.
    expect(parseBareLink('https://en.wikipedia.org/wiki/Foo_(bar)')?.target).toBe(
      'https://en.wikipedia.org/wiki/Foo_(bar)',
    );
    expect(parseBareLink('https://example.com/d)')?.target).toBe('https://example.com/d');
  });

  it('reads a `mailto:` typed as itself, and leaves the rest of Org’s list alone', () => {
    // Org's plain links include `mailto:` (`ADR-0215`), and this application's
    // link handling already understands the scheme — a `ftp:` in a sentence
    // stays words, because nothing here can open one (`ADR-0211`).
    expect(parseBareLink('mailto:someone@example.com')?.target).toBe('mailto:someone@example.com');
    expect(parseBareLink('ftp://example.com/x')).toBeNull();
    const tokens = tokenizeOrgLine('write to mailto:someone@example.com, today');
    expect(tokens.map((token) => token.kind)).toEqual(['bare-link']);
  });

  it('says nothing about something that is not a URL', () => {
    expect(parseBareLink('see https://')).toBeNull();
    expect(parseBareLink('notes/x.org')).toBeNull();
    expect(parseBareLink('[[https://example.com]]')).toBeNull();
  });
});
