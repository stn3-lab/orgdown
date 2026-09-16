/**
 * The example **connector**: keep one workspace file in step with something
 * outside it.
 *
 * `ADR-0125` §4 sent connectors to the plugin layer — they need the network,
 * they need a credential, and their failures are other people's servers — and
 * `A7` asked what a connector was supposed to be *made of*. The answer is
 * nothing new: this plugin uses four things the host already had, and the point
 * of the example is that they compose.
 *
 * * **`schedule: "day"`** wakes it (`ADR-0136`) — no daemon, no listener: the
 *   application asks once a day while it is open, and a day that was missed is
 *   simply the next day.
 * * **`config`** is where the address and the token live (`ADR-0135`). The host
 *   does not know what they mean, and **the token is plaintext in the
 *   workspace**: the guide says so, the README says so, and this file says so.
 * * **`creates` + `writes` on one path** is how a file is kept up to date
 *   (`ADR-0140`, `ADR-0150`): the first run creates it, later runs refresh it,
 *   and the application only ever touches a path **this plugin produced**.
 * * **The application writes** (`ADR-0036`): this program prints an answer, and
 *   a run that fails prints nothing — the mirror on disk stays as it was, which
 *   is the one thing a half-finished fetch must never destroy.
 *
 * What it deliberately does **not** do: convert HTML (a page fetched as HTML
 * would arrive as tags, and rubble written into somebody's notes is worse than
 * a sentence saying so), follow redirects into other formats, diff, or delete
 * anything. It mirrors **text**: a raw Markdown file, a plain document, a
 * `llms.txt`, a wiki's text endpoint.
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

  const config = input.config ?? {};
  const url = typeof config.url === 'string' ? config.url.trim() : '';
  const save = typeof config.save === 'string' ? config.save.trim() : '';

  /*
   * A connector with nowhere to fetch from is not a connector that "did
   * nothing": it is a setting somebody has not filled in, and the run list is
   * where they will look.
   */
  if (url === '') {
    fail('没有配置 url：在插件的配置里写下要取回的地址。');
    return;
  }
  if (save === '') {
    fail('没有配置 save：在插件的配置里写下这份镜像要写进哪个文件。');
    return;
  }
  if (!/^https?:\/\//u.test(url)) {
    // Refused rather than attempted: a connector that will read `file://` is a
    // connector that reads everything this machine can reach.
    fail(`只取 http/https 的地址，不认这个：${url}`);
    return;
  }

  const headers = {};
  const token = typeof config.token === 'string' ? config.token.trim() : '';
  if (token !== '') {
    /*
     * How the token is presented is the plugin's business — the host never sees
     * this request. A bearer header is the common case; a service that wants
     * something else is why this file is the user's to edit.
     */
    headers.Authorization = `Bearer ${token}`;
  }

  fetch(url, { headers })
    .then(async (response) => {
      if (!response.ok) {
        fail(`取回失败：${url} 答了 ${response.status}。`);
        return;
      }
      const body = (await response.text()).trim();
      if (body === '') {
        fail(`取回失败：${url} 是空的。`);
        return;
      }
      // A fetched page that is really HTML is refused rather than mirrored:
      // stripping tags here would be this example inventing a converter, and a
      // converter that guesses is how a "second brain" fills up with rubble.
      if (/^\s*(<!doctype html|<html)/iu.test(body)) {
        fail(
          `${url} 是一页 HTML，这个示例只镜像文本：用它的原始文本地址（很多 wiki 都有一个），` +
            '或者改写这个插件让它自己解析。',
        );
        return;
      }

      const title =
        typeof config.title === 'string' && config.title.trim() !== ''
          ? config.title.trim()
          : url;
      const fetchedAt = new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z');
      const mirrored = [
        `#+TITLE: ${title}`,
        '',
        `- 来源：${url}`,
        `- 取回：${fetchedAt}`,
        '',
        body,
        '',
      ].join('\n');

      /*
       * The same path in both halves (`ADR-0150`): the first run has no file
       * there, so the creation lands; every run after that finds one and the
       * write is what lands, because the application remembers that **this**
       * plugin produced that path. A path somebody else wrote is neither
       * replaced nor quietly rewritten.
       */
      process.stdout.write(
        JSON.stringify({
          text: `取回了 ${title}（${body.split('\n').length} 行）。`,
          creates: [{ path: save, text: mirrored }],
          writes: [{ path: save, content: mirrored }],
        }),
      );
    })
    .catch((cause) => {
      fail(`取回失败：${cause instanceof Error ? cause.message : '未知原因'}`);
    });
});

/** Says why, and fails the run so the application reports it by name. */
const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
};
