import { describe, expect, it } from 'vitest';
import { decodeEntities, htmlToOrg, tokenizeHtml } from './html';

describe('turning an exported page into a note', () => {
  it('takes the first level-one heading as the title', () => {
    const note = htmlToOrg('<html><body><h1>间隔重复</h1><p>忘记不是失败。</p></body></html>');

    expect(note.title).toBe('间隔重复');
    expect(note.body).toBe('忘记不是失败。');
  });

  it('maps the headings a page is built from', () => {
    expect(htmlToOrg('<h1>T</h1><h2>一节</h2><h3>更细</h3>').body).toBe('** 一节\n\n*** 更细');
  });

  it('maps paragraphs, lists and nesting', () => {
    const html = '<p>一段</p><ul><li>一</li><li>二<ul><li>内</li></ul></li></ul>';

    expect(htmlToOrg(html).body).toBe('一段\n\n- 一\n- 二\n  - 内');
  });

  it('numbers an ordered list, and restarts the count for the next one', () => {
    expect(htmlToOrg('<ol><li>甲</li><li>乙</li></ol><ol><li>丙</li></ol>').body).toBe(
      '1. 甲\n2. 乙\n\n1. 丙',
    );
  });

  it('maps a quote, and a source block with the language the class names', () => {
    const html =
      '<blockquote><p>引用</p></blockquote>' +
      '<pre><code class="language-emacs-lisp">(setq x 1)\n(setq y 2)</code></pre>';

    expect(htmlToOrg(html).body).toBe(
      '#+BEGIN_QUOTE\n引用\n#+END_QUOTE\n\n#+BEGIN_SRC emacs-lisp\n(setq x 1)\n(setq y 2)\n#+END_SRC',
    );
  });

  it('maps emphasis, links and rules', () => {
    const html =
      '<p><strong>粗</strong>、<em>斜</em>、<code>码</code>、' +
      '<a href="https://example.com">外链</a></p><hr>';

    expect(htmlToOrg(html).body).toBe('*粗*、/斜/、~码~、[[https://example.com][外链]]\n\n-----');
  });

  it('keeps a link with no text as a bare reference', () => {
    expect(htmlToOrg('<p><a href="https://example.com"></a></p>').body).toBe(
      '[[https://example.com]]',
    );
  });

  it('maps a table, with a rule under its first row', () => {
    const html =
      '<table><tr><th>间隔</th><th>用途</th></tr><tr><td>一天</td><td>当天</td></tr></table>';

    expect(htmlToOrg(html).body).toBe('| 间隔 | 用途 |\n|---+---|\n| 一天 | 当天 |');
  });

  it('reports an image rather than pretending the file came with it', () => {
    const note = htmlToOrg('<p><img src="img/a.png" alt="图"></p>');

    expect(note.body).toBe('[[img/a.png][图]]');
    // Lines are zero-based, the same as every other report this importer writes.
    expect(note.kept).toEqual([{ line: 0, reason: 'image', text: '<img src="img/a.png">' }]);
  });

  it('drops script and style content, and says that it did', () => {
    const note = htmlToOrg(
      '<style>body { color: red }</style><script>alert(1)</script><p>正文</p>',
    );

    expect(note.body).toBe('正文');
    // Silently dropping somebody's content is the one thing a migrator must not
    // do, even when the content is code.
    expect(note.kept.map((entry) => entry.reason)).toEqual(['dropped', 'dropped']);
  });

  it('keeps the words of an embedded element and reports the element', () => {
    const note = htmlToOrg('<video src="a.mp4">这段文字还在</video>');

    expect(note.body).toBe('这段文字还在');
    expect(note.kept).toEqual([{ line: 0, reason: 'embedded', text: '<video>' }]);
  });

  it('reports a form control, and keeps the label around it', () => {
    const note = htmlToOrg('<form><label>邮箱</label><input name="e"></form>');

    expect(note.body).toBe('邮箱');
    expect(note.kept.map((entry) => entry.reason)).toEqual(['html', 'html']);
  });

  it('decodes the entities a page is written with', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &#8212; &#x2014; &nbsp;end')).toBe(
      'a & b <c> — —  end',
    );
    // Something that is not an entity stays as it was typed.
    expect(decodeEntities('&notanentity; &')).toBe('&notanentity; &');
  });

  it('reads a page that is only text, and one that is only markup', () => {
    expect(htmlToOrg('just words').body).toBe('just words');
    expect(htmlToOrg('<html><body></body></html>').body).toBe('');
  });

  it('tokenizes tags, text and comments without pretending to be a browser', () => {
    const tokens = tokenizeHtml('a<!-- note --><p class="x">b</p><br/>');

    expect(tokens).toEqual([
      { kind: 'text', offset: 0, text: 'a' },
      { kind: 'open', offset: 14, name: 'p', attrs: { class: 'x' }, selfClosing: false },
      /* `<p class="x">` is thirteen characters, so the text begins at 27. */
      { kind: 'text', offset: 27, text: 'b' },
      { kind: 'close', offset: 28, name: 'p' },
      { kind: 'open', offset: 32, name: 'br', attrs: {}, selfClosing: true },
    ]);
  });
});
