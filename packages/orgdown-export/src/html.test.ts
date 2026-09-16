import { describe, expect, it } from 'vitest';
import { escapeHtml, orgToHtml, safeUrl } from './html.ts';
import { buildHtmlDocument } from './document.ts';

describe('escapeHtml', () => {
  it('neutralises characters that would change the document', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );
  });

  it('escapes ampersands before anything else', () => {
    expect(escapeHtml('a & b')).toBe('a &amp; b');
  });
});

describe('safeUrl', () => {
  it('accepts the schemes an export may emit', () => {
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeUrl('mailto:me@example.com')).toBe('mailto:me@example.com');
    expect(safeUrl('orgdown://journal/abc')).toBe('orgdown://journal/abc');
  });

  it('refuses a script-bearing scheme', () => {
    // Otherwise an Org file becomes an injection point for an exported page.
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('JavaScript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,<script>')).toBeNull();
  });

  it('allows relative targets and rejects empty ones', () => {
    expect(safeUrl('./notes/a.org')).toBe('./notes/a.org');
    expect(safeUrl('   ')).toBeNull();
  });
});

describe('orgToHtml', () => {
  it('renders headlines at their own depth', () => {
    /*
     * Each heading carries the anchor its own references use (`ADR-0118`), which
     * is what makes a link to a section work in an exported document the way
     * `?section=…` works inside the application.
     */
    expect(orgToHtml('* One\n** Two')).toBe(
      '<h1 id="one">One</h1>\n<h2 id="two">Two</h2>',
    );
  });

  it('does not give a heading a name the document already spent on a block', () => {
    /*
     * A heading's anchor is *derived* from its title, and `#+NAME:` is *written*
     * (`ADR-0018` shares one namespace, and a written name wins). Two elements
     * with one id is a link that lands wherever the reader happens to be, so the
     * block keeps it.
     */
    const rendered = orgToHtml('#+NAME: notes\n| a |\n\n* Notes');

    expect(rendered).toContain('id="notes"');
    // The block's table carries it, and the heading does not.
    expect(rendered.match(/id="notes"/gu)).toHaveLength(1);
  });

  it('renders unordered and ordered lists', () => {
    expect(orgToHtml('- a\n- b')).toBe('<ul>\n<li>a</li>\n<li>b</li>\n</ul>');
    expect(orgToHtml('1. a\n2. b')).toBe('<ol>\n<li>a</li>\n<li>b</li>\n</ol>');
  });

  it('renders checkboxes as disabled inputs', () => {
    /*
     * The long form is the one that is valid in XML as well as in HTML: this
     * renderer also writes the body of an EPUB chapter (`ADR-0086`).
     */
    expect(orgToHtml('- [ ] todo')).toContain('<input type="checkbox" disabled="disabled" />');
    expect(orgToHtml('- [X] done')).toContain(
      '<input type="checkbox" disabled="disabled" checked="checked" />',
    );
    expect(orgToHtml('- [-] partial')).toContain('data-partial="true"');
  });

  it('renders paragraphs and keeps line breaks inside one', () => {
    expect(orgToHtml('first\nsecond\n\nthird')).toBe('<p>first<br />second</p>\n<p>third</p>');
  });

  it('renders source blocks as preformatted text', () => {
    expect(orgToHtml('#+BEGIN_SRC ts\nconst a = 1 < 2;\n#+END_SRC')).toBe(
      '<pre><code>const a = 1 &lt; 2;</code></pre>',
    );
  });

  it('draws a block as the same panel the document does', () => {
    /*
     * Which names are code comes from `blockPanelOf` — the function the editor
     * and the reading surface already ask (`ADR-0063`) — so `EXAMPLE` is code
     * here as well, and a `VERSE` is a quotation. Before this, only `SRC` and
     * `QUOTE` were blocks to the exporter and the others fell through as
     * paragraphs.
     */
    expect(orgToHtml('#+BEGIN_EXAMPLE\nx < y\n#+END_EXAMPLE')).toBe(
      '<pre><code>x &lt; y</code></pre>',
    );
    expect(orgToHtml('#+BEGIN_VERSE\na line\n#+END_VERSE')).toBe('<blockquote>a line</blockquote>');
    /*
     * `#+BEGIN_EXPORT html` is raw HTML for another backend, and this renderer's
     * promise is that text becomes text: it is shown, not injected.
     */
    expect(orgToHtml('#+BEGIN_EXPORT html\n<b>x</b>\n#+END_EXPORT')).toBe(
      '<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>',
    );
  });

  it('renders quote blocks', () => {
    expect(orgToHtml('#+BEGIN_QUOTE\nquoted\n#+END_QUOTE')).toBe('<blockquote>quoted</blockquote>');
  });

  it('renders links with and without a label', () => {
    expect(orgToHtml('[[https://example.com][docs]]')).toBe(
      '<p><a href="https://example.com" rel="noreferrer noopener">docs</a></p>',
    );
    expect(orgToHtml('[[https://example.com]]')).toContain('>https://example.com</a>');
  });

  it('renders a URL somebody typed as itself as a link too', () => {
    /*
     * Org does this (`ADR-0211`, measured on 31.1), and the sentence's own
     * punctuation stays in the sentence: the comma after the address is not
     * part of the link.
     */
    expect(orgToHtml('see https://example.com/a, and that')).toBe(
      '<p>see <a href="https://example.com/a" rel="noreferrer noopener">https://example.com/a</a>, and that</p>',
    );
  });

  it('renders an unsafe link as text rather than as a link', () => {
    const html = orgToHtml('[[javascript:alert(1)][click]]');

    expect(html).not.toContain('<a');
    expect(html).toContain('javascript:alert(1)');
  });

  it('serves attachments when the caller says where they are', () => {
    /*
     * A published page is read by something that can fetch the workspace's files
     * (`F-OI-004` AC9); a file export cannot, so this only happens when the
     * caller names a base.
     */
    expect(orgToHtml('看 [[file:journal/attachments/a.png][截图]]', { assetBase: '/share/tok/asset' })).toBe(
      '<p>看 <img src="/share/tok/asset/journal/attachments/a.png" alt="截图" /></p>',
    );
    expect(orgToHtml('听 [[file:journal/attachments/a.m4a]]', { assetBase: '/share/tok/asset' })).toContain(
      '<audio controls src="/share/tok/asset/journal/attachments/a.m4a"></audio>',
    );
    // Something that is not media is a download link, named as the user named it.
    expect(
      orgToHtml('[[file:journal/attachments/handout.pdf][讲义]]', { assetBase: '/share/tok/asset' }),
    ).toContain('<a href="/share/tok/asset/journal/attachments/handout.pdf"');
  });

  it('refuses to serve a path that leaves the workspace', () => {
    // A page that handed out `../../etc/passwd` would be handing out the machine.
    for (const target of ['file:/etc/passwd', 'file:../secret.org', 'file:a/../b.png', 'file:']) {
      expect(orgToHtml(`[[${target}]]`, { assetBase: '/share/tok/asset' })).not.toContain('<img');
      expect(orgToHtml(`[[${target}]]`, { assetBase: '/share/tok/asset' })).not.toContain('/share/tok');
    }
  });

  it('leaves attachments as text when nobody can serve them', () => {
    // A standalone export has nothing on the other side to resolve `file:`.
    // The target is what the user wrote; the exporter does not invent a path it
    // cannot resolve.
    expect(orgToHtml('看 [[file:journal/attachments/a.png][截图]]')).toBe(
      '<p>看 file:journal/attachments/a.png</p>',
    );
  });

  it('marks tags and inline code', () => {
    expect(orgToHtml('note #work with =code=')).toBe(
      '<p>note <span class="tag">#work</span> with <code>code</code></p>',
    );
  });

  it('escapes user text instead of trusting it', () => {
    expect(orgToHtml('<img src="x">')).toBe('<p>&lt;img src=&quot;x&quot;&gt;</p>');
    // `=` is Org's verbatim markup, so this is markup, not a tag — and it is
    // still escaped on the way out.
    expect(orgToHtml('a =<b>= c')).toBe('<p>a <code>&lt;b&gt;</code> c</p>');
  });

  it('leaves out file keywords and property drawers', () => {
    expect(orgToHtml('#+TITLE: Inbox\n:PROPERTIES:\n:ID: abc\n:END:\nreal content')).toBe(
      '<p>real content</p>',
    );
  });

  it('keeps the text in a drawer a person wrote, without its markers', () => {
    const html = orgToHtml(
      [':LOGBOOK:', '- State "DONE" from "TODO" [2025-08-02 Sat 12:00]', ':END:'].join('\n'),
    );

    // The markers are Org's punctuation; the log is the user's text.
    expect(html).toContain('<section class="drawer"><p class="drawer-name">LOGBOOK</p>');
    // Escaped, because everything that reaches the document is.
    expect(html).toContain('State &quot;DONE&quot; from &quot;TODO&quot;');
    expect(html).not.toContain(':LOGBOOK:');
    expect(html).not.toContain(':END:');
  });

  it('keeps a drawer line that looks like metadata, because inside a drawer it is text', () => {
    const html = orgToHtml([':NOTES:', ':Note: something worth keeping', ':END:'].join('\n'));

    // The old reader dropped this line: it looks like `:KEY: value`, and only
    // the drawer it lives in says otherwise.
    expect(html).toContain(':Note: something worth keeping');
  });

  it('renders a headline inside a drawer as text, the way Org reads it', () => {
    const html = orgToHtml([':LOGBOOK:', '* Not a headline in here', ':END:'].join('\n'));

    expect(html).not.toContain('<h1>');
    expect(html).toContain('* Not a headline in here');
  });

  it('does not let a drawer that never closes lose the rest of the document', () => {
    const html = orgToHtml([':LOGBOOK:', 'first', 'second'].join('\n'));

    expect(html).toContain('first');
    expect(html).toContain('second');
  });

  it('gives a table the caption written above it', () => {
    const html = orgToHtml(
      ['#+CAPTION: Scores this term', '| Name | Score |', '|------+-------|'].join('\n'),
    );

    expect(html).toContain('<caption>Scores this term</caption>');
    // Where it belongs: inside the table, before its headings.
    expect(html.indexOf('<caption>')).toBeLessThan(html.indexOf('<thead>'));
  });

  it('keeps a caption that has no table under it', () => {
    expect(orgToHtml('#+CAPTION: A lonely caption\nprose')).toBe(
      '<p class="caption">A lonely caption</p>\n<p>prose</p>',
    );
  });

  it('does not honour attributes written in the text', () => {
    // Attributes in a note are text the user may not have written; honouring
    // them would hand the renderer to whatever the document says.
    const html = orgToHtml(['#+ATTR_HTML: :onclick alert(1)', '| a |', '|---|'].join('\n'));

    expect(html).not.toContain('onclick');
    expect(html).not.toContain('ATTR_HTML');
  });

  it('keeps an unsupported construct as text', () => {
    // F-OE-003 AC10: degrading is fine, losing content is not.
    expect(orgToHtml('{{{greet(John)}}}')).toBe('<p>{{{greet(John)}}}</p>');
  });

  it('renders a table, with its rule deciding the headings and alignment', () => {
    const html = orgToHtml(
      ['| Name  | Age |', '|-------+----:|', '| Alice |  30 |'].join('\n'),
    );

    expect(html).toContain('<table>');
    expect(html).toContain('<th>Name</th>');
    expect(html).toContain('<th style="text-align: right">Age</th>');
    expect(html).toContain('<td>Alice</td>');
    expect(html).toContain('<td style="text-align: right">30</td>');
    // The pipes are gone: the point of exporting a table is not to see them.
    expect(html).not.toContain('|');
  });

  it('renders a table that has no rule as rows without headings', () => {
    const html = orgToHtml(['| a | b |', '| c | d |'].join('\n'));

    expect(html).toContain('<tbody>');
    expect(html).not.toContain('<thead>');
  });

  it('keeps a table row from swallowing the paragraph after it', () => {
    const html = orgToHtml(['| a |', '', 'after'].join('\n'));

    expect(html).toContain('<td>a</td>');
    expect(html).toContain('<p>after</p>');
  });

  it('turns a reference into a citation and lists the definition', () => {
    const html = orgToHtml(['A sentence[fn:1].', '', '[fn:1] What it means.'].join('\n'));

    expect(html).toContain('<sup class="footnote-ref"><a href="#fn-1" id="fnref-1">1</a></sup>');
    expect(html).toContain('<li id="fn-1">What it means.</li>');
    // The definition is a footnote, not a paragraph that happens to say so.
    expect(html).not.toContain('<p>[fn:1] What it means.</p>');
  });

  it('number a reference by the definition order, not the label', () => {
    const html = orgToHtml(
      ['First[fn:alpha].', '', '[fn:alpha] A.', '[fn:beta] B.'].join('\n'),
    );

    expect(html).toContain('href="#fn-1"');
    expect(html).toContain('<li id="fn-2">B.</li>');
  });

  it('reads a definition whose text continues on the following lines', () => {
    const html = orgToHtml(
      ['See[fn:long].', '', '[fn:long] Starts here.', '  Continues here.'].join('\n'),
    );

    expect(html).toContain('Starts here. Continues here.');
  });

  it('handles a definition written where it is cited', () => {
    // `[fn:: text]` is its own definition, and Org numbers it.
    const html = orgToHtml('An inline note[fn:: written here].');

    expect(html).toContain('<sup class="footnote-ref">');
    expect(html).toContain('<li id="fn-1">written here</li>');
  });

  it('leaves a reference nothing defines as the user typed it', () => {
    // A link to nowhere is worse than a footnote that is merely spelled out.
    expect(orgToHtml('A dangling[fn:missing] note.')).toBe('<p>A dangling[fn:missing] note.</p>');
  });

  it('renders a horizontal rule', () => {
    expect(orgToHtml('-----')).toBe('<hr />');
  });
});

describe('buildHtmlDocument', () => {
  it('produces a standalone document', () => {
    const html = buildHtmlDocument({ title: 'OrgDown 日记', body: '<p>hi</p>' });

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>OrgDown 日记</title>');
    expect(html).toContain('<main><p>hi</p></main>');
    expect(html).toContain('<style>');
  });

  it('escapes the title', () => {
    expect(buildHtmlDocument({ title: '<b>x</b>', body: '' })).toContain(
      '<title>&lt;b&gt;x&lt;/b&gt;</title>',
    );
  });

  it('carries page rules, so the document prints as a PDF', () => {
    const html = buildHtmlDocument({ title: 'x', body: '' });

    // F-OI-001 AC5: the PDF path is the browser's print dialog, which only
    // respects the sheet size and margins the document declares.
    expect(html).toContain('@page { size: A4; margin: 18mm; }');
    expect(html).toContain('@media print');
    expect(html).toContain('break-inside: avoid');
  });
});

describe('named blocks (ADR-0018)', () => {
  it('draws an include that could not be expanded instead of dropping it', () => {
    /*
     * `ADR-0168`/`ADR-0169`: a document on its way here has had every
     * `#+INCLUDE:` expanded, so a surviving one is an include nobody could
     * resolve — and it is the one file keyword that means **content**. Dropping
     * it with the metadata would leave a published page missing a paragraph with
     * nothing saying so; other keywords stay out of the output.
     */
    const html = orgToHtml(
      ['开头。', '', '#+INCLUDE: "notes/gone.org"', '', '#+ATTR_HTML: :width 100', '', '结尾。'].join('\n'),
    );

    expect(html).toContain('<p class="include-missing">#+INCLUDE: &quot;notes/gone.org&quot;</p>');
    // Metadata is still metadata.
    expect(html).not.toContain('#+ATTR_HTML');
  });

  it('gives a named paragraph an id, and links a reference to it', () => {
    const html = orgToHtml(
      ['#+NAME: 间隔的那句话', '每次想起来都在加固那条路径。', '', '见 ((间隔的那句话))。'].join('\n'),
    );

    // The name is how the exported document is linked into: the keyword itself
    // is metadata and stays out of the output.
    expect(html).toContain('<p id="间隔的那句话">每次想起来都在加固那条路径。</p>');
    expect(html).toContain('<a class="block-ref" href="#间隔的那句话">间隔的那句话</a>');
    expect(html).not.toContain('#+NAME');
  });

  it('names a table too', () => {
    const html = orgToHtml(['#+NAME: 表一', '| 间隔 | 用处 |', '|------+------|'].join('\n'));

    expect(html).toContain('<table id="表一">');
  });

  it('keeps an unresolved name visible as a reference that leads nowhere', () => {
    const html = orgToHtml('见 ((没写过的名字))。');

    // The user wrote it, so the exported document says so rather than turning
    // it into a link that goes nowhere.
    expect(html).toContain('<span class="block-ref block-ref-unresolved">没写过的名字</span>');
    expect(html).not.toContain('href="#没写过的名字"');
  });

  it('reads Org’s own spelling of the same reference', () => {
    const html = orgToHtml(
      ['#+NAME: interval', 'A sentence.', '', '见 [[interval][那句]]。'].join('\n'),
    );

    expect(html).toContain('<a class="block-ref" href="#interval">那句</a>');
  });
});

describe('a name inside a source block', () => {
  it('stays code', () => {
    // Inside a block, `#+NAME:` is text a user is showing, not a name.
    const html = orgToHtml(['#+BEGIN_SRC org', '#+NAME: not-a-name', '#+END_SRC'].join('\n'));

    expect(html).toContain('#+NAME: not-a-name');
    expect(html).not.toContain('id="not-a-name"');
  });
});

/*
 * `#+TOC:` is the one file keyword that asks for content (`ADR-0155`): a
 * document that writes it is asking for a list of its own sections, where the
 * line stands.
 */
describe('#+TOC:', () => {
  it('writes a list of the document’s sections, linking to their ids', () => {
    const html = orgToHtml('#+TOC: 2\n\n* 为什么有效\n\n正文。\n\n** 间隔\n\n细节。\n');

    expect(html).toContain('<nav class="toc">');
    expect(html).toContain('<a href="#为什么有效">为什么有效</a>');
    expect(html).toContain('<a href="#间隔">间隔</a>');
    // The headings themselves still carry the ids the list points at.
    expect(html).toContain('<h1 id="为什么有效">');
    expect(html).toContain('<h2 id="间隔">');
  });

  it('stops at the depth the line asked for', () => {
    const text = '#+TOC: 1\n\n* 一\n\n** 二\n';

    expect(orgToHtml(text)).toContain('<a href="#一">');
    expect(orgToHtml(text)).not.toContain('<a href="#二">');
    // The section is still in the document; only the list leaves it out.
    expect(orgToHtml(text)).toContain('<h2 id="二">');
  });

  it('reads both of Org’s spellings, and the bare keyword', () => {
    const text = (line: string) => orgToHtml(`${line}\n\n* 一\n\n** 二\n`);

    expect(text('#+TOC: headlines 2')).toContain('<a href="#二">');
    expect(text('#+TOC:')).toContain('<a href="#二">');
    expect(text('#+TOC: headlines 1')).not.toContain('<a href="#二">');
  });

  it('nests the list the way the outline does', () => {
    // A skipped level is one step in, not a row for a heading that does not exist.
    const html = orgToHtml('#+TOC: 3\n\n* 一\n\n*** 三\n');

    expect(html).toMatch(/<li><a href="#一">一<\/a><ol><li><a href="#三">三<\/a><\/li><\/ol><\/li>/u);
  });

  it('leaves out a section whose name a block already spent', () => {
    /*
     * The same rule the renderer and the book's navigation share (`ADR-0018`,
     * `ADR-0118`): a row that links to an id the page does not carry is worse
     * than no row.
     */
    const html = orgToHtml(['#+TOC: 2', '', '#+NAME: 间隔', '| 表 |', '', '* 间隔', '正文。'].join('\n'));

    expect(html).not.toContain('<a href="#间隔">');
  });

  it('says nothing when the document has no sections', () => {
    const html = orgToHtml('#+TOC: 2\n\n只有一段散文。\n');

    expect(html).not.toContain('<nav class="toc">');
    expect(html).toContain('只有一段散文。');
  });

  /*
   * The other two lists Org knows (`ADR-0198`). What is numbered is measured,
   * not guessed: a caption is what earns a number, the count is the document's
   * own across sections, and an element with no address is listed without a
   * link.
   */
  describe('#+TOC: tables and listings:', () => {
    it('lists the captioned tables, and only those', () => {
      const html = orgToHtml(
        [
          '#+TOC: tables',
          '',
          '#+NAME: 有名字没有题',
          '| a |',
          '',
          '#+CAPTION: 第一张',
          '| b |',
          '',
          '| c |',
        ].join('\n'),
      );

      const list = /<nav class="toc tables">.*?<\/nav>/su.exec(html)?.[0] ?? '';

      expect(list).toContain('<h2>表格</h2>');
      // No `#+NAME:` above it, so there is nothing to link to — and Org leaves
      // that row unlinked for the same reason.
      expect(list).toContain('<li>表格 1: 第一张</li>');
      // The named table is in the document; it is simply not in this list.
      expect(list).not.toContain('有名字没有题');
    });

    it('links a row to the name the table carries', () => {
      const html = orgToHtml(
        ['#+TOC: tables', '', '#+NAME: 训练', '#+CAPTION: 训练记录', '| a |', '| 1 |'].join('\n'),
      );

      expect(html).toContain('<li><a href="#训练">表格 1: 训练记录</a></li>');
      expect(html).toContain('<table id="训练">');
    });

    it('numbers captioned tables across sections, as Org does', () => {
      const html = orgToHtml(
        [
          '#+TOC: tables',
          '',
          '* 甲节',
          '',
          '#+CAPTION: 甲表',
          '| a |',
          '',
          '* 乙节',
          '',
          '#+CAPTION: 乙表',
          '| b |',
        ].join('\n'),
      );

      expect(html).toContain('表格 1: 甲表');
      expect(html).toContain('表格 2: 乙表');
    });

    it('lets an uncaptioned table keep its number to itself', () => {
      // Measured against Emacs: the first table here is named but not captioned,
      // and the captioned one that follows is still `Table 1`.
      const html = orgToHtml(
        [
          '#+TOC: tables',
          '',
          '#+NAME: 没有题',
          '| a |',
          '',
          '#+CAPTION: 只有这张有题',
          '| b |',
        ].join('\n'),
      );

      expect(html).toContain('表格 1: 只有这张有题');
      expect(html).not.toContain('表格 2:');
    });

    it('lists source blocks as `#+TOC: listings` asks', () => {
      const html = orgToHtml(
        [
          '#+TOC: listings',
          '',
          '#+NAME: 例子',
          '#+CAPTION: 一段代码',
          '#+BEGIN_SRC js',
          'const a = 1;',
          '#+END_SRC',
          '',
          '#+BEGIN_SRC js',
          'const b = 2;',
          '#+END_SRC',
        ].join('\n'),
      );

      expect(html).toContain('<nav class="toc listings">');
      expect(html).toContain('<li><a href="#例子">代码 1: 一段代码</a></li>');
      expect(html).not.toContain('代码 2:');
    });

    it('does not number an example block as a listing', () => {
      // Org 9.8.7 numbers `src` blocks and not `example` blocks; measured.
      const html = orgToHtml(
        ['#+TOC: listings', '', '#+CAPTION: 一段例子', '#+BEGIN_EXAMPLE', 'raw', '#+END_EXAMPLE'].join(
          '\n',
        ),
      );

      expect(html).not.toContain('<nav class="toc listings">');
    });

    it('says nothing when nothing carries a caption', () => {
      const html = orgToHtml('#+TOC: tables\n\n| a |\n\n* 一\n');

      expect(html).not.toContain('<nav class="toc tables">');
      expect(html).toContain('<h1 id="一">');
    });

    it('still refuses a word Org does not know', () => {
      const html = orgToHtml('#+TOC: figures\n\n* 一\n');

      expect(html).not.toContain('<nav class="toc');
      expect(html).toContain('<h1 id="一">');
    });
  });

  it('is not a keyword inside a source block', () => {
    const html = orgToHtml('#+BEGIN_SRC org\n#+TOC: 2\n#+END_SRC\n\n* 一\n');

    expect(html).toContain('#+TOC: 2');
    expect(html).not.toContain('<nav class="toc">');
  });
});
