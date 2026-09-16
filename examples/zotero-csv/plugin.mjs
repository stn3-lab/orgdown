/**
 * The example import plugin: read a Zotero CSV export into one Org note.
 *
 * This is the second thing a plugin can be for (`ADR-0163`, `ADR-0125` §4):
 * the application reads Markdown, HTML, OPML, Word and a Notion export itself,
 * and everything else is somebody else's format — which is where a plugin
 * belongs, because the person who knows the format is the person writing the
 * plugin, not the application.
 *
 * What it shows, in one file:
 *
 * * **the file travels as bytes** (`input.import.bytes`, base64). No permission
 *   is involved: the user chose this file for this plugin in the import dialog.
 * * **what comes back is text**, not a write: the application turns it into a
 *   note after showing the plan the user can refuse (`ADR-0075`).
 * * **what it could not read is reported**, in the same closed vocabulary the
 *   application's own readers use (`kept`), so the plan's sentence counts a
 *   plugin's losses beside its own — here, HTML inside an abstract.
 * * **a file it cannot read is a failure, not an empty note**: notice lands on
 *   stderr and the process exits non-zero, which the bridge reports by name.
 *   Importing somebody's spreadsheet as rubble would be the one unforgivable
 *   thing.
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

  const file = input.import ?? {};
  const name = typeof file.name === 'string' ? file.name : '';
  const bytes = Buffer.from(typeof file.bytes === 'string' ? file.bytes : '', 'base64');
  const rows = parseCsv(bytes.toString('utf8'));
  const header = rows[0] ?? [];
  const column = columnReader(header);

  /*
   * A CSV without a Title column is not a Zotero export, and saying so is the
   * job: a plugin that answered "here is your empty note" would be turning a
   * file the user cares about into nothing, quietly.
   */
  if (column('title') === -1) {
    process.stderr.write('这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。\n');
    process.exitCode = 1;
    return;
  }

  const kept = [];
  const entries = [];
  for (const row of rows.slice(1)) {
    const title = cell(row, column('title'));
    if (title === '') {
      continue;
    }
    const abstract = cell(row, column('abstract note'));
    const plain = abstract.replace(/<[^>]+>/gu, '');
    if (plain !== abstract) {
      /*
       * The vocabulary's `html` is exactly this: a tag we could not turn into
       * anything, kept as the text it was. The abstract arrives as writing; the
       * markup around it does not.
       */
      kept.push({ reason: 'html', text: abstract.slice(0, 120) });
    }
    entries.push({
      title,
      fields: [
        ['作者', cell(row, column('author'))],
        ['年份', cell(row, column('publication year'))],
        ['出处', cell(row, column('publication title'))],
        ['DOI', cell(row, column('doi'))],
        ['链接', cell(row, column('url'))],
      ].filter(([, value]) => value !== ''),
      abstract: plain.trim(),
    });
  }

  const stem = name.replace(/\.[^./\\]+$/u, '').trim();
  const lines = [`#+TITLE: ${stem === '' ? 'Zotero 导出' : stem}`, ''];
  for (const entry of entries) {
    lines.push(`* ${entry.title}`);
    for (const [label, value] of entry.fields) {
      lines.push(`  - ${label}：${value}`);
    }
    if (entry.abstract !== '') {
      lines.push('', ...entry.abstract.split('\n').map((line) => `  ${line}`));
    }
    lines.push('');
  }

  process.stdout.write(
    JSON.stringify({
      text: lines.join('\n').trimEnd() + '\n',
      kept,
    }),
  );
});

/**
 * One column's index, by the header's own name, case-insensitively.
 *
 * @param header - The CSV's first row.
 * @returns A lookup that answers `-1` for a column this file does not have.
 */
const columnReader = (header) => {
  const names = header.map((one) => one.trim().toLowerCase());
  return (wanted) => names.indexOf(wanted);
};

/** One cell, or `''` when the column is not there. */
const cell = (row, index) => (index === -1 ? '' : (row[index] ?? '').trim());

/**
 * A CSV as rows of cells.
 *
 * Quoted cells can hold commas and newlines, and a quote inside one is written
 * twice — the three things an export from a reference manager actually does. A
 * parser that split on commas would turn a title with a comma in it into two
 * columns and nobody would notice until the note was wrong.
 *
 * @param text - The file.
 * @returns The rows, the first of which is the header.
 */
const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (character !== '\r') {
      field += character;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};
