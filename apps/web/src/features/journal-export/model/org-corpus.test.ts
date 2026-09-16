import { describe, expect, it } from 'vitest';
import { readCorpusCases } from '@orgdown/orgdown-fixtures';
import { analyzeHeading, documentBlocks, parseOrgDocument, subtreeAt } from '@orgdown/orgdown-core';
import { orgToHtml } from '@orgdown/orgdown-export';

/*
 * The same shared corpus, pointed at the exporter (`ADR-0031`). An export is the
 * one place where a user's text leaves OrgDown and becomes a document somebody
 * else opens, so the properties asserted here are about safety rather than
 * about layout.
 */
const CORPUS = await readCorpusCases();

describe('a section taken out of a real document', () => {
  /*
   * Subtree export is "hand me exactly this part of the file" (`F-OI-001`
   * US-OI-001.6). Two things are easy to get wrong and both are properties
   * rather than examples: the slice must be the user's own bytes, and it must
   * stop before the next section — a subtree that swallowed a sibling would
   * send half the document to someone who asked for a paragraph.
   */
  it('is the file byte for byte, and never runs into a sibling', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const document = parseOrgDocument(fixture.text);
      // The fixture without its final terminator, which is where the parser's
      // line indices point.
      const raw = fixture.text.replace(/\n$/, '').split('\n');
      const probes = new Set<number>([0, raw.length - 1, ...document.headings.map((h) => h.line)]);

      for (const line of probes) {
        const section = subtreeAt(fixture.text, line);
        if (section === null) {
          // Only the preamble has no section, and it has no heading either.
          if (document.headings.some((heading) => heading.line <= line)) {
            failures.push(`${fixture.path}:${line + 1} has a heading above it but no section`);
          }
          continue;
        }

        if (section.lines.join('\n') !== raw.slice(section.headingLine, section.endLine).join('\n')) {
          failures.push(`${fixture.path}:${line + 1} did not come back as it was written`);
          continue;
        }

        const [headline, ...rest] = section.lines;
        const heading = analyzeHeading(headline ?? '');
        if (!heading.isHeading) {
          failures.push(`${fixture.path}:${line + 1} starts with something that is not a heading`);
        }
        for (const inner of rest) {
          const nested = analyzeHeading(inner);
          if (nested.isHeading && nested.level <= section.level) {
            failures.push(`${fixture.path}:${line + 1} swallowed the section after it`);
            break;
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('the exporter on real documents', () => {
  it('renders every fixture without throwing', () => {
    for (const fixture of CORPUS) {
      expect(() => orgToHtml(fixture.text)).not.toThrow();
    }
  });

  it('never lets the text become markup', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const html = orgToHtml(fixture.text);

      // The two ways a note turns into a script: a tag it wrote, or an
      // attribute it wrote.
      if (/<script/i.test(html)) {
        failures.push(`${fixture.path} emitted a script tag`);
      }
      if (/\son[a-z]+\s*=/i.test(html)) {
        failures.push(`${fixture.path} emitted an event handler`);
      }
      if (/(?:href|src)\s*=\s*"(?:javascript|data|vbscript):/i.test(html)) {
        failures.push(`${fixture.path} emitted an executable link target`);
      }
    }

    expect(failures).toEqual([]);
  });

  it('escapes the angle brackets it was given', () => {
    for (const fixture of CORPUS) {
      /*
       * Keywords and drawers are metadata and are dropped by design, so the
       * check runs on the lines that become content — otherwise a fixture made
       * entirely of `#+KEYWORD:` lines would "fail" for exporting nothing.
       */
      const content = fixture.text
        .split('\n')
        .filter(
          (line) =>
            line.trim() !== '' && !line.startsWith('#+') && !/^\s*:[A-Za-z0-9_-]+:/.test(line),
        );
      if (!content.some((line) => line.includes('<'))) {
        continue;
      }
      // Timestamps and malformed markup both contain `<`; it must leave as an
      // entity, or the export is not a document but a set of instructions.
      expect(orgToHtml(content.join('\n'))).toContain('&lt;');
    }
  });

  /*
   * The other half of exporting real documents: the constructs people actually
   * use have to arrive as what they are. Tables were the clearest case — the
   * corpus holds dozens, and every one of them used to come out as a paragraph
   * of pipes.
   */
  it('renders every table in the corpus as a table', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      /*
       * The malformed-syntax family is unparseable on purpose, and one of its
       * files opens a block it never closes — everything after that line is
       * inside the block by design, which is degradation, not a lost table.
       */
      if (fixture.path.startsWith('IT02-')) {
        continue;
      }
      /*
       * A pipe is not a table: a table is what the grouping says is one, and a
       * row inside `#+BEGIN_COMMENT` (or inside an unclosed block) is the text
       * of that block (`ADR-0063`). So the question is asked of the same
       * function the exporter asks.
       */
      const hasTable = documentBlocks(fixture.text).some((block) => block.kind === 'table');
      if (hasTable && !orgToHtml(fixture.text).includes('<table>')) {
        failures.push(fixture.path);
      }
    }

    expect(failures).toEqual([]);
  });

  it('resolves a footnote reference that has a definition', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const defined = new Set(
        [...fixture.text.matchAll(/^\[fn:([^\]\s:]*)\]/gm)].map((match) => match[1] as string),
      );
      if (defined.size === 0) {
        continue;
      }

      const html = orgToHtml(fixture.text);
      for (const label of defined) {
        // A reference whose definition exists and is still spelled out means
        // the two were not connected — the footnote was lost, not degraded.
        if (label !== '' && html.includes(`[fn:${label}]`)) {
          failures.push(`${fixture.path} left [fn:${label}] as text`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it('keeps a drawer\u2019s text and leaves its markers behind', () => {
    const failures: string[] = [];

    for (const fixture of CORPUS) {
      const html = orgToHtml(fixture.text);
      const lines = fixture.text.split('\n');
      /*
       * `:NAME:` opens a drawer and `:END:` closes it; both are Org's
       * punctuation, and neither belongs in a document someone else reads. The
       * text between them does, which is why this checks the markers and not
       * the whole construct.
       *
       * Only the drawers the document actually has: `:PROPERTIES:` inside an
       * unclosed block is the block's text, not a drawer (`ADR-0063`) — the
       * malformed-syntax family is full of those, on purpose.
       */
      for (const block of documentBlocks(fixture.text)) {
        if (block.kind !== 'drawer') {
          continue;
        }
        for (const line of lines.slice(block.start, block.end + 1)) {
          const markers = /^\s*:([A-Za-z0-9_-]+):\s*$/.exec(line);
          if (markers !== null && html.includes(markers[0].trim())) {
            failures.push(`${fixture.path}: ${markers[0].trim()} was rendered as text`);
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });
});
