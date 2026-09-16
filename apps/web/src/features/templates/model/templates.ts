/**
 * Templates in the workspace (`F-OE-011`, `ADR-0019`).
 *
 * A template is an Org file under `.orgdown/templates/`, read when the picker
 * opens and expanded when it is used. Nothing here writes to the journal: a
 * template produces text, and the user decides what happens to it.
 */

import {
  expandTemplate,
  TEMPLATE_DIRECTORY,
  templateNameFromPath,
  templatePath,
} from '@orgdown/orgdown-core';
import { markWorkspaceChanged } from '@/app/providers/use-workspace-repositories';
import type { StoragePort } from '@/shared/lib/storage';

/** One template, as the picker needs it. */
export interface TemplateSummary {
  /** Workspace-relative path, which is also its identity. */
  readonly path: string;
  /** Name of the template: the file's own name (`ADR-0019`). */
  readonly name: string;
  /** First line, without its leading stars — what the template is about. */
  readonly title: string | null;
  /** Raw contents, placeholders and all. */
  readonly text: string;
}

/**
 * Reads the templates of a workspace, in name order.
 *
 * A file that cannot be read is left out rather than shown as an empty
 * template: a picker entry that inserts nothing is worse than one that is not
 * there.
 *
 * @param storage - Workspace carrier.
 * @returns The templates, sorted by name.
 */
export const listTemplates = async (storage: StoragePort): Promise<readonly TemplateSummary[]> => {
  const paths = await storage.list(TEMPLATE_DIRECTORY);

  const templates = await Promise.all(
    paths.map(async (path): Promise<TemplateSummary | null> => {
      const name = templateNameFromPath(path);
      if (name === null) {
        return null;
      }

      const text = await storage.readText(path);
      if (text === null) {
        return null;
      }

      const [first = ''] = text.split('\n').filter((line) => line.trim() !== '');
      const title = first.replace(/^\*+\s*/, '').trim();
      return { path, name, title: title === '' ? null : title, text };
    }),
  );

  return templates
    .flatMap((template) => (template === null ? [] : [template]))
    .sort((left, right) => left.name.localeCompare(right.name));
};

/**
 * Where a template's text goes when it is used.
 *
 * A template is a block of Org, not a word: it starts on its own line and ends
 * on its own line, or a bullet pasted mid-sentence would not be a bullet and a
 * heading would not be a heading. That is the one difference from inserting a
 * link, which is a word and belongs exactly where the caret is.
 *
 * @param value - Current field contents.
 * @param start - Selection start.
 * @param end - Selection end.
 * @param template - Template to use.
 * @param now - Clock, for tests.
 * @returns The new text and where the caret belongs.
 */
export const templateInsertion = (
  value: string,
  start: number,
  end: number,
  template: TemplateSummary,
  now?: Date,
  answers?: readonly string[],
): { readonly text: string; readonly caret: number } => {
  const before = value.slice(0, start);
  const after = value.slice(end);
  /*
   * The file ends with a newline because text files do; the insertion does not,
   * or every template would leave a blank line behind it.
   */
  const snippet = expandTemplate(template.text, {
    ...(now === undefined ? {} : { now }),
    ...(answers === undefined ? {} : { answers }),
  }).replace(/\n+$/, '');

  const lead = before === '' || before.endsWith('\n') ? '' : '\n';
  const tail = after === '' || after.startsWith('\n') ? '' : '\n';
  const inserted = `${lead}${snippet}${tail}`;

  /*
   * The caret goes at the end of the template, not at the end of everything
   * inserted: the newline below it separates it from what was already written,
   * and the user is about to fill the template in.
   */
  return {
    text: `${before}${inserted}${after}`,
    caret: before.length + lead.length + snippet.length,
  };
};

/**
 * Writes a template into the workspace.
 *
 * Writing over an existing name is allowed — that is how a template is
 * improved — but the answer says so, because "saved" and "replaced" are
 * different things to have done to someone's file.
 *
 * @param storage - Workspace carrier.
 * @param name - Name to file it under.
 * @param text - Template contents, placeholders and all.
 * @returns The path and whether something was already there, or `null` when the
 *   name is unusable.
 */
export const saveTemplate = async (
  storage: StoragePort,
  name: string,
  text: string,
): Promise<{ readonly path: string; readonly replaced: boolean } | null> => {
  const path = templatePath(name);
  if (path === null) {
    return null;
  }

  const existing = await storage.readText(path);
  // A trailing newline is what a text file wants, and what every other writer
  // in this workspace leaves behind.
  await storage.writeText(path, `${text.replace(/\s+$/, '')}\n`);
  /*
   * The picker is a derived view, so it has to learn about this the way every
   * other view does: through the workspace's change counter. A second writer
   * that forgot to move it would leave the new template invisible until reload.
   */
  markWorkspaceChanged(storage);
  return { path, replaced: existing !== null };
};

/** What a change to the templates folder did. */
export type TemplateChange =
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly reason: string };

/**
 * Renames a template (`F-OE-011` US-OE-011.2).
 *
 * A template's name **is** its file name (`ADR-0019`), so renaming is a file
 * operation: the text is written at the new path and the old file is removed.
 * Two steps, and the order is the safe one to be interrupted in — a crash
 * between them leaves the template **twice** rather than nowhere, and a
 * duplicate is something a person fixes in a second.
 *
 * Nothing is overwritten: a name that is already taken is refused with a reason
 * rather than silently replacing somebody's template, which is the opposite of
 * what `saveTemplate` does — there the user is deliberately saving over the
 * template they just used.
 *
 * @param storage - Workspace carrier.
 * @param from - The template's path today.
 * @param name - The name to give it.
 * @returns Where it is now, or why it could not be moved.
 */
export const renameTemplate = async (
  storage: StoragePort,
  from: string,
  name: string,
): Promise<TemplateChange> => {
  const path = templatePath(name);
  if (path === null) {
    return { ok: false, reason: '这个名字不能当文件名，换一个。' };
  }
  if (path === from) {
    return { ok: true, path };
  }

  const text = await storage.readText(from);
  if (text === null) {
    return { ok: false, reason: '这个模板已经不在了，刷新一下。' };
  }
  if ((await storage.readText(path)) !== null) {
    return { ok: false, reason: `已经有一个叫「${templateNameFromPath(path) ?? name}」的模板了。` };
  }

  await storage.writeText(path, text);
  await storage.remove(from);
  markWorkspaceChanged(storage);
  return { ok: true, path };
};

/**
 * Deletes a template.
 *
 * The file goes; nothing else in the workspace pointed at it, because a template
 * is text that was *already* expanded when it was used (`ADR-0019`) — a document
 * made from it does not hold a reference back.
 *
 * @param storage - Workspace carrier.
 * @param path - The template's path.
 * @returns Where it was, or why it could not be removed.
 */
export const deleteTemplate = async (
  storage: StoragePort,
  path: string,
): Promise<TemplateChange> => {
  if (templateNameFromPath(path) === null) {
    return { ok: false, reason: '这不是一个模板文件。' };
  }
  await storage.remove(path);
  markWorkspaceChanged(storage);
  return { ok: true, path };
};
