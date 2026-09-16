import type { StoragePort } from '@/shared/lib/storage';

/**
 * An agent's answer to a question about one subject, kept beside the workspace.
 *
 * Four features ask the user's agent a question whose answer is worth more than
 * the click that fetched it — what else belongs with this note (`ADR-0170`),
 * what is worth going back to (`ADR-0166`), what is emerging (`ADR-0174`), what
 * this note may be missing (`ADR-0174`) — and every one of them used to keep the
 * answer in a `useState`: leaving the page threw it away, and coming back bought
 * the same sentence twice.
 *
 * They are all the same *fact*: somebody read some candidates and said which
 * ones matter, and why. So they are all the same file shape, written once here:
 * an answer is **dated** (it is about a workspace that keeps being written in),
 * it **names the agent** (the line above the list says who said it), and it
 * remembers **how many documents were shown** (a restored sentence that counted
 * its own rows would claim the agent read one document).
 *
 * This module owns the envelope and nothing else. What a row *is* belongs to the
 * feature that asked the question: a document and a reason, a word and a
 * proposed name, a section and a topic to write. The row reader is passed in, so
 * a file this module cannot make sense of reads as "nothing remembered" — which
 * costs at most one more question (`ADR-0002`: a judgement about the material is
 * not the material, and deleting this file loses no word the user wrote).
 */

/** What one answer looks like on disk. */
export interface StoredAnswer<Row> {
  /** When the agent answered, as an ISO moment. */
  readonly at: string;
  /** Which agent answered, for the line that names it. */
  readonly agent: string;
  /** How many candidates the program showed it. */
  readonly readCount: number;
  /** What it kept, in its own order. */
  readonly rows: readonly Row[];
}

/** Where one kind of answer lives, and how long it is worth keeping. */
export interface AnswerMemory<Row> {
  /** The file beside the workspace, e.g. `.orgdown/discoveries.json`. */
  readonly file: string;
  /**
   * How many days an answer lasts.
   *
   * Thirty, wherever a feature has not argued for something else: a suggestion
   * older than the thing it was about is advice about a different workspace.
   */
  readonly days: number;
  /**
   * Reads one row.
   *
   * A row that cannot be read — the wrong shape, an id that is empty, a payload
   * the feature cannot act on — is dropped rather than repaired, and an answer
   * that loses every row reads as nothing remembered.
   *
   * @param value - One entry of the file's `rows` array.
   * @returns The row, or `null`.
   */
  readonly readRow: (value: unknown) => Row | null;
}

/** Everything about the map that does not depend on the row shape. */
const readMap = async (
  storage: StoragePort,
  memory: AnswerMemory<unknown>,
  now: Date,
): Promise<Record<string, StoredAnswer<unknown>>> => {
  const text = await storage.readText(memory.file).catch(() => null);
  return text === null ? {} : parseMap(text, memory, now);
};

/**
 * Reads what was remembered for one subject.
 *
 * Tolerant, like every derived file here: no file, a broken one, a record with
 * no readable date, or one older than the window all read as "nothing
 * remembered", which costs at most one more question.
 *
 * @param storage - Workspace carrier.
 * @param subject - What the question was about, e.g. `note:间隔重复`.
 * @param memory - Where that kind of answer lives.
 * @param options - The moment, for the retention rule.
 * @returns The answer, or `null`.
 */
export const readAnswer = async <Row>(
  storage: StoragePort,
  subject: string,
  memory: AnswerMemory<Row>,
  options: { readonly now: Date },
): Promise<StoredAnswer<Row> | null> => {
  const entries = await readMap(storage, memory as AnswerMemory<unknown>, options.now);
  return (entries[subject] as StoredAnswer<Row> | undefined) ?? null;
};

/**
 * Remembers one subject's answer, and keeps the others.
 *
 * @param storage - Workspace carrier.
 * @param subject - What the question was about.
 * @param answer - When it was answered, by whom, and what was kept.
 * @param memory - Where that kind of answer lives.
 * @param options - The moment, for pruning.
 */
export const rememberAnswer = async <Row>(
  storage: StoragePort,
  subject: string,
  answer: StoredAnswer<Row>,
  memory: AnswerMemory<Row>,
  options: { readonly now: Date },
): Promise<void> => {
  const entries = await readMap(storage, memory as AnswerMemory<unknown>, options.now);
  /*
   * An answer that kept nothing is forgotten rather than stored: "it looked and
   * found nothing" is said on the day it is asked, and a stored emptiness would
   * suppress the next question forever.
   */
  if (answer.rows.length === 0) {
    delete entries[subject];
  } else {
    entries[subject] = answer as StoredAnswer<unknown>;
  }
  await writeMap(storage, memory.file, entries);
};

/**
 * Forgets one subject, so the next visit asks again.
 *
 * @param storage - Workspace carrier.
 * @param subject - What the question was about.
 * @param memory - Where that kind of answer lives.
 * @param options - The moment, for pruning.
 */
export const forgetAnswer = async <Row>(
  storage: StoragePort,
  subject: string,
  memory: AnswerMemory<Row>,
  options: { readonly now: Date },
): Promise<void> => {
  const entries = await readMap(storage, memory as AnswerMemory<unknown>, options.now);
  if (!(subject in entries)) {
    return;
  }
  delete entries[subject];
  await writeMap(storage, memory.file, entries);
};

/**
 * Every subject's answer that is still worth keeping.
 *
 * @param text - The file's contents.
 * @param memory - Where that kind of answer lives.
 * @param now - The moment, for the retention rule.
 * @returns The answers, by subject.
 */
const parseMap = (
  text: string,
  memory: AnswerMemory<unknown>,
  now: Date,
): Record<string, StoredAnswer<unknown>> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return {};
  }

  const raw = (parsed as { readonly entries?: unknown }).entries;
  if (typeof raw !== 'object' || raw === null) {
    return {};
  }

  const cutoff = now.getTime() - memory.days * 24 * 60 * 60 * 1000;
  const entries: Record<string, StoredAnswer<unknown>> = {};
  for (const [subject, value] of Object.entries(raw as Record<string, unknown>)) {
    const answer = readRecord(value, memory, cutoff);
    if (answer !== null) {
      entries[subject] = answer;
    }
  }
  return entries;
};

/**
 * One record, if it is still worth keeping.
 *
 * @param value - The parsed value.
 * @param memory - Where that kind of answer lives.
 * @param cutoff - Milliseconds before which a record is too old.
 * @returns The record, or `null`.
 */
const readRecord = (
  value: unknown,
  memory: AnswerMemory<unknown>,
  cutoff: number,
): StoredAnswer<unknown> | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const record = value as {
    readonly at?: unknown;
    readonly agent?: unknown;
    readonly readCount?: unknown;
    readonly rows?: unknown;
  };
  const at = typeof record.at === 'string' ? record.at : '';
  const moment = Date.parse(at);
  if (Number.isNaN(moment) || moment < cutoff || !Array.isArray(record.rows)) {
    return null;
  }

  const rows: unknown[] = [];
  for (const entry of record.rows) {
    const row = memory.readRow(entry);
    if (row !== null) {
      rows.push(row);
    }
  }
  if (rows.length === 0) {
    return null;
  }

  return {
    at,
    agent: typeof record.agent === 'string' ? record.agent : '',
    readCount:
      typeof record.readCount === 'number' && record.readCount > 0
        ? record.readCount
        : rows.length,
    rows,
  };
};

/**
 * Writes the whole map.
 *
 * @param storage - Workspace carrier.
 * @param file - Where that kind of answer lives.
 * @param entries - The answers to keep, already pruned by the caller.
 */
const writeMap = async (
  storage: StoragePort,
  file: string,
  entries: Readonly<Record<string, StoredAnswer<unknown>>>,
): Promise<void> => {
  await storage.writeText(file, `${JSON.stringify({ version: 1, entries }, null, 2)}\n`);
};
