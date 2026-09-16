import { describe, expect, it } from 'vitest';
import { parseQuery, queryDocuments, type QueryDocument } from './query.ts';

const TODAY = '2026-09-14';

/**
 * Builds a document.
 * @param id - Identifier.
 * @param fields - Everything else.
 * @returns The document.
 */
const doc = (id: string, fields: Partial<QueryDocument> = {}): QueryDocument => ({
  id,
  title: id,
  text: fields.text ?? '',
  ...fields,
});

describe('title: and path:', () => {
  const documents: readonly QueryDocument[] = [
    doc('a', { title: '间隔重复', path: 'notes/interval-repetition.org', text: '内容' }),
    doc('b', { title: '读书笔记', path: 'notes/reading.org', text: '内容' }),
    doc('c', { title: '9月14日 09:12', path: 'journal/2026/2026-09-14.org', text: '内容' }),
  ];

  const run = (query: string): readonly string[] =>
    queryDocuments(documents, query, { today: TODAY }).map((match) => match.id);

  it('matches a piece of a title, wherever it is', () => {
    expect(run('title:重复')).toEqual(['a']);
    expect(run('title:读书')).toEqual(['b']);
  });

  it('matches where a document lives, and an entry by its bucket file', () => {
    // Several entries share one bucket file, so this asks "what is in that
    // file" — which is a question people ask (`ADR-0049`).
    expect(run('path:2026-09')).toEqual(['c']);
    expect(run('path:notes/reading.org')).toEqual(['b']);
    expect(run('path:reading')).toEqual(['b']);
  });

  it('says why a title or a path matched', () => {
    // Neither is a line of the body, so the explanation is the title, or the
    // address itself.
    expect(queryDocuments(documents, 'title:重复', { today: TODAY })[0]?.snippet).toBe('间隔重复');
    expect(queryDocuments(documents, 'path:2026-09', { today: TODAY })[0]?.snippet).toBe(
      'journal/2026/2026-09-14.org',
    );
  });

  it('matches nothing when the caller does not know where a document lives', () => {
    // A host that never said where a document is gets no matches rather than a
    // guess made from its id.
    expect(run('path:notes')).toEqual(['a', 'b']);
    expect(
      queryDocuments([doc('x', { title: '没有路径' })], 'path:notes', { today: TODAY }),
    ).toEqual([]);
  });

  it('combines with the rest of the language', () => {
    expect(run('title:笔记 or path:2026-09')).toEqual(['b', 'c']);
    expect(run('-path:notes')).toEqual(['c']);
  });
});

describe('parseQuery', () => {
  it('separates the words from the filters', () => {
    expect(parseQuery('采购 tag:work due:week')).toEqual({
      node: {
        kind: 'and',
        nodes: [
          { kind: 'text', value: '采购' },
          { kind: 'filter', filter: { field: 'tag', value: 'work', negated: false } },
          { kind: 'filter', filter: { field: 'due', value: 'week', negated: false } },
        ],
      },
      filters: [
        { field: 'tag', value: 'work', negated: false },
        { field: 'due', value: 'week', negated: false },
      ],
      plain: false,
    });
  });

  it('reads negation', () => {
    expect(parseQuery('-tag:archive').filters).toEqual([
      { field: 'tag', value: 'archive', negated: true },
    ]);
  });

  it('is case-insensitive about the field and the value', () => {
    expect(parseQuery('TODO:Open').filters).toEqual([
      { field: 'todo', value: 'open', negated: false },
    ]);
  });

  it('leaves a token it does not understand as a word', () => {
    /*
     * A typo has to degrade into a search for what was typed. Silently
     * filtering everything out would leave the user staring at no results with
     * nothing to fix.
     */
    const word = (value: string) => ({
      node: { kind: 'text', value },
      filters: [],
      plain: true,
    });

    expect(parseQuery('todo:someday')).toEqual(word('todo:someday'));
    expect(parseQuery('colour:blue')).toEqual(word('colour:blue'));
    expect(parseQuery('after:yesterday')).toEqual(word('after:yesterday'));
    expect(parseQuery('会议 14:00')).toEqual(word('会议 14:00'));
  });

  it('keeps words written next to each other as one phrase', () => {
    // What they meant before `or` existed, and the stricter reading.
    expect(parseQuery('会议 记录')).toEqual({
      node: { kind: 'text', value: '会议 记录' },
      filters: [],
      plain: true,
    });
  });

  it('disjoins with `or`', () => {
    expect(parseQuery('tag:work or tag:home').node).toEqual({
      kind: 'or',
      nodes: [
        { kind: 'filter', filter: { field: 'tag', value: 'work', negated: false } },
        { kind: 'filter', filter: { field: 'tag', value: 'home', negated: false } },
      ],
    });
  });

  it('groups with parentheses, and binds them by position', () => {
    const { node } = parseQuery('(tag:work or tag:home) todo:open');

    expect(node).toEqual({
      kind: 'and',
      nodes: [
        {
          kind: 'or',
          nodes: [
            { kind: 'filter', filter: { field: 'tag', value: 'work', negated: false } },
            { kind: 'filter', filter: { field: 'tag', value: 'home', negated: false } },
          ],
        },
        { kind: 'filter', filter: { field: 'todo', value: 'open', negated: false } },
      ],
    });
  });

  it('negates a whole group', () => {
    expect(parseQuery('-(tag:work or tag:home)').node).toEqual({
      kind: 'not',
      node: {
        kind: 'or',
        nodes: [
          { kind: 'filter', filter: { field: 'tag', value: 'work', negated: false } },
          { kind: 'filter', filter: { field: 'tag', value: 'home', negated: false } },
        ],
      },
    });
  });

  it('negates a word', () => {
    // `-word` used to be a search for the literal `-word`, which nobody wanted.
    expect(parseQuery('-草稿').node).toEqual({
      kind: 'not',
      node: { kind: 'text', value: '草稿' },
    });
  });

  it('reads a property filter, with or without a value', () => {
    expect(parseQuery('prop:CAPTURED_APP').filters).toEqual([
      { field: 'prop', value: 'captured_app', negated: false },
    ]);
    expect(parseQuery('prop:CAPTURED_WINDOW=维基百科').filters).toEqual([
      { field: 'prop', value: 'captured_window=维基百科', negated: false },
    ]);
  });

  it('falls back to a phrase when the query cannot be read', () => {
    // A half-typed group has to degrade into a search for what was typed, not
    // into an empty screen the user cannot explain.
    for (const broken of ['(tag:a', 'tag:a or', 'tag:a )']) {
      expect(parseQuery(broken).plain).toBe(true);
      expect(parseQuery(broken).filters).toEqual([]);
    }
    expect(parseQuery('(tag:a').node).toEqual({ kind: 'text', value: '(tag:a' });
  });
});

describe('queryDocuments', () => {
  const documents = [
    doc('a', {
      title: '周报',
      kind: 'journal',
      day: '2026-09-10',
      text: '这周的重点 #work\n- [ ] 写总结',
      tags: ['work'],
      tasks: [{ done: false, due: '2026-09-16' }],
    }),
    doc('b', {
      title: '读书笔记',
      kind: 'note',
      text: '间隔重复 #reading\n- [x] 读完',
      tags: ['reading'],
      tasks: [{ done: true, due: null }],
    }),
    doc('c', {
      title: '归档',
      kind: 'note',
      text: '旧东西 #archive',
      tags: ['archive'],
      tasks: [],
    }),
  ];

  it('filters by tag', () => {
    expect(queryDocuments(documents, 'tag:work', { today: TODAY }).map((match) => match.id)).toEqual(
      ['a'],
    );
  });

  it('filters by a tag namespace (`F-OE-010`)', () => {
    const namespaced = [
      doc('a', { text: '#读书/技术', tags: ['读书/技术'] }),
      doc('b', { text: '#读书/历史', tags: ['读书/历史'] }),
      // A neighbour in spelling, not in the namespace.
      doc('c', { text: '#读书笔记', tags: ['读书笔记'] }),
      doc('d', { text: '#读书', tags: ['读书'] }),
    ];

    // Asking for a namespace finds the namespace and everything under it.
    expect(
      queryDocuments(namespaced, 'tag:读书', { today: TODAY }).map((match) => match.id),
    ).toEqual(['a', 'b', 'd']);

    // A prefix is not a path: `读书` must not drag in `读书笔记`.
    expect(
      queryDocuments(namespaced, 'tag:读书/技术', { today: TODAY }).map((match) => match.id),
    ).toEqual(['a']);
  });

  it('filters by what is unfinished, and by what is not', () => {
    expect(
      queryDocuments(documents, 'todo:open', { today: TODAY }).map((match) => match.id),
    ).toEqual(['a']);
    expect(
      queryDocuments(documents, 'todo:done', { today: TODAY }).map((match) => match.id),
    ).toEqual(['b']);
    expect(
      queryDocuments(documents, 'todo:none', { today: TODAY }).map((match) => match.id),
    ).toEqual(['c']);
  });

  it('filters by when something is due', () => {
    // Due on the 16th, two days after "today": inside the week, not today.
    expect(queryDocuments(documents, 'due:week', { today: TODAY }).map((m) => m.id)).toEqual(['a']);
    expect(queryDocuments(documents, 'due:today', { today: TODAY })).toEqual([]);
    expect(queryDocuments(documents, 'due:overdue', { today: TODAY })).toEqual([]);
    expect(queryDocuments(documents, 'due:none', { today: TODAY }).map((m) => m.id)).toEqual([
      'b',
      'c',
    ]);
  });

  it('filters by family and by day', () => {
    expect(queryDocuments(documents, 'in:note', { today: TODAY }).map((m) => m.id)).toEqual([
      'b',
      'c',
    ]);
    expect(
      queryDocuments(documents, 'after:2026-09-01 before:2026-09-30', { today: TODAY }).map(
        (m) => m.id,
      ),
    ).toEqual(['a']);
  });

  it('filters by what a document contains', () => {
    const withFiles = [
      doc('shot', { text: '看图\n[[file:journal/attachments/a.png]]' }),
      doc('voice', { text: '[[file:journal/attachments/v.m4a]]' }),
      doc('plain', { text: '只有文字' }),
    ];

    expect(queryDocuments(withFiles, 'has:image', { today: TODAY }).map((m) => m.id)).toEqual([
      'shot',
    ]);
    expect(queryDocuments(withFiles, 'has:attachment', { today: TODAY }).map((m) => m.id)).toEqual([
      'shot',
      'voice',
    ]);
    expect(queryDocuments(withFiles, 'has:link', { today: TODAY }).map((m) => m.id)).toEqual([
      'shot',
      'voice',
    ]);
  });

  it('takes filters away again', () => {
    expect(
      queryDocuments(documents, 'in:note -tag:archive', { today: TODAY }).map((m) => m.id),
    ).toEqual(['b']);
  });

  it('searches the words inside what the filters kept', () => {
    const matches = queryDocuments(documents, 'tag:work 总结', { today: TODAY });

    expect(matches.map((match) => match.id)).toEqual(['a']);
    expect(matches[0]?.snippet).toContain('写总结');

    // The word is not there, so the document is not a result even though the
    // filter would have kept it.
    expect(queryDocuments(documents, 'tag:work 不存在', { today: TODAY })).toEqual([]);
  });

  it('searches those words the way they might have been typed', () => {
    /*
     * `ADR-0171`: the free-text half of a filtered query goes through the same
     * fold as a plain search, so `间隔 重复` finds the document that holds
     * `间隔重复` — otherwise the filter grammar would be a way to type a query
     * that works, and the query without it a way to type one that does not.
     */
    expect(queryDocuments(documents, 'tag:reading 间隔 重复', { today: TODAY }).map((m) => m.id)).toEqual(
      ['b'],
    );
  });

  it('says why a document matched when there were no words to show', () => {
    expect(queryDocuments(documents, 'tag:work', { today: TODAY })[0]?.snippet).toBe(
      '这周的重点 #work',
    );
    expect(queryDocuments(documents, 'due:week', { today: TODAY })[0]?.snippet).toBe(
      '- [ ] 写总结',
    );
  });

  it('caps the results it was asked to cap', () => {
    expect(queryDocuments(documents, 'has:task', { today: TODAY, limit: 1 })).toHaveLength(1);
  });

  it('answers an `or` with everything either side keeps', () => {
    expect(
      queryDocuments(documents, 'tag:work or tag:reading', { today: TODAY }).map(
        (match) => match.id,
      ),
    ).toEqual(['a', 'b']);
  });

  it('applies what surrounds a group to the group', () => {
    // The parentheses are the whole point: without them this would be three
    // conditions that all have to hold.
    expect(
      queryDocuments(documents, '(tag:work or tag:reading) todo:done', { today: TODAY }).map(
        (match) => match.id,
      ),
    ).toEqual(['b']);
  });

  it('keeps out everything a negated group matches', () => {
    expect(
      queryDocuments(documents, '-(tag:work) in:note', { today: TODAY }).map((match) => match.id),
    ).toEqual(['b', 'c']);
  });

  it('searches for a disjunction of phrases', () => {
    const matches = queryDocuments(documents, '写总结 or 读完', { today: TODAY });

    expect(matches.map((match) => match.id)).toEqual(['a', 'b']);
    // The snippet is the phrase this document actually contains.
    expect(matches[0]?.snippet).toContain('写总结');
    expect(matches[1]?.snippet).toContain('读完');
  });

  it('leaves out what a negated word matches', () => {
    expect(queryDocuments(documents, '-旧东西 in:note', { today: TODAY }).map((m) => m.id)).toEqual([
      'b',
    ]);
  });

  describe('properties', () => {
    const captured = [
      doc('safari', {
        kind: 'journal',
        day: '2026-09-14',
        text: '读到一个观点',
        properties: new Map([
          ['CAPTURED_APP', 'com.apple.Safari'],
          ['CAPTURED_WINDOW', '间隔重复 - 维基百科'],
        ]),
      }),
      doc('terminal', {
        kind: 'journal',
        day: '2026-09-14',
        text: '随手一句',
        properties: new Map([['CAPTURED_APP', 'com.apple.Terminal']]),
      }),
    ];

    it('finds documents that have a property, whatever its name looks like', () => {
      expect(queryDocuments(captured, 'prop:CAPTURED_APP', { today: TODAY }).map((m) => m.id)).toEqual(
        ['safari', 'terminal'],
      );
      // Keys are compared case-insensitively: Org writes them in upper case by
      // convention and people do not always keep the convention.
      expect(queryDocuments(captured, 'prop:captured_app', { today: TODAY })).toHaveLength(2);
    });

    it('matches part of a value', () => {
      // The useful question is usually about a piece of the value.
      expect(
        queryDocuments(captured, 'prop:CAPTURED_WINDOW=维基', { today: TODAY }).map((m) => m.id),
      ).toEqual(['safari']);
      expect(
        queryDocuments(captured, 'prop:CAPTURED_APP=com.apple.Safari', { today: TODAY }).map(
          (m) => m.id,
        ),
      ).toEqual(['safari']);
      expect(queryDocuments(captured, 'prop:CAPTURED_APP=firefox', { today: TODAY })).toEqual([]);
    });

    it('composes with everything else', () => {
      expect(
        queryDocuments(captured, 'prop:CAPTURED_APP -prop:CAPTURED_WINDOW', {
          today: TODAY,
        }).map((m) => m.id),
      ).toEqual(['terminal']);
      expect(
        queryDocuments(captured, 'prop:CAPTURED_APP 观点', { today: TODAY }).map((m) => m.id),
      ).toEqual(['safari']);
    });

    it('says which property matched, since it is not a line of the body', () => {
      // An entry's drawer is above the content OrgDown hands to the view, so
      // the only honest evidence line is the property itself.
      expect(
        queryDocuments(captured, 'prop:CAPTURED_WINDOW', { today: TODAY })[0]?.snippet,
      ).toBe(':CAPTURED_WINDOW: 间隔重复 - 维基百科');
    });
  });

  it('answers nothing for an empty query', () => {
    expect(queryDocuments(documents, '   ', { today: TODAY })).toEqual([]);
  });

  describe('the link graph', () => {
    const graph = [
      doc('journal:core', {
        kind: 'journal',
        day: '2026-09-10',
        title: '核心概念',
        text: '[[orgdown://journal/core]]',
        targets: [],
        backlinks: ['note:reading'],
      }),
      doc('note:reading', {
        kind: 'note',
        text: '见 [[orgdown://journal/core]]\n还提到 [[orgdown://note/gone]]',
        targets: ['journal:core', 'note:gone'],
        backlinks: ['note:index'],
      }),
      doc('note:index', {
        kind: 'note',
        text: '[[orgdown://note/reading]]',
        targets: ['note:reading'],
        backlinks: [],
      }),
      doc('note:island', {
        kind: 'note',
        text: '什么都没引用',
        targets: [],
        backlinks: [],
      }),
    ];

    it('finds what points at a document, by id or in full', () => {
      expect(queryDocuments(graph, 'link:core', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:reading',
      ]);
      expect(
        queryDocuments(graph, 'link:note:reading', { today: TODAY }).map((m) => m.id),
      ).toEqual(['note:index']);
    });

    it('finds it whatever case the name was written in', () => {
      /*
       * A value arrives lower-cased and an id keeps the user's own spelling, so
       * this filter has to compare the two lower-cased — like `tag:` and
       * `title:` already did. It did not, and the first surface to ask about a
       * name with a capital in it (`ADR-0126`'s cluster page, `link:项目A`)
       * found nothing while `tag:项目A` found the document.
       */
      const mixed = [
        doc('note:会议记录', {
          kind: 'note',
          text: '见 [[orgdown://note/项目A][项目A]]',
          targets: ['note:项目A'],
          backlinks: [],
        }),
      ];

      expect(queryDocuments(mixed, 'link:项目A', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:会议记录',
      ]);
      expect(queryDocuments(mixed, 'link:note:项目A', { today: TODAY })).toHaveLength(1);
      // A name nobody points at still matches nobody.
      expect(queryDocuments(mixed, 'link:项目B', { today: TODAY })).toHaveLength(0);
    });

    it('finds a cluster by either of the two ways a document belongs to one', () => {
      /*
       * A cluster is a name the workspace already uses (`ADR-0126`): carrying the
       * tag (or one written under it) and pointing at the note with that name are
       * both belonging, and either is enough.
       */
      const cluster = [
        doc('note:需求整理', {
          kind: 'note',
          text: '#工作/项目A 的要点',
          tags: ['工作/项目A'],
          targets: [],
          backlinks: [],
        }),
        doc('note:会议记录', {
          kind: 'note',
          text: '见 [[orgdown://note/项目A][项目A]]',
          tags: [],
          targets: ['note:项目A'],
          backlinks: [],
        }),
        doc('note:别的', { kind: 'note', text: '无关', tags: ['工作/别的'], targets: [], backlinks: [] }),
      ];

      // A namespace matches everything written under it (`F-OE-010`), which is
      // what makes a parent name a cluster rather than a folder.
      expect(queryDocuments(cluster, 'cluster:工作', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:需求整理',
        'note:别的',
      ]);
      expect(queryDocuments(cluster, 'cluster:工作/项目A', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:需求整理',
        'note:会议记录',
      ]);
      // The link half asks about the last segment, because a note's name cannot
      // contain a slash.
      expect(queryDocuments(cluster, 'cluster:项目A', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:会议记录',
      ]);
      // Negation works like every other filter, and a name nobody used finds
      // nobody.
      expect(queryDocuments(cluster, '-cluster:工作', { today: TODAY }).map((m) => m.id)).toEqual([
        'note:会议记录',
      ]);
      expect(queryDocuments(cluster, 'cluster:没有这个名字', { today: TODAY })).toHaveLength(0);
    });

    it('separates the ends of the graph', () => {
      expect(
        queryDocuments(graph, 'has:outlink', { today: TODAY }).map((m) => m.id),
      ).toEqual(['note:reading', 'note:index']);
      expect(
        queryDocuments(graph, 'has:inlink', { today: TODAY }).map((m) => m.id),
      ).toEqual(['journal:core', 'note:reading']);
    });

    it('finds a reference that points at nothing', () => {
      // US14.3's "knowledge graph gap": the note that mentions something gone.
      expect(
        queryDocuments(graph, 'has:dangling', { today: TODAY }).map((m) => m.id),
      ).toEqual(['note:reading']);
      expect(
        queryDocuments(graph, '-has:dangling in:note', { today: TODAY }).map((m) => m.id),
      ).toEqual(['note:index', 'note:island']);
    });
  });
});
