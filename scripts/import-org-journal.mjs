#!/usr/bin/env node
/**
 * Imports an Emacs `org-journal` directory into OrgDown's timeline buckets.
 *
 * The source is one Org file per period, with entries written as headlines.
 * The destination is the workspace contract from `ADR-0007`: one bucket file
 * per period under `journal/<year>/<first-day>.org`, entries as level-2
 * headlines with `:ID:`, `:CREATED:` and `:UPDATED:`, grouped under a level-1
 * date headline.
 *
 * The converter is deliberately lossless about entry text. It removes only the
 * parts that the destination format owns (the `HH:mm` prefix and a leading
 * `<YYYY-MM-DD …>` stamp), keeps TODOs, tags and body lines, and lets the
 * core serializer indent body lines so nested Org structure stays text.
 *
 * Usage:
 *
 * ```bash
 * node scripts/import-org-journal.mjs \
 *   --source /Users/san/org_bkup/journals \
 *   --workspace /Users/san/org_bkup \
 *   --dry-run
 * ```
 *
 * Add `--apply` to write the staged buckets into the workspace. Existing
 * buckets are merged by entry id and backed up first.
 *
 * Requires Node 22.6 or newer: the writer and parser are imported from the
 * package's TypeScript sources, which Node reads through type stripping.
 */

import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 22) {
  process.stderr.write('This importer needs Node 22.6 or newer to read the TypeScript core.\n');
  process.exit(2);
}

const {
  appendJournalEntry,
  bucketForEntry,
  insertBlockAt,
  localDayOf,
  parseOrgDocument,
  readJournalEntries,
} = await import('../packages/orgdown-core/src/index.ts');

const HELP = `Usage: node scripts/import-org-journal.mjs --source <dir> --workspace <dir> [options]

Options:
  --source <dir>       Directory holding the old org-journal files (required).
  --workspace <dir>    OrgDown workspace root (required).
  --out <dir>          Staging directory for generated buckets.
  --report <file>      Write a JSON report to this path.
  --granularity <kind> daily | weekly | monthly | yearly (default: workspace setting).
  --dry-run            Generate and validate without touching the workspace (default).
  --apply              Merge the staged buckets into the workspace.
  --help               Show this message.

The source files are never modified. Existing bucket files are never replaced:
the staged entries are appended to them, and a copy of the original is kept
under .orgdown/import-backups/<timestamp>/ before the first write.
`;

const VALUED = new Set([
  '--source',
  '--workspace',
  '--out',
  '--report',
  '--granularity',
]);

/** Parses the small command line this script needs. */
const readArguments = (argv) => {
  const options = new Map();
  let apply = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') {
      options.set('--help', 'true');
    } else if (argument === '--apply') {
      apply = true;
    } else if (argument === '--dry-run') {
      apply = false;
    } else if (VALUED.has(argument)) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${argument} needs a value`);
      }
      options.set(argument, value);
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return { options, apply };
};

/** Day names Org and `org-journal` write in date headlines. */
const WEEKDAY_PATTERN = 'Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?';

const DAY_HEADER_PATTERNS = [
  new RegExp(`^(${WEEKDAY_PATTERN}),?\\s+(\\d{1,2})/(\\d{1,2})/(\\d{2}|\\d{4})\\s*$`, 'i'),
  new RegExp(`^(${WEEKDAY_PATTERN}),?\\s+(\\d{4})-(\\d{2})-(\\d{2})\\s*$`, 'i'),
  /^(\d{4})-(\d{2})-(\d{2})(?:\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*)?\s*$/i,
];

const HEADING_PATTERN = /^(\*+)\s+(.*)$/;
const TIME_PREFIX_PATTERN = /^(\d{1,2}):(\d{2})\s+(.*)$/;
const LEADING_STAMP_PATTERN = /^<(\d{4})-(\d{2})-(\d{2})(?:\s+[^>]*)?>\s*/;
const TODO_PATTERN = /^(TODO|DONE|WAIT|WAITING|HOLD|CANCELED|CANCELLED|NEXT|STARTED)\b\s*/;
const PRIORITY_PATTERN = /^\[#([A-Z])\]\s*/;
const TAG_PATTERN = /^(.*?)\s+(:(?:[^\s:]+:)+)\s*$/u;
const CLOCK_PATTERN = /^\s*CLOCK:\s*\[(\d{4})-(\d{2})-(\d{2})\s+\S+\s+(\d{1,2}):(\d{2})/;
const FILE_DAY_PATTERN = /^(\d{4})[_-](\d{2})[_-](\d{2})\.org$/i;

const pad = (value) => String(value).padStart(2, '0');

/** Formats a local calendar date as `YYYY-MM-DD`. */
const formatDay = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

/** Returns a valid local date, or `null` when the numbers are not a real day. */
const localDate = (year, month, day) => {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

/** Reads a date headline, or returns `null` when the title is not one. */
export const dayHeaderOf = (title) => {
  const numeric = DAY_HEADER_PATTERNS[0].exec(title);
  if (numeric !== null) {
    const rawYear = Number(numeric[4]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const date = localDate(year, Number(numeric[2]), Number(numeric[3]));
    return date === null ? null : formatDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  const dottedWeekday = DAY_HEADER_PATTERNS[1].exec(title);
  if (dottedWeekday !== null) {
    const date = localDate(Number(dottedWeekday[2]), Number(dottedWeekday[3]), Number(dottedWeekday[4]));
    return date === null ? null : formatDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  const iso = DAY_HEADER_PATTERNS[2].exec(title);
  if (iso !== null) {
    const date = localDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return date === null ? null : formatDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  return null;
};

/** Reads the day from a file name such as `2024_08_05.org`. */
export const fileDayOf = (filename) => {
  const match = FILE_DAY_PATTERN.exec(filename);
  if (match === null) {
    return null;
  }
  const date = localDate(Number(match[1]), Number(match[2]), Number(match[3]));
  return date === null ? null : formatDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
};

/** Splits every heading into its line, level and raw title. */
const headingsOf = (lines) => {
  const headings = [];
  lines.forEach((line, index) => {
    const match = HEADING_PATTERN.exec(line);
    if (match !== null) {
      headings.push({ line: index, level: match[1].length, title: match[2].trim() });
    }
  });
  return headings.map((heading, index) => {
    const next = headings.slice(index + 1).find((candidate) => candidate.level <= heading.level);
    return {
      ...heading,
      subtreeEnd: next?.line ?? lines.length,
    };
  });
};

/**
 * Splits an entry headline into the pieces the destination owns and the text
 * the user wrote.
 */
export const entryPartsOf = (title) => {
  let rest = title;
  const todoMatch = TODO_PATTERN.exec(rest);
  const todo = todoMatch?.[1] ?? null;
  if (todoMatch !== null) {
    rest = rest.slice(todoMatch[0].length);
  }
  const priorityMatch = PRIORITY_PATTERN.exec(rest);
  const priority = priorityMatch?.[1] ?? null;
  if (priorityMatch !== null) {
    rest = rest.slice(priorityMatch[0].length);
  }

  const time = TIME_PREFIX_PATTERN.exec(rest);
  const explicitTime = time === null ? null : { hour: Number(time[1]), minute: Number(time[2]) };
  if (time !== null) {
    rest = time[3];
  }

  const stamp = LEADING_STAMP_PATTERN.exec(rest);
  const stampDay =
    stamp === null
      ? null
      : formatDay(Number(stamp[1]), Number(stamp[2]), Number(stamp[3]));
  if (stamp !== null) {
    rest = rest.slice(stamp[0].length);
  }

  const tagMatch = TAG_PATTERN.exec(rest);
  const tags = tagMatch?.[2] ?? null;
  if (tagMatch !== null) {
    rest = tagMatch[1];
  }

  const firstLine = [todo, priority === null ? null : `[#${priority}]`, rest.trim(), tags]
    .filter((part) => part !== null && part !== '')
    .join(' ');

  return {
    firstLine: firstLine === '' ? '(untitled)' : firstLine,
    explicitTime,
    stampDay,
  };
};

/**
 * Reads one source file into entry records.
 *
 * A heading is an entry when it is level 1, or when its parent is a date
 * headline. Anything deeper belongs to the entry above it and is kept as body
 * text.
 */
export const entriesOfFile = (text, fileDay) => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const headings = headingsOf(lines);
  const stack = [];
  let currentDay = fileDay;
  const entries = [];
  const skipped = [];

  for (const heading of headings) {
    while (stack.length > 0 && stack[stack.length - 1].level >= heading.level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1] ?? null;
    const day = dayHeaderOf(heading.title);

    let kind = 'body';
    if (day !== null) {
      kind = 'day';
      currentDay = day;
    } else if (heading.level === 1 || parent?.kind === 'day') {
      kind = 'entry';
    }
    stack.push({ level: heading.level, kind });

    if (kind !== 'entry') {
      continue;
    }

    const parts = entryPartsOf(heading.title);
    const body = lines
      .slice(heading.line + 1, heading.subtreeEnd)
      .map((line) => line.replace(/\s+$/u, ''));
    while (body.length > 0 && body[0].trim() === '') {
      body.shift();
    }
    while (body.length > 0 && body[body.length - 1].trim() === '') {
      body.pop();
    }

    const clockTime = body.map((line) => CLOCK_PATTERN.exec(line)).find(Boolean);
    const explicitTime =
      parts.explicitTime ??
      (clockTime === undefined
        ? null
        : { hour: Number(clockTime[4]), minute: Number(clockTime[5]) });
    const entryDay = parts.stampDay ?? currentDay;
    if (entryDay === null) {
      skipped.push({ line: heading.line + 1, title: heading.title, reason: 'no date' });
      continue;
    }

    entries.push({
      sourceLine: heading.line + 1,
      day: entryDay,
      explicitTime,
      content: body.length === 0 ? parts.firstLine : `${parts.firstLine}\n${body.join('\n')}`,
      title: heading.title,
    });
  }

  return { entries, skipped };
};

/** Walks a directory for every `.org` file, in a stable order. */
export const orgFilesOf = (root) => {
  const files = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const full = path.join(directory, name);
      const stats = statSync(full);
      if (stats.isDirectory()) {
        walk(full);
      } else if (stats.isFile() && name.endsWith('.org')) {
        files.push(full);
      }
    }
  };
  walk(root);
  return files;
};

/** Builds a stable UUID-shaped id for a source entry. */
export const stableId = (key) => {
  const digest = createHash('sha1')
    .update(`orgdown-org-journal-import:${key}`)
    .digest()
    .subarray(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** Turns an entry record into the draft the core writer expects. */
export const draftOf = (entry, sourcePath, sourceRoot) => {
  const [year, month, day] = entry.day.split('-').map(Number);
  const created = new Date(
    year,
    month - 1,
    day,
    entry.hour ?? entry.explicitTime?.hour ?? 0,
    entry.minute ?? entry.explicitTime?.minute ?? 0,
    entry.second ?? 0,
    0,
  );
  const createdAt = created.toISOString();
  return {
    id: stableId(
      `${path.relative(sourceRoot, sourcePath)}:${entry.sourceLine}:${entry.day}:${entry.title}`,
    ),
    content: entry.content,
    createdAt,
    updatedAt: createdAt,
    sourceUrl: null,
    capturedFrom: null,
    capturedApp: null,
    capturedWindow: null,
    proposedBy: null,
    calendarUid: null,
    planning: null,
  };
};

/**
 * Assigns a time to entries whose source has no time of day.
 *
 * An untimed entry keeps the conventional `00:00` display, and consecutive
 * untimed entries differ only in seconds. That preserves their order without
 * pretending the source recorded a minute it did not.
 */
export const assignSyntheticTimes = (entries) => {
  const byDay = new Map();
  for (const entry of entries) {
    const group = byDay.get(entry.day) ?? [];
    group.push(entry);
    byDay.set(entry.day, group);
  }
  for (const group of byDay.values()) {
    const used = new Set();
    for (const entry of group) {
      let absolute = entry.explicitTime === null ? 0 : entry.explicitTime.hour * 3600 + entry.explicitTime.minute * 60;
      while (used.has(absolute)) {
        absolute += 1;
      }
      used.add(absolute);
      entry.hour = Math.floor(absolute / 3600) % 24;
      entry.minute = Math.floor(absolute / 60) % 60;
      entry.second = absolute % 60;
    }
  }
};

/** Reads the workspace's configured granularity. */
const granularityOf = (workspace) => {
  const settingsPath = path.join(workspace, '.orgdown', 'config.json');
  if (!existsSync(settingsPath)) {
    return 'weekly';
  }
  const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
  const value = settings.journalGranularity;
  return ['daily', 'weekly', 'monthly', 'yearly'].includes(value) ? value : 'weekly';
};

/**
 * Sorts drafts oldest-first.
 *
 * The writer inserts each new entry before the first older one, so replaying
 * history in this order produces the newest-first file the timeline expects.
 */
const oldestFirst = (left, right) => left.createdAt.localeCompare(right.createdAt);

/** Builds one bucket's text from its drafts. */
export const buildBucket = (drafts, bucket) =>
  [...drafts]
    .sort(oldestFirst)
    .reduce((text, draft) => appendJournalEntry(text, draft, bucket), '');

/** Builds the text of one day section for a day the bucket does not have yet. */
const buildDaySection = (day, drafts, bucket) => {
  const text = [...drafts]
    .sort(oldestFirst)
    .reduce((next, draft) => appendJournalEntry(next, draft, bucket), '');
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((line) => line === `* ${day}`);
  if (start === -1) {
    return [];
  }
  const section = lines.slice(start);
  while (section.length > 0 && section[section.length - 1].trim() === '') {
    section.pop();
  }
  return section;
};

/** Finds the level-1 date headings in a bucket, newest first as stored. */
const dayHeadingsOf = (text) =>
  parseOrgDocument(text).headings.filter(
    (heading) => heading.level === 1 && /^\d{4}-\d{2}-\d{2}/.test(heading.title),
  );

/** Merges drafts into an existing bucket without duplicating ids. */
export const mergeBucket = (text, drafts, bucket) => {
  const existing = new Set(readJournalEntries(text).map((entry) => entry.id));
  const remaining = drafts.filter((draft) => !existing.has(draft.id));
  if (remaining.length === 0) {
    return text;
  }
  if (bucket.granularity === 'daily') {
    return [...remaining]
      .sort(oldestFirst)
      .reduce((next, draft) => appendJournalEntry(next, draft, bucket), text);
  }

  const byDay = new Map();
  for (const draft of remaining) {
    const day = localDayOf(draft.createdAt);
    const group = byDay.get(day) ?? [];
    group.push(draft);
    byDay.set(day, group);
  }

  let next = text;
  const existingDays = new Set(dayHeadingsOf(next).map((heading) => heading.title.slice(0, 10)));
  for (const day of [...byDay.keys()].sort()) {
    const dayDrafts = byDay.get(day);
    if (existingDays.has(day)) {
      next = [...dayDrafts]
        .sort(oldestFirst)
        .reduce((textSoFar, draft) => appendJournalEntry(textSoFar, draft, bucket), next);
      continue;
    }
    const section = buildDaySection(day, dayDrafts, bucket);
    if (section.length === 0) {
      continue;
    }
    const lines = next.replace(/\r\n?/g, '\n').split('\n');
    if (lines[lines.length - 1] === '') {
      lines.pop();
    }
    const firstOlder = dayHeadingsOf(next).find((heading) => heading.title.slice(0, 10) < day);
    next = `${insertBlockAt(lines, firstOlder?.line ?? lines.length, section).join('\n')}\n`;
    existingDays.add(day);
  }
  return next;
};

const main = () => {
  const { options, apply } = readArguments(process.argv.slice(2));
  if (options.has('--help')) {
    process.stdout.write(HELP);
    return;
  }

  const sourceRoot = path.resolve(options.get('--source') ?? '');
  const workspace = path.resolve(options.get('--workspace') ?? '');
  if (!options.has('--source') || !options.has('--workspace')) {
    process.stderr.write('Both --source and --workspace are required.\n');
    process.exitCode = 2;
    return;
  }
  if (!existsSync(sourceRoot) || !statSync(sourceRoot).isDirectory()) {
    throw new Error(`Source directory does not exist: ${sourceRoot}`);
  }
  if (!existsSync(workspace) || !statSync(workspace).isDirectory()) {
    throw new Error(`Workspace directory does not exist: ${workspace}`);
  }

  const granularity = options.get('--granularity') ?? granularityOf(workspace);
  const stamp = new Date().toISOString().replace(/[:.]/gu, '-');
  const staging =
    options.get('--out') ??
    path.join('/tmp', `orgdown-org-journal-import-${stamp}`);
  const reportPath =
    options.get('--report') ?? path.join(staging, 'report.json');

  const files = orgFilesOf(sourceRoot);
  const entries = [];
  const skipped = [];
  for (const file of files) {
    const read = entriesOfFile(readFileSync(file, 'utf8'), fileDayOf(path.basename(file)));
    for (const entry of read.entries) {
      entries.push({ ...entry, sourcePath: file });
    }
    for (const skip of read.skipped) {
      skipped.push({ sourcePath: file, ...skip });
    }
  }

  assignSyntheticTimes(entries);
  const drafts = entries.map((entry) => ({ entry, draft: draftOf(entry, entry.sourcePath, sourceRoot) }));

  const buckets = new Map();
  for (const { draft } of drafts) {
    const bucket = bucketForEntry(draft, granularity);
    const group = buckets.get(bucket.path) ?? { bucket, drafts: [] };
    group.drafts.push(draft);
    buckets.set(bucket.path, group);
  }

  mkdirSync(staging, { recursive: true });
  const generated = [];
  for (const { bucket, drafts: bucketDrafts } of buckets.values()) {
    const text = buildBucket(bucketDrafts, bucket);
    const target = path.join(staging, bucket.path);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text, 'utf8');
    generated.push({
      path: bucket.path,
      bucketId: bucket.id,
      entries: readJournalEntries(text).length,
      days: new Set(readJournalEntries(text).map((entry) => entry.day)).size,
    });
  }

  const report = {
    source: sourceRoot,
    workspace,
    granularity,
    apply,
    staging,
    files: files.length,
    entries: drafts.length,
    skipped,
    buckets: generated.sort((left, right) => left.path.localeCompare(right.path)),
  };
  mkdirSync(path.dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  process.stdout.write(
    [
      `Read ${files.length} file(s) and ${drafts.length} entries from ${sourceRoot}`,
      `Granularity: ${granularity}; buckets: ${generated.length}; skipped: ${skipped.length}`,
      `Staged in: ${staging}`,
      `Report: ${reportPath}`,
    ].join('\n') + '\n',
  );

  if (!apply) {
    process.stdout.write('Dry run: the workspace was not changed.\n');
    return;
  }

  const backupRoot = path.join(workspace, '.orgdown', 'import-backups', stamp);
  let written = 0;
  for (const bucket of generated) {
    const stagedPath = path.join(staging, bucket.path);
    const targetPath = path.join(workspace, bucket.path);
    const before = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null;
    const next =
      before === null
        ? readFileSync(stagedPath, 'utf8')
        : mergeBucket(before, buckets.get(bucket.path).drafts, buckets.get(bucket.path).bucket);
    if (before === next) {
      continue;
    }
    if (before !== null) {
      const backup = path.join(backupRoot, bucket.path);
      mkdirSync(path.dirname(backup), { recursive: true });
      copyFileSync(targetPath, backup);
    }
    mkdirSync(path.dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, next, 'utf8');
    written += 1;
  }
  process.stdout.write(`Applied: ${written} bucket file(s) changed.\n`);
};

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main();
}
