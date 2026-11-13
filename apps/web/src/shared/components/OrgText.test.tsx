import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NoteNameProvider } from '@/shared/lib/org/NoteNameProvider';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import OrgText from './OrgText';
import { headingClassFor } from './org-heading';

describe('OrgText structure', () => {
  it('draws a list as items rather than as dashes', () => {
    render(<OrgText content={'- 牛奶\n- 鸡蛋'} />);

    expect(screen.getByText('牛奶')).toBeInTheDocument();
    expect(screen.getAllByText('•')).toHaveLength(2);
    expect(screen.queryByText('- 牛奶')).not.toBeInTheDocument();
  });

  it('keeps an ordered list numbered, and nesting indented', () => {
    render(<OrgText content={'1. 第一件\n   - 子项'} />);

    expect(screen.getByText('第一件')).toBeInTheDocument();
    expect(screen.getByText('1.')).toBeInTheDocument();
    expect(screen.getByText('子项')).toBeInTheDocument();
  });

  it('draws a document in the face it is written in, and a summary in the interface’s', () => {
    const { container, rerender } = render(<OrgText content={'一段话'} />);

    // A summary in a list is part of the interface.
    expect(container.firstElementChild?.classList.contains('font-content')).toBe(true);
    expect(container.firstElementChild?.classList.contains('font-content-serif')).toBe(false);

    // A document keeps the face its editor uses, so opening it for writing does
    // not change the type (`ADR-0289`).
    rerender(<OrgText content={'一段话'} face="document" />);
    expect(container.firstElementChild?.classList.contains('font-content-serif')).toBe(true);
  });

  it('draws a table as a table, with the row above the rule as its header', () => {
    render(<OrgText content={'| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |'} />);

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveClass('min-w-full', 'border-collapse');
    expect(screen.getByRole('table').parentElement).toHaveClass(
      'max-w-full',
      'overflow-x-auto',
    );
    expect(screen.getByRole('columnheader', { name: '名字' })).toHaveClass(
      'border-border-default',
    );
    expect(screen.getByRole('cell', { name: '甲' })).toHaveClass('border-border-subtle');
    expect(screen.getByRole('cell', { name: '甲' })).not.toHaveClass('border-subtle');
    // The rule is a rule, not a row of dashes.
    expect(screen.queryByText(/---/)).not.toBeInTheDocument();
  });

  it('keeps a table copy control above the table rather than over its header', () => {
    render(<OrgText content={'| 名字 | 数 |\n|------+---:|\n| 甲 | 1 |'} />);

    const copy = screen.getByRole('button', { name: '复制这张表' });
    expect(copy.parentElement).toHaveAttribute('data-table-copy');
    expect(copy.parentElement).toHaveClass('flex', 'justify-end');
    expect(copy.parentElement).not.toHaveClass('absolute');
  });

  it('draws a quote as a quote, without its markers', () => {
    render(<OrgText content={'#+BEGIN_QUOTE\n引用一句\n#+END_QUOTE'} />);

    expect(screen.getByText('引用一句')).toBeInTheDocument();
    expect(screen.getByText('引用一句').closest('blockquote')).toHaveClass(
      'border-border-subtle',
    );
    expect(screen.getByText('引用一句').closest('blockquote')).not.toHaveClass(
      'border-subtle',
    );
    expect(screen.queryByText(/#\+BEGIN_QUOTE/)).not.toBeInTheDocument();
  });

  it('draws a source block as code, without its markers', () => {
    render(<OrgText content={'#+BEGIN_SRC python\nprint(1)\n#+END_SRC'} />);

    expect(screen.getByText('print(1)')).toBeInTheDocument();
    expect(screen.queryByText(/#\+BEGIN_SRC/)).not.toBeInTheDocument();
  });

  it('draws a heading as a heading, without its stars', () => {
    const { container } = render(<OrgText content={'** 怎么安排\n  正文'} />);

    /*
     * Reading shows the document, not the syntax (`ADR-0057`): the stars are
     * gone and the level is carried by the size of the type — the same six steps
     * the editor draws, from one list.
     */
    const title = screen.getByText('怎么安排');
    expect(title).toBeInTheDocument();
    expect(container.textContent).not.toContain('**');
    expect(title.parentElement).toHaveClass(...headingClassFor(2).split(' '));
    expect(container.firstElementChild).toHaveClass('dark:text-text-soft');
    expect(title.parentElement).toHaveClass('text-text-primary');
    // The line is still one element, so a section link still lands on it.
    expect(screen.getByText('正文')).toBeInTheDocument();
  });

  it('matches the editor line inset on prose, but not on a heading', () => {
    const { container } = render(<OrgText content={'** 标题\n\n正文'} />);

    const heading = container.querySelector<HTMLElement>('[data-org-line="0"]');
    const prose = container.querySelector<HTMLElement>('[data-org-line="2"]');

    expect(heading?.style.paddingBlock).toBe('');
    expect(prose?.style.paddingBlock).toBe('0.08em');
  });

  it('uses the editor fallback rhythm around headings without blank lines', () => {
    const { container } = render(<OrgText content={'前言\n** 标题\n正文'} />);

    const heading = container.querySelector<HTMLElement>('[data-org-line="1"]');
    expect(heading?.style.paddingTop).toBe(
      'calc(var(--text-content) * 1.18 * 0.62)',
    );
    expect(heading?.style.paddingBottom).toBe(
      'calc(var(--text-content) * 1.18 * 0.28)',
    );
  });

  it('lets authored blank lines and drawers own the heading gap', () => {
    const { container, rerender } = render(<OrgText content={'** 标题\n\n正文'} />);
    const blankHeading = container.querySelector<HTMLElement>('[data-org-line="0"]');
    expect(blankHeading?.style.paddingTop).toBe('');
    expect(blankHeading?.style.paddingBottom).toBe('');

    rerender(<OrgText content={':PROPERTIES:\n:OWNER: 我\n:END:\n** 标题\n:LOGBOOK:\n:END:'} />);
    const drawerHeading = container.querySelector<HTMLElement>('[data-org-line="3"]');
    expect(drawerHeading?.style.paddingBottom).toBe('');
  });

  it('draws a property drawer as what it says, not as its own wrapping', () => {
    render(
      <OrgText content={':PROPERTIES:\n:CUSTOM_ID: schedule\n:OWNER: 我\n:END:\n正文'} />,
    );

    expect(screen.getByText('CUSTOM_ID')).toBeInTheDocument();
    expect(screen.getByText('schedule')).toBeInTheDocument();
    expect(screen.getByText('OWNER')).toBeInTheDocument();
    // The delimiters are the drawer's punctuation, not its contents.
    expect(screen.queryByText(':PROPERTIES:')).not.toBeInTheDocument();
    expect(screen.queryByText(':END:')).not.toBeInTheDocument();
    expect(screen.getByText('正文')).toBeInTheDocument();
  });

  it('draws a keyword, a priority and a tag as the values they are', () => {
    const { container } = render(
      <OrgText content={'* TODO [#A] 写报告 :方法:工作:'} />,
    );

    /*
     * A keyword is a state and a tag is a label, so both are chips rather than
     * words in the heading (`ADR-0058`) — the same trade `org-modern` makes
     * inside Emacs (R33).
     */
    expect(screen.getByText('TODO')).toBeInTheDocument();
    expect(screen.getByText('TODO').className).toContain('text-semantic-todo');
    // Org's brackets are punctuation; the chip says `#A`, which is what the
    // task board calls the same priority.
    expect(screen.getByText('#A')).toBeInTheDocument();
    // A headline's tags are the names; the colons around them are the list's
    // punctuation, and the closing one belongs to nobody.
    expect(screen.getByText('#方法')).toBeInTheDocument();
    expect(screen.getByText('#工作')).toBeInTheDocument();
    expect(screen.getByText('#方法').className).toContain('bg-bg-ui');
    expect(container.textContent).not.toContain(':方法');
    expect(screen.getByText('写报告')).toBeInTheDocument();
  });

  it('keeps the hash on a hashtag, because that is how the rest of the app writes one', () => {
    render(<OrgText content={'读完了 #读书'} />);

    // The note card, the search results and the timeline all say `#读书`; a chip
    // that dropped the `#` would be a fourth spelling.
    expect(screen.getByText('#读书')).toBeInTheDocument();
  });

  it('draws a heading tag list as the same #tag the editor writes', () => {
    const { container } = render(
      <OrgText content={'** 和客户对了一遍需求 #会议 :待跟进:'} />,
    );

    expect(screen.getByText('#会议')).toBeInTheDocument();
    expect(screen.getByText('#待跟进')).toBeInTheDocument();
    expect(container.textContent).toBe('和客户对了一遍需求 #会议 #待跟进');
  });

  it('draws a planning line as when something happens', () => {
    const { container } = render(
      <OrgText content={'* TODO 交报告\n  DEADLINE: <2999-09-21 Mon +1w>'} />,
    );

    /*
     * The task list has been saying dates in words for a while, from
     * `describeDue`; the reading surface says it the same way, from the same
     * function (`ADR-0058`). The raw line is what it replaces.
     */
    expect(screen.getByText(/截止 9月21日/)).toBeInTheDocument();
    expect(screen.getByText('重复 +1w')).toBeInTheDocument();
    expect(container.textContent).not.toContain('DEADLINE:');
    expect(container.textContent).not.toContain('<2999-09-21');
  });

  it('says a deadline is late, and does not count down to one that is not', () => {
    /*
     * "还有 N 天" is a question about today, and the agenda is the surface that
     * answers it: a note read in a month must not quote a number it no longer
     * means. Being late is a fact about the date itself, so it is still said.
     */
    const { container } = render(
      <OrgText content={'DEADLINE: <1999-09-21 Tue> SCHEDULED: <2999-09-18 Fri>'} />,
    );

    expect(screen.getByText(/逾期/)).toBeInTheDocument();
    expect(container.textContent).not.toContain('还有');
  });

  it('leaves a drawer that is not properties as it was written', () => {
    /*
     * A logbook is a record of what happened, not a list of properties: drawing
     * its clock lines as a key/value panel would be inventing a structure nobody
     * wrote.
     */
    render(<OrgText content={':LOGBOOK:\nCLOCK: [2026-09-14 Mon 09:00]--[09:30]\n:END:'} />);

    expect(screen.getByText(/CLOCK:/)).toBeInTheDocument();
  });

  it('draws a streamed drawer as the same compact source the editor folds', () => {
    const { container } = render(
      <OrgText
        compactSourceBlocks
        content={':LOGBOOK:\nCLOCK: [2026-09-14 Mon 09:00]--[09:30]\n:END:'}
      />,
    );

    expect(
      screen.getByText(':LOGBOOK:').closest('[data-org-compact-source]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain('CLOCK:');
    expect(container.textContent).not.toContain(':END:');
  });

  it('draws a source block as the language it names', async () => {
    const { container } = render(<OrgText content={'#+BEGIN_SRC python\n# a remark\n#+END_SRC'} />);

    /*
     * The same grammar the editor colours with, and the same module deciding
     * what a remark looks like (`ADR-0052`): reading a note and editing it
     * cannot disagree about whether a comment is a comment.
     */
    await waitFor(() => {
      expect(container.querySelector('.text-syntax-comment')?.textContent).toBe('# a remark');
    });
    expect(container.querySelector('code')?.textContent).toBe('# a remark');
  });

  it('still marks a tag inside a table cell', () => {
    render(<OrgText content={'| 名字 |\n|------|\n| #读书 |'} />);

    expect(screen.getByText('#读书')).toBeInTheDocument();
  });
});

describe('OrgText markup', () => {
  it('draws emphasis as what it means, without its markers', () => {
    render(<OrgText content="这是 *加粗* 的字" />);

    /*
     * The markers are how emphasis is spelled. This surface shows the meaning,
     * exactly as it shows a link's label instead of its target; the editor is
     * where the markers stay visible, because that is where the text is being
     * written.
     */
    expect(screen.getByText('加粗')).toHaveClass('font-semibold');
    expect(screen.queryByText('*加粗*')).not.toBeInTheDocument();
  });

  it('draws the other three kinds with type', () => {
    render(<OrgText content="a /斜/ b _下_ c +删+ d" />);

    expect(screen.getByText('斜')).toHaveClass('italic');
    expect(screen.getByText('下')).toHaveClass('underline');
    expect(screen.getByText('删')).toHaveClass('line-through');
  });

  it('draws a code span without its delimiters', () => {
    // The chip's background is what says "this is literal"; the `=` is
    // punctuation, and the exporter has always left it out.
    render(<OrgText content="用 =const x= 就好" />);

    expect(screen.getByText('const x')).toHaveClass('font-mono');
    expect(screen.queryByText('=const x=')).not.toBeInTheDocument();
  });

  it('leaves prose that only looks like markup alone', () => {
    // Org only calls it markup when the marker is properly surrounded
    // (`org-syntax` §5.17), and a renderer that guessed would be editing the
    // user's sentence on screen.
    render(<OrgText content="苹果 5 * 3 元一个" />);

    expect(screen.getByText('苹果 5 * 3 元一个')).toBeInTheDocument();
  });
});

describe('OrgText links', () => {
  it('opens a web link in a new tab', () => {
    render(<OrgText content="see [[https://example.com][Example]]" />);

    const link = screen.getByRole('link', { name: 'Example' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    // A note is the user's material; a link out of it must not take the app's
    // own tab with it.
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
  });

  it('makes a URL somebody typed as itself pressable too', () => {
    /*
     * Org draws plain links as links (`ADR-0211`), and the sentence keeps its
     * own punctuation: the comma after the address is text, not part of the
     * href.
     */
    render(<OrgText content="见 https://example.com/a, 就这样" />);

    const link = screen.getByRole('link', { name: 'https://example.com/a' });
    expect(link).toHaveAttribute('href', 'https://example.com/a');
    expect(link).toHaveAttribute('target', '_blank');
    // And the rest of the sentence is still there, punctuation included.
    expect(screen.getByText(/, 就这样/)).toBeInTheDocument();
  });

  it('makes a `mailto:` typed as itself pressable too', () => {
    // Org's plain links include it, and this application can open the scheme
    // (`ADR-0215`); the sentence around it is untouched.
    render(<OrgText content="写给我写 mailto:me@example.com, 谢谢" />);

    const link = screen.getByRole('link', { name: 'mailto:me@example.com' });
    expect(link).toHaveAttribute('href', 'mailto:me@example.com');
    expect(screen.getByText(/, 谢谢/)).toBeInTheDocument();
  });

  it('hands an internal reference to the caller', async () => {
    const onOpenReference = vi.fn();
    const user = userEvent.setup();
    render(
      <OrgText
        content="as noted in [[orgdown://note/reading][Reading notes]]"
        onOpenReference={onOpenReference}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Reading notes' }));

    expect(onOpenReference).toHaveBeenCalledWith('orgdown://note/reading');
  });

  it('reads a bare name as a note of that name, when no block took it', async () => {
    /*
     * `ADR-0151`: `[[间隔重复]]` is how somebody with an Org vault points at a
     * document of their own. It becomes the reference this application writes
     * for that note — so the click handler, the hover preview and the graph all
     * treat the two spellings the same.
     */
    const onOpenReference = vi.fn();
    const user = userEvent.setup();
    render(<OrgText content="见 [[间隔重复]] 与 [[Reading notes][那篇英文的]]。" onOpenReference={onOpenReference} />);

    const link = screen.getByRole('button', { name: '间隔重复' });
    expect(link).toHaveAttribute('data-org-link', 'orgdown://note/间隔重复');
    await user.click(link);

    /*
     * The word the link was written with travels with the click: the page it
     * lands on may offer to create that note, and the title should be what the
     * user typed (`F-OE-009` AC-OE-009.1).
     */
    expect(onOpenReference).toHaveBeenLastCalledWith('orgdown://note/间隔重复', '间隔重复');

    await user.click(screen.getByRole('button', { name: '那篇英文的' }));
    expect(onOpenReference).toHaveBeenLastCalledWith('orgdown://note/reading-notes', 'Reading notes');
  });

  it('takes the workspace’s word for which note a name is', async () => {
    /*
     * `ADR-0153`: a name is looked up in the notes, so `[[读书笔记]]` points at
     * the file whose title that is — even when the file is named something else.
     * The surface asks the provider above it, because a component that draws
     * text does not hold the workspace.
     */
    const onOpenReference = vi.fn();
    const user = userEvent.setup();
    render(
      <NoteNameProvider
        lookup={{
          slugOf: () => 'notes-about-reading',
          has: () => true,
          titleOf: () => '读书笔记',
          subtitleOf: () => null,
        }}
      >
        <OrgText content="见 [[读书笔记]]。" onOpenReference={onOpenReference} />
      </NoteNameProvider>,
    );

    const link = screen.getByRole('button', { name: '读书笔记' });
    expect(link).toHaveAttribute('data-org-link', 'orgdown://note/notes-about-reading');
    await user.click(link);

    expect(onOpenReference).toHaveBeenLastCalledWith(
      'orgdown://note/notes-about-reading',
      '读书笔记',
    );
  });

  it('shows a reference with no description as link text', () => {
    render(<OrgText content="[[orgdown://journal/abc]]" />);

    // Without a handler the reference is still shown, just not activated: the
    // reading surface must never hide what the user typed.
    expect(screen.getByText('orgdown://journal/abc')).toBeInTheDocument();
  });

  it('hands a media attachment to the renderer that can draw it', () => {
    const renderAttachment = vi.fn(() => <span>图</span>);
    render(
      <OrgText
        content="看这张 [[file:journal/attachments/a.png][截图]]"
        renderAttachment={renderAttachment}
      />,
    );

    expect(renderAttachment).toHaveBeenCalledWith('journal/attachments/a.png', '截图');
    // The link's text is replaced by what it stands for, not shown twice.
    expect(screen.queryByText('截图')).not.toBeInTheDocument();
  });

  it('keeps a file we cannot draw as text, rather than as blank space', () => {
    // A `.docx` is an attachment too; there is just nothing to render for it.
    render(
      <OrgText
        content="[[file:journal/attachments/notes.docx][草稿]]"
        renderAttachment={vi.fn(() => null)}
      />,
    );

    expect(screen.getByText('草稿')).toBeInTheDocument();
  });

  it('draws a paper where it is quoted', () => {
    /*
     * `F-OE-006` US1: a PDF is the one attachment that is *read* rather than
     * looked at, and the reader draws it in place — the paragraph keeps its own
     * line and the document is handed to the host, which knows how to show a
     * file (`ADR-0088`).
     */
    const drawn = vi.fn(() => <span>讲义</span>);
    render(<OrgText content="见 [[file:journal/attachments/handout.pdf][讲义]]" renderAttachment={drawn} />);

    expect(drawn).toHaveBeenCalledWith('journal/attachments/handout.pdf', '讲义');
  });

  it('never turns a dangerous scheme into a link', () => {
    render(<OrgText content="[[javascript:alert(1)][click me]]" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    // The label is shown, the target is not reproduced, and nothing is clickable.
    expect(screen.getByText('click me')).toBeInTheDocument();
    expect(screen.queryByText(/javascript:/)).not.toBeInTheDocument();
  });

  it('renders a link-shaped token with no target as text', () => {
    render(<OrgText content="[[]]" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('[[]]')).toBeInTheDocument();
  });
});

describe('named blocks', () => {
  const note = [
    '#+NAME: 间隔的那句话',
    '每次"想起来"都在加固那条路径。',
    '',
    '见 ((间隔的那句话))。',
  ].join('\n');

  it('makes a reference to a named block clickable', async () => {
    const onOpenBlock = vi.fn();
    const user = userEvent.setup();
    render(<OrgText content={note} onOpenBlock={onOpenBlock} />);

    // The reference is drawn as its name: the brackets are spelling, not text.
    const reference = screen.getByRole('button', { name: '间隔的那句话' });
    await user.click(reference);

    expect(onOpenBlock).toHaveBeenCalledWith('间隔的那句话');
  });

  it('says so when a name leads nowhere in this document', () => {
    render(<OrgText content="见 ((没写过的名字))。" />);

    // The user wrote it, so it keeps its place and admits it leads nowhere.
    expect(screen.getByTitle('没有叫「没写过的名字」的块')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '没写过的名字' })).not.toBeInTheDocument();
  });

  it('resolves Org’s own spelling, `[[name]]`, before dismissing the target', async () => {
    const onOpenBlock = vi.fn();
    const user = userEvent.setup();
    render(
      <OrgText
        content={'#+NAME: interval\n\nA sentence.\n\n见 [[interval][那句]]。'}
        onOpenBlock={onOpenBlock}
      />,
    );

    await user.click(screen.getByRole('button', { name: '那句' }));

    /*
     * The block wins the name it took (`ADR-0018`): a note called `interval`
     * elsewhere in the workspace is not what this document pointed at.
     */
    expect(onOpenBlock).toHaveBeenCalledWith('interval');
    expect(screen.getByRole('button', { name: '那句' })).not.toHaveAttribute('data-org-link');
  });

  it('falls back to a note of that name when the block is not there', () => {
    // Same spelling, no `#+NAME:` block: the name is a note (`ADR-0151`).
    render(
      <OrgText
        content={'见 [[interval][那句]]。'}
        onOpenReference={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: '那句' })).toHaveAttribute(
      'data-org-link',
      'orgdown://note/interval',
    );
  });

  it('leaves a bare name that names nothing as plain text', () => {
    // A target we will not act on stays text, exactly as before.
    render(<OrgText content="见 [[没有的名字]]。" />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('没有的名字')).toBeInTheDocument();
  });

  it('draws a reference in a document that has no blocks at all', () => {
    // Nothing to resolve against, so nothing pretends to be one.
    render(<OrgText content="((间隔))" />);

    expect(screen.getByTitle('没有叫「间隔」的块')).toBeInTheDocument();
  });

  it('draws the player straight away when the workspace asks for that', async () => {
    /*
     * 常驻 (`F-OE-006` AC9, `ADR-0216`): the reader's own choice, and the one
     * that costs a request to the provider the moment the note opens — which is
     * exactly why it is not the default.
     */
    const user = userEvent.setup();
    const Inline = () => {
      const { updateSettings } = useWorkspace();
      return (
        <button
          type="button"
          onClick={() => {
            void updateSettings({ previewMode: 'inline' });
          }}
        >
          设成常驻
        </button>
      );
    };

    render(
      <WorkspaceProvider>
        <Inline />
        <OrgText content={'https://youtu.be/dQw4w9WgXcQ'} />
      </WorkspaceProvider>,
    );
    // The card first, because the workspace has not been changed yet.
    expect(document.querySelector('iframe')).toBeNull();
    await user.click(screen.getByRole('button', { name: '设成常驻' }));

    const frame = await screen.findByTitle(/YouTube：/u);
    expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('draws a line that is only a video address as a card that has not loaded anything', () => {
    render(<OrgText content={'https://youtu.be/dQw4w9WgXcQ'} />);

    /*
     * The card is the whole point (`ADR-0095`): the address is recognised, named
     * and offered, and **no frame exists** — opening a note must not tell a
     * video service that it was opened.
     */
    expect(screen.getByText('YouTube 视频')).toBeInTheDocument();
    expect(screen.getByText('播放前不会连网')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('plays from the no-cookie host once the reader asks', async () => {
    const user = userEvent.setup();
    render(<OrgText content={'https://www.youtube.com/watch?v=dQw4w9WgXcQ'} />);

    await user.click(screen.getByRole('button', { name: /YouTube 视频/ }));

    const frame = document.querySelector('iframe');
    expect(frame?.getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    // A player is a third party's application: it gets what it needs, and the
    // frame cannot open a page of its own over the note.
    expect(frame?.getAttribute('sandbox')).toContain('allow-scripts');
    expect(frame?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('does not turn a video address inside a sentence into a player', () => {
    render(<OrgText content={'看这个 https://youtu.be/dQw4w9WgXcQ 很有意思'} />);

    /*
     * Rewriting part of a sentence into a player would change what the sentence
     * says: only an address *standing on its own line* is an embed. The address
     * **is** a link (`ADR-0211`: Org draws plain links as links, and this used to
     * be the boundary that kept prose from changing — it is now a link and still
     * not a card).
     */
    expect(screen.getByRole('link', { name: 'https://youtu.be/dQw4w9WgXcQ' })).toBeInTheDocument();
    expect(screen.getByText(/看这个/)).toBeInTheDocument();
    expect(screen.queryByText('YouTube 视频')).not.toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
  });

  describe('values drawn as shapes', () => {
    it('spells a moment out, keeping the day and the clock it named', () => {
      render(<OrgText content={'开会 <2026-09-21 Mon 09:12>'} renderValues />);

      expect(screen.getByText('2026年9月21日 周一 09:12')).toBeInTheDocument();
      // The spelling is gone from the screen, and it is the *spelling*: what the
      // stamp said is all still there.
      expect(screen.queryByText(/2026-09-21/)).not.toBeInTheDocument();
    });

    it('leaves a moment as written until the workspace asks for shapes', () => {
      render(<OrgText content={'开会 <2026-09-21 Mon 09:12>'} />);

      expect(screen.getByText('<2026-09-21 Mon 09:12>')).toBeInTheDocument();
    });

    it('keeps the spelling of a moment that says more than the moment', () => {
      // `+1w` has nowhere to go in a spoken form, so the stamp stays as written
      // rather than losing a fact the author put there (`ADR-0257`).
      render(<OrgText content={'跑步 <2026-09-21 Mon +1w>'} renderValues />);

      expect(screen.getByText('<2026-09-21 Mon +1w>')).toBeInTheDocument();
    });

    it('draws a document’s properties as metadata, whoever is drawing it', () => {
      render(<OrgText content={'* 一篇文稿\n:PROPERTIES:\n:SINCE: 2019\n:END:'} />);

      expect(screen.getByText('SINCE')).toBeInTheDocument();
      expect(screen.getByText('2019')).toBeInTheDocument();
      expect(screen.queryByText(':PROPERTIES:')).not.toBeInTheDocument();
    });
  });
});
