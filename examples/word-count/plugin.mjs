/**
 * The example plugin: count the characters of what it is given.
 *
 * Two ways in, which is the whole of the protocol in one file:
 *
 * * `input.text` — a workspace file, because this plugin declared
 *   `workspace:read` and the host read it (or the application handed over a path
 *   to run over);
 * * `input.capture` — the entry a `capture` trigger woke it for.
 * * `input.trigger` — why it is running at all: `manual`, `command`, `capture`,
 *   or `schedule`. A plugin that does one thing when asked and another on its
 *   daily turn needs it (`ADR-0136` §5).
 *
 * It also reads `input.config` — the user's own answers, from
 * `.orgdown/plugins/word-count/config.json`. One key so far: `unit`, what to
 * call the thing being counted (default `个字`). That is the whole point of the
 * carrier (`ADR-0125` §5.2): the *host* does not know what `unit` means, and
 * this file would work the same if it had ten keys.
 *
 * One optional key makes it **produce something**: `save`, a workspace path. The
 * answer then carries that one file **twice** — as a `creates` entry and as a
 * `writes` entry — and the two are the two halves of keeping a file up to date
 * (`ADR-0140`, `ADR-0150`):
 *
 * * the first run has no file there, so the **create** is what lands;
 * * every run after that finds one, so the create is refused and the **write**
 *   is what lands — but only because the application remembers that *this*
 *   plugin produced that path. A path somebody else wrote is neither replaced
 *   nor quietly rewritten: the create is refused and the write is reported.
 *
 * The application does all the writing, and it refuses to overwrite anything a
 * plugin does not own.
 */

/** Everything the host wrote to us. */
let raw = '';

process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw).input ?? {};
  } catch {
    // A request we cannot read is answered the way any other missing input is.
  }

  const capture = input.capture;
  const text = typeof capture?.content === 'string' ? capture.content : (input.text ?? '');
  const config = input.config ?? {};
  const unit =
    typeof config.unit === 'string' && config.unit.trim() !== '' ? config.unit.trim() : '个字';
  const body = String(text)
    .split('\n')
    .filter((line) => !line.startsWith('#+'))
    .join('');
  const count = body.replace(/\s/g, '').length;

  /*
   * A scheduled run is woken by the calendar, not by a document: there is nothing
   * to count, so it says what the check was for. A real daily plugin would do its
   * day's work here (fetch something, look for what is due) — this one is the
   * protocol's example, and saying so is the honest thing for it to do.
   */
  const scheduled = input.trigger === 'schedule';
  /*
   * **The local day, not the UTC one.** `new Date().toISOString().slice(0, 10)`
   * is the obvious spelling and the wrong answer: east of UTC it names yesterday
   * for the first hours of the morning, west of it names tomorrow all evening —
   * and the whole application means the day you are living in when it says a day
   * (`ADR-0007`). The example is the protocol's executable specification, so it
   * has to get this right; the test beside it runs the shipped file and compares
   * the sentence with the host's own local day.
   */
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const answer = scheduled
    ? `每天一次：今天是 ${today}。想数一数哪一篇，就从命令面板打开它。`
    : typeof capture?.content === 'string'
      ? `刚记下的这条有 ${count} ${unit}。`
      : text === ''
        ? '没有拿到文字：把这篇笔记打开，或者给它一个文件。'
        : `${count} ${unit}`;

  /*
   * `save` is where the answer goes when the user wants it kept: one file, asked
   * for both as a creation and as a write, so the first run makes it and every
   * run after that refreshes it (`ADR-0140`, `ADR-0150`).
   */
  const save = typeof config.save === 'string' ? config.save.trim() : '';
  const kept =
    save === '' || scheduled
      ? []
      : [
          {
            path: `${save.replace(/\/+$/u, '')}/字数.md`,
            text: `# 字数\n\n${today}：${answer}\n`,
          },
        ];

  process.stdout.write(
    JSON.stringify({
      text: answer,
      creates: kept,
      writes: kept.map((file) => ({ path: file.path, content: file.text })),
    }),
  );
});
