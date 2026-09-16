// [搜索 / 用大白话说] - 把一句自然语言翻成应用自己的筛选语法（`F-IA-003` AC2）。
//
// Inputs:
//   - sentence: string - 用户写的那句话，原样，不改写。
//   - today: string - 今天的本地日期 `YYYY-MM-DD`，用来把"上周""昨天"算成具体日子。
// Outputs:
//   - 一行**筛选语法**，不带引号、不带代码块、不带解释。字段只有 tag: / todo: / due: /
//     after: / before: / in: / has: / title: / path: / link: 与普通词，多个条件写在一起就是并且，
//     `or` 表示或者。日期一律 `YYYY-MM-DD`。
//   - 翻不出来时只回答一行：无法。
//
// IMPORTANT: 这句话之后**由应用自己解析并展示**给用户确认（`parseQuery` 校验、用户按"按这个找"才跑），
// 所以这里只管把话翻成语法；语法变了（`QUERY_FIELDS`/`FIELD_VALUES`）这个文件必须跟着改。

import type { PromptModule } from '../types/promptTypes';

/** Input accepted by {@link queryFromSentencePrompt}. */
export interface QueryFromSentenceInput {
  /** What the user typed. */
  readonly sentence: string;
  /** Today's local day, `YYYY-MM-DD`. */
  readonly today: string;
}

const INSTRUCTIONS = [
  '用户在翻自己的笔记。他不会写这套筛选语法，所以他说了一句大白话。',
  '把它翻成这个应用的筛选语法——只翻，不要解释，也不要替他多想一层。',
  '',
  '语法：',
  '- tag:名字 按标签；名字可以带层级（tag:读书/技术）。',
  '- todo:open|done|none 按任务状态；due:overdue|today|week|none 按期限。',
  '- after:YYYY-MM-DD / before:YYYY-MM-DD 按日期（after 含当天）。',
  '- in:journal|note 按记录在哪；has:task|done|link|image|attachment 按有没有这类东西。',
  '- title:词 / path:词 按标题或文件路径；link:名字 按指向谁的引用；prop:名字 按属性。',
  '- 普通词按字面匹配。写在一起的多个条件是"并且"，`or` 是"或者"。',
  '',
  '要求：',
  '1. "上周""昨天""这个月"这类相对时间，要自己算成具体日期（下面给了今天）。',
  '2. 拿不准的词就当普通词保留，不要硬塞成筛选——多一个错的筛选比少一个好不了。',
  '3. 只输出一行：就是那串筛选。不要引号、不要代码块、不要"你可以试试"之类的开场白。',
  '4. 这句话跟查找笔记无关（比如在问天气、让你写东西），只回答一行：无法。',
].join('\n');

/**
 * Renders one "turn this sentence into a query" request.
 *
 * The answer is the application's **own** filter syntax, which the reader then
 * sees and confirms: a translation the user cannot read is a search they cannot
 * correct, and this repository's habit is that a model proposes and the
 * application disposes (`ADR-0074`, `ADR-0087`).
 */
export const queryFromSentencePrompt: PromptModule<QueryFromSentenceInput> = {
  id: 'query-from-sentence',
  version: '1',

  build: ({ sentence, today }) => [INSTRUCTIONS, '', `今天：${today}`, `他说：${sentence}`].join('\n'),
};
