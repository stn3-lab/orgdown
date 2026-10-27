/*
 * OrgDown prototype data.
 *
 * The material is paraphrased from the author's own Org journals so the demo
 * feels like a real workspace. It intentionally contains no credentials,
 * account details, customer names or private URLs. All dates are generated
 * relative to the day the prototype is opened; the workspace is always a demo.
 */
(function () {
  'use strict';

  const DAY = 24 * 60 * 60 * 1000;

  const startOfDay = (value) => {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const dayKey = (value) => {
    const date = new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const today = startOfDay(new Date());
  const at = (dayOffset, time) => {
    const date = new Date(today.getTime() + dayOffset * DAY);
    const [hours, minutes] = time.split(':').map(Number);
    date.setHours(hours, minutes, 0, 0);
    return date.toISOString();
  };
  const dayAt = (dayOffset) => dayKey(new Date(today.getTime() + dayOffset * DAY));

  const records = [
    {
      id: 'r-0914',
      at: at(0, '09:14'),
      kind: 'idea',
      text: '看到有用的材料，先记在随记里。现在不用决定放进哪篇文稿；以后写文章时，再回来找这几条记录。',
      tags: ['研究设计', '产品原则'],
      suggestion: '这条记录和「有限精力」第 2 段说的是同一件事。',
    },
    {
      id: 'r-1042',
      at: at(0, '10:42'),
      kind: 'quote',
      text: '注意力会被切换消耗，也要花时间恢复。',
      tags: ['注意力'],
      source: {
        title: 'The Extended Mind',
        author: 'Annie Murphy Paul',
        detail: 'Chapter 4 · 已摘录 2 段',
        format: 'BOOK',
      },
    },
    {
      id: 'r-1118',
      at: at(0, '11:18'),
      kind: 'idea',
      text: 'AI 回答得太长时，真正贵的不是阅读时间，而是我必须先判断哪些结论值得相信。',
      tags: ['AI', '判断'],
    },
    {
      id: 'r-1305',
      at: at(0, '13:05'),
      kind: 'todo',
      text: '先补完这一节的反例。写完就回到「有限精力」，不再翻新资料。',
      tags: ['有限精力'],
      todoId: 't-focus',
      docSlug: 'limited-energy',
    },
    {
      id: 'r-1426',
      at: at(0, '14:26'),
      kind: 'idea',
      text: '7 条记录归成了三条线索：一条论证、一条反例、一条还缺来源。先留出空白，不用急着加卡片。',
      tags: ['有限精力', '整理'],
      docSlug: 'limited-energy',
    },
    {
      id: 'r-1548',
      at: at(0, '15:48'),
      kind: 'log',
      text: '写出「注意力残留」的核心段落。',
      tags: ['有限精力'],
      docSlug: 'limited-energy',
    },
    {
      id: 'r-1720',
      at: at(0, '17:20'),
      kind: 'idea',
      text: '今天先想到这里。明天回来，先接着想哪个问题？',
      tags: ['复盘'],
    },
    {
      id: 'r-y1',
      at: at(-1, '16:10'),
      kind: 'idea',
      text: '评审要先把分歧找出来。如果大家只汇报进度，结束时还是不知道哪里不同意。',
      tags: ['协作', '评审'],
      docSlug: 'review',
    },
    {
      id: 'r-y2',
      at: at(-2, '09:40'),
      kind: 'idea',
      text: '学习的目的在 AI 时代应该变成做判断：答案变得便宜，选择哪个答案、为哪个答案负责才贵。',
      tags: ['AI', '学习'],
      docSlug: 'judgment',
    },
    {
      id: 'r-y3',
      at: at(-3, '21:12'),
      kind: 'idea',
      text: '多个 agent 协作，也许可以先借用人类的管理学：三省六部、三权分立，不一定从零发明。',
      tags: ['多 agent', '协作'],
      docSlug: 'multi-agent',
    },
    {
      id: 'r-y4',
      at: at(-4, '08:52'),
      kind: 'idea',
      text: '一个真正有用的笔记工具，不该让我先决定它属于哪个文件夹。',
      tags: ['产品', '笔记'],
      docSlug: 'note-tool',
    },
    {
      id: 'r-y5',
      at: at(-5, '15:33'),
      kind: 'idea',
      text: 'ADHD 的思维流不是要被打断后重新开始，而是需要一个不会丢的入口。',
      tags: ['ADHD', '注意力'],
    },
    {
      id: 'r-y6',
      at: at(-6, '11:07'),
      kind: 'idea',
      text: '生成式 agent 在虚拟小镇里会记忆、计划、社交；那它们什么时候需要自己的组织？',
      tags: ['多 agent', '研究'],
      docSlug: 'multi-agent',
    },
    {
      id: 'r-y7',
      at: at(-6, '18:44'),
      kind: 'idea',
      text: '视频翻译不一定要逐字复刻原声，可以洗文字稿，再用参考音色生成新的表达。',
      tags: ['AI', '工具'],
    },
  ];

  const documents = [
    {
      slug: 'limited-energy',
      title: '有限精力，如何换来更大的产出？',
      lede: '从注意力残留和任务切换说起，解释忙起来为什么不一定产出更多。',
      tag: '注意力',
      words: 2840,
      updatedAt: at(0, '15:48'),
      sections: [
        {
          id: 'attention',
          title: '注意力不是无限资源',
          paragraphs: [
            {
              id: 'p-attention-1',
              text: '我们常把分心当成意志力不够：只要再专注一点，就能把时间填满。但注意力不是一条可以一直拉长的橡皮筋。一次切换之后，上一件事并不会立刻从脑子里消失。',
              refs: [1, 2],
            },
            {
              id: 'p-attention-2',
              text: 'Leroy 把这种残留叫作 attention residue。它的麻烦不在于让人“不够专注”，而在于它悄悄占用了下一次判断需要的空间。于是同样坐了两个小时，有的人完成了一次完整的推理，有的人只回完了消息。',
              refs: [2, 3],
            },
          ],
        },
        {
          id: 'judgment',
          title: '为判断保留完整段落',
          paragraphs: [
            {
              id: 'p-judgment-1',
              text: '如果产出主要来自判断，那么日程真正要保护的就不是“工作时长”，而是足够长的、不被打断的段落。一个下午被切成四段，每段都能处理事务，却没有一段能容纳一次完整的比较。',
              refs: [4, 5],
            },
            {
              id: 'p-judgment-2',
              text: '所以我更愿意把注意力预算写成“今天还能完成几次完整判断”，而不是“今天还剩几个小时”。前者会逼着我删掉一些看起来很重要、实际上只需要回复的事情。',
              refs: [5, 6],
            },
          ],
        },
        {
          id: 'counterexample',
          title: '仍未解释的反例',
          paragraphs: [
            {
              id: 'p-counter-1',
              text: '创造性工作并不总要求一直不被打断。有些想法恰恰是在散步、洗澡或做别的事情时出现的。把“完整段落”说得太绝对，会漏掉这一类时间。',
              refs: [7, 8],
            },
            {
              id: 'p-counter-2',
              text: '也许更准确的说法是：需要保护的是进入问题的深度，而不是表面的连续。下一步要补一个反例，说明切换在什么条件下反而有帮助。',
              refs: [],
            },
          ],
        },
      ],
    },
    {
      slug: 'review',
      title: '周回顾：我们到底在优化什么？',
      lede: '复盘这一周的活动量和产出量，最后只留下一个问题：我们究竟想优化什么？',
      tag: '复盘',
      words: 1120,
      updatedAt: at(-1, '18:20'),
      sections: [
        {
          id: 'review-question',
          title: '记录变多了，判断没有变快',
          paragraphs: [
            {
              id: 'p-review-1',
              text: '这一周记下的东西比上周多，但真正完成的判断并没有增加。问题可能不在记录量，而在于回看时仍然是从头读一遍。',
              refs: [9],
            },
            {
              id: 'p-review-2',
              text: '如果回看只能增加材料，不能减少下一步的选择，它就会变成另一种待办清单。',
              refs: [10],
            },
          ],
        },
      ],
    },
    {
      slug: 'note-tool',
      title: '真正有用的笔记工具',
      lede: '关于来源质量、可追溯性和“收藏等于掌握”的错觉。',
      tag: '产品',
      words: 1760,
      updatedAt: at(-4, '09:20'),
      sections: [
        {
          id: 'note-tool-1',
          title: '先记，再决定',
          paragraphs: [
            {
              id: 'p-note-1',
              text: '一个工具如果要求我在记下想法的同时决定它的归属，它就在用组织成本换我的注意力。好的入口应该允许我先留下，再在需要的时候整理。',
              refs: [11],
            },
            {
              id: 'p-note-2',
              text: '来源不是装饰。它决定了以后我能不能判断这句话是在什么语境里成立的。',
              refs: [12],
            },
          ],
        },
      ],
    },
    {
      slug: 'judgment',
      title: 'AI 时代，学习是为了做判断',
      lede: '答案变得便宜之后，学习的目的从“找到答案”转向“选择并承担”。',
      tag: 'AI',
      words: 2180,
      updatedAt: at(-2, '10:05'),
      sections: [
        {
          id: 'judgment-ai-1',
          title: '答案的边际成本',
          paragraphs: [
            {
              id: 'p-ai-1',
              text: 'AI 可以在几分钟里给出几十个答案。真正稀缺的能力不再是生成答案，而是判断哪一个答案值得采用，以及愿意为它承担什么后果。',
              refs: [13],
            },
            {
              id: 'p-ai-2',
              text: '这也解释了为什么“读 AI 给的代码”仍然重要：读的不是语法，而是它替你做了哪些判断，以及这些判断是否成立。',
              refs: [14],
            },
          ],
        },
      ],
    },
    {
      slug: 'multi-agent',
      title: '多 Agent 协作能借用人类的管理学吗？',
      lede: '从三省六部到三权分立，组织学也许比提示词更值得借鉴。',
      tag: '多 agent',
      words: 1460,
      updatedAt: at(-3, '21:40'),
      sections: [
        {
          id: 'multi-agent-1',
          title: '让 agent 有组织，而不只是更忙',
          paragraphs: [
            {
              id: 'p-agent-1',
              text: '如果多个 agent 只是同时执行更多任务，它们最终会把上下文弄得更脏。协作的前提是分工、交接和可观测性，而不只是并发。',
              refs: [15, 16],
            },
            {
              id: 'p-agent-2',
              text: '人类组织学里那些看起来很重的制度，解决的正是这个问题：谁来决定、谁来复核、出现分歧时听谁的。',
              refs: [16, 17],
            },
          ],
        },
      ],
    },
  ];

  const references = [
    {
      id: 1,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Attention Residue',
      author: 'Sophie Leroy',
      quote: 'When people switch tasks, part of their attention remains on the previous task.',
      placed: true,
      section: 'attention',
      paragraphId: 'p-attention-1',
    },
    {
      id: 2,
      docSlug: 'limited-energy',
      type: 'record',
      title: '读到这里 · 10:42',
      recordId: 'r-1042',
      quote: '注意力会被切换消耗，也要花时间恢复。',
      placed: true,
      section: 'attention',
      paragraphId: 'p-attention-2',
    },
    {
      id: 3,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'The Extended Mind',
      author: 'Annie Murphy Paul',
      quote: 'The mind extends into the spaces and tools we use to think.',
      placed: true,
      section: 'attention',
      paragraphId: 'p-attention-2',
    },
    {
      id: 4,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 09:14',
      recordId: 'r-0914',
      quote: '看到有用的材料，先记在随记里。',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-1',
    },
    {
      id: 5,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 14:26',
      recordId: 'r-1426',
      quote: '7 条记录归成了三条线索。',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-2',
    },
    {
      id: 6,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Deep Work',
      author: 'Cal Newport',
      quote: 'Deep work is the ability to focus without distraction on a demanding task.',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-1',
    },
    {
      id: 7,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 11:18',
      recordId: 'r-1118',
      quote: '真正贵的不是阅读时间，而是判断哪些结论值得相信。',
      placed: true,
      section: 'counterexample',
      paragraphId: 'p-counter-1',
    },
    {
      id: 8,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Four Thousand Weeks',
      author: 'Oliver Burkeman',
      quote: 'Finitude is not a problem to solve but a condition to inhabit.',
      placed: true,
      section: 'counterexample',
      paragraphId: 'p-counter-1',
    },
    {
      id: 9,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 昨天 16:10',
      recordId: 'r-y1',
      quote: '评审要先把分歧找出来。',
      placed: true,
      section: 'counterexample',
      paragraphId: 'p-counter-1',
    },
    {
      id: 10,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 17:20',
      recordId: 'r-1720',
      quote: '今天先想到这里。明天回来，先接着想哪个问题？',
      placed: true,
      section: 'counterexample',
      paragraphId: 'p-counter-2',
    },
    {
      id: 11,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Thinking, Fast and Slow',
      author: 'Daniel Kahneman',
      quote: 'Nothing in life is as important as you think it is, while you are thinking about it.',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-2',
    },
    {
      id: 12,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'How to Take Smart Notes',
      author: 'Sönke Ahrens',
      quote: 'The quality of a paper depends on the quality of the notes.',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-1',
    },
    {
      id: 13,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'The Shallows',
      author: 'Nicholas Carr',
      quote: 'The internet is making us less capable of sustained attention.',
      placed: true,
      section: 'attention',
      paragraphId: 'p-attention-1',
    },
    {
      id: 14,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 08:52',
      recordId: 'r-y4',
      quote: '一个真正有用的笔记工具，不该让我先决定它属于哪个文件夹。',
      placed: true,
      section: 'judgment',
      paragraphId: 'p-judgment-2',
    },
    {
      id: 15,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 六天前',
      recordId: 'r-y6',
      quote: '生成式 agent 在虚拟小镇里会记忆、计划、社交。',
      placed: false,
    },
    {
      id: 16,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Generative Agents',
      author: 'Park et al.',
      quote: 'Generative agents remember, plan, and socialize in a simulated town.',
      placed: false,
    },
    {
      id: 17,
      docSlug: 'limited-energy',
      type: 'record',
      title: '我的判断 · 三天前',
      recordId: 'r-y3',
      quote: '多个 agent 协作，也许可以先借用人类的管理学。',
      placed: false,
    },
    {
      id: 18,
      docSlug: 'limited-energy',
      type: 'external',
      title: 'Multi-Agent Collaboration',
      author: 'Research note',
      quote: 'Coordination, not concurrency, is the bottleneck for multi-agent work.',
      placed: false,
    },
  ];

  const tasks = [
    {
      id: 't-focus',
      title: '提炼「注意力残留」这一节的反例',
      detail: '先补完这一节的反例。写完就回到「有限精力」，不再翻新资料。',
      list: 'today',
      due: dayAt(0),
      dueLabel: '今天',
      minutes: 35,
      sourceRecordId: 'r-1305',
      docSlug: 'limited-energy',
      done: false,
      focus: true,
    },
    {
      id: 't-today-2',
      title: '把 3 条摘录补进「有限精力」',
      detail: '第 2 段还缺一个外部来源。',
      list: 'today',
      due: dayAt(0),
      dueLabel: '14:30',
      minutes: 25,
      sourceRecordId: 'r-1042',
      docSlug: 'limited-energy',
      done: false,
    },
    {
      id: 't-today-3',
      title: '整理本周回顾的三个问题',
      detail: '只保留能改变下一步的问题。',
      list: 'today',
      due: dayAt(0),
      dueLabel: '今天',
      minutes: 20,
      sourceRecordId: 'r-1720',
      docSlug: 'review',
      done: false,
    },
    {
      id: 't-planned-1',
      title: '把「注意力预算」写成可执行的一节',
      detail: '从当前第 2 段往下接。',
      list: 'planned',
      due: dayAt(1),
      dueLabel: '明天',
      minutes: 45,
      sourceRecordId: 'r-0914',
      docSlug: 'limited-energy',
      done: false,
    },
    {
      id: 't-planned-2',
      title: '读一遍 AI 生成的代码再合并',
      detail: '重点看它替我做掉了哪些判断。',
      list: 'planned',
      due: dayAt(2),
      dueLabel: '10 月 28 日',
      minutes: 40,
      sourceRecordId: 'r-y2',
      docSlug: 'judgment',
      done: false,
    },
    {
      id: 't-planned-3',
      title: '给多 agent 协作画一张组织图',
      detail: '把分工、交接和复核画出来。',
      list: 'planned',
      due: dayAt(4),
      dueLabel: '10 月 30 日',
      minutes: 30,
      sourceRecordId: 'r-y3',
      docSlug: 'multi-agent',
      done: false,
    },
    {
      id: 't-waiting-1',
      title: '确认周五的评审时间',
      detail: '等对方回复。',
      list: 'waiting',
      due: dayAt(4),
      dueLabel: '10 月 30 日',
      minutes: 10,
      sourceRecordId: 'r-y1',
      docSlug: 'review',
      done: false,
    },
    {
      id: 't-waiting-2',
      title: '回复评审意见',
      detail: '先确认分歧，再改稿。',
      list: 'waiting',
      due: dayAt(2),
      dueLabel: '10 月 28 日',
      minutes: 20,
      sourceRecordId: 'r-y1',
      docSlug: 'review',
      done: false,
    },
    {
      id: 't-done-1',
      title: '导出周回顾初稿',
      detail: '先给未来的自己看。',
      list: 'all',
      due: dayAt(-1),
      dueLabel: '昨天',
      minutes: 15,
      sourceRecordId: 'r-1720',
      docSlug: 'review',
      done: true,
    },
  ];

  const timeEntries = [
    { id: 'time-1', date: dayAt(0), kind: 'deep', label: '写作 · 有限精力', start: '09:30', minutes: 50, note: '第 2 段' },
    { id: 'time-2', date: dayAt(0), kind: 'meeting', label: '产品评审', start: '11:00', minutes: 30, note: '外部日程' },
    { id: 'time-3', date: dayAt(0), kind: 'deep', label: '写作 · 反例', start: '14:00', minutes: 45, note: '第 3 段' },
    { id: 'time-4', date: dayAt(0), kind: 'misc', label: '消息与杂项', start: '16:10', minutes: 15 },
    { id: 'time-5', date: dayAt(-1), kind: 'deep', label: '改稿 · 周回顾', start: '09:00', minutes: 20, note: '第 1 段' },
    { id: 'time-6', date: dayAt(-1), kind: 'meeting', label: '周会', start: '10:00', minutes: 25 },
    { id: 'time-7', date: dayAt(-1), kind: 'misc', label: '整理摘录', start: '15:30', minutes: 15 },
    { id: 'time-8', date: dayAt(-2), kind: 'deep', label: '写作 · 判断', start: '09:00', minutes: 15, note: '开头' },
    { id: 'time-9', date: dayAt(-2), kind: 'meeting', label: '1:1', start: '15:00', minutes: 20 },
    { id: 'time-10', date: dayAt(-2), kind: 'misc', label: '收件箱', start: '17:20', minutes: 10 },
    { id: 'time-11', date: dayAt(-3), kind: 'deep', label: '写作 · 多 agent', start: '20:30', minutes: 15, note: '组织图' },
    { id: 'time-12', date: dayAt(-3), kind: 'misc', label: '读论文', start: '22:10', minutes: 10 },
    { id: 'time-13', date: dayAt(-4), kind: 'misc', label: '整理工作区', start: '08:30', minutes: 10 },
    { id: 'time-14', date: dayAt(-5), kind: 'deep', label: '写作 · 笔记工具', start: '15:00', minutes: 0, note: '只开了头' },
    { id: 'time-15', date: dayAt(-6), kind: 'misc', label: '回顾一周', start: '18:00', minutes: 0, note: '未计时' },
    { id: 'time-16', date: dayAt(0), kind: 'plan', label: '写作 · 有限精力', start: '09:30', minutes: 120 },
    { id: 'time-17', date: dayAt(-2), kind: 'plan', label: '写作 · 判断', start: '09:00', minutes: 90 },
    { id: 'time-18', date: dayAt(-4), kind: 'plan', label: '写作 · 笔记工具', start: '14:00', minutes: 90 },
  ];

  const calendarSubscriptions = [
    { id: 'cal-team', name: '团队日历', color: 'machine' },
    { id: 'cal-personal', name: '个人日历', color: 'accent' },
  ];

  const calendarEvents = [
    { id: 'cal-1', date: dayAt(0), start: '11:00', end: '11:30', title: '产品评审', source: 'team', kind: 'calendar' },
    { id: 'cal-2', date: dayAt(-1), start: '10:00', end: '10:25', title: '周会', source: 'team', kind: 'calendar' },
    { id: 'cal-3', date: dayAt(-2), start: '15:00', end: '15:20', title: '1:1', source: 'team', kind: 'calendar' },
    { id: 'cal-4', date: dayAt(2), start: '16:00', end: '16:30', title: '评审时间（待确认）', source: 'personal', kind: 'calendar' },
  ];

  const focusWindows = [
    {
      id: 'win-1',
      date: dayAt(0),
      start: '09:30',
      end: '11:30',
      minutes: 120,
      reason: '10:30 前没有会议，14:00 前只有一段写作。',
    },
    {
      id: 'win-2',
      date: dayAt(-2),
      start: '09:00',
      end: '10:30',
      minutes: 90,
      reason: '上午没有安排，下午只有一个 1:1。',
    },
  ];

  const proposals = [
    {
      id: 'proposal-1',
      title: '把「注意力残留」与「任务切换」整理成一篇方法稿',
      recordIds: ['r-1042', 'r-0914', 'r-1426'],
      targetDoc: 'limited-energy',
      kind: 'new-section',
      summary: '三条记录已经在说同一件事：切换的成本不是时间，而是下一次判断需要的空间。',
    },
    {
      id: 'proposal-2',
      title: '「AI 回答太长」可以扩成一篇判断成本的文章',
      recordIds: ['r-1118', 'r-y2', 'r-y7'],
      targetDoc: 'judgment',
      kind: 'new-note',
      summary: '记录里有三次都在问：答案便宜之后，人还要付出什么。',
    },
    {
      id: 'proposal-3',
      title: '多 Agent 协作的三条组织学线索',
      recordIds: ['r-y3', 'r-y6'],
      targetDoc: 'multi-agent',
      kind: 'new-section',
      summary: '从“让 AI 更忙”转向“让 AI 有组织”，但还缺一个反例。',
    },
  ];

  const discoveries = [
    {
      id: 'discovery-1',
      title: '你反复把「注意力」写成一种会被切换成本消耗的预算，而不是时间不够。',
      body: '过去 30 天里，你的记录多次把问题指向“切换之后还能不能完成一次判断”，而不是“今天还剩多少小时”。这可能意味着，你真正想优化的不是日程密度，而是完整段落的数量。',
      recordIds: ['r-1042', 'r-0914', 'r-1118', 'r-y2', 'r-y5', 'r-1426']
    },
    {
      id: 'discovery-2',
      title: '你对多 agent 的兴趣，正在从「让 AI 更忙」转向「让 AI 有组织」。',
      body: '从“无休工作”到“三省六部”，你更在意的似乎是分工、交接和可观测性。',
      recordIds: ['r-y3', 'r-y6', 'r-y7']
    },
  ];

  const candidates = [
    {
      id: 'candidate-1',
      title: '注意力预算：先保护完整判断',
      recordIds: ['r-0914', 'r-1042', 'r-1426'],
      targetDoc: 'limited-energy',
      note: '已有 3 条证据，第 2 段可以直接接。',
    },
    {
      id: 'candidate-2',
      title: 'AI 答案太便宜之后，贵的是什么',
      recordIds: ['r-1118', 'r-y2', 'r-y7'],
      targetDoc: 'judgment',
      note: '三条记录都在问同一个代价问题。',
    },
    {
      id: 'candidate-3',
      title: '让 agent 有组织，而不只是更忙',
      recordIds: ['r-y3', 'r-y6'],
      targetDoc: 'multi-agent',
      note: '还缺一个反例，可以先打开草稿。',
    },
  ];

  window.ORGDOWN_DATA = {
    meta: {
      brand: 'OrgDown',
      tagline: '本地 · 纯文本',
      demo: true,
      generatedAt: new Date().toISOString(),
    },
    today: dayKey(today),
    workspace: {
      path: '~/org_bkup',
      displayPath: '~/org_bkup',
      orgFiles: 5,
      indexPath: '~/.local/share/orgdown/index',
      encoding: 'UTF-8',
      fileCount: 5,
    },
    records,
    documents,
    references,
    tasks,
    timeEntries,
    calendarSubscriptions,
    calendarEvents,
    focusWindows,
    proposals,
    discoveries,
    candidates,
  };
})();
