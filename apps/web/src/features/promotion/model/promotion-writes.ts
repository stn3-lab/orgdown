// The three writes a promotion can make (`F-CI-001` US4, `ADR-0032`).
//
// Kept apart from the page that offers them, because two pages do: the timeline,
// where a record is read, and the review, where records nothing has come of are
// collected. A second copy of "write the task into the record" would be a second
// answer to the same question, and the two would drift.

import { journalReference } from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type { JournalRepository } from '@/entities/journal-entry/api/journal-repository';
import type { NoteRepository } from '@/entities/note/api/note-repository';
import { hasTask, promoteToTask, promotionTitle } from './promotion';
import type { PromotionTarget } from '../components/PromoteDialog';

/** What a promotion needs from the application around it. */
export interface PromotionDeps {
  /** The journal, for writing into the record the promotion came from. */
  readonly repository: JournalRepository;
  /** The notes, for the destination that makes a new one. */
  readonly noteRepository: NoteRepository;
  /** Today's list, for the destination that adds to it (`F-TPM-001`). */
  readonly addToMyDay: (key: string) => void;
  /** Opens the note a promotion created. */
  readonly openNote: (slug: string) => void;
}

/** What a promotion did. */
export interface PromotionOutcome {
  /** Whether anything was written. */
  readonly changed: boolean;
  /** What to tell the user, in one sentence. */
  readonly message: string;
}

/**
 * Sends a record somewhere, without touching what was written.
 *
 * @param ref - The record, and the bucket that holds it.
 * @param selection - Text the user selected inside it, or `null` for the whole
 *   record (`F-CI-001` AC3).
 * @param target - Where it is going.
 * @param deps - The repositories and the two lists it writes to.
 * @returns What changed, and what to say about it.
 */
export const promote = async (
  ref: JournalEntryRef,
  selection: string | null,
  target: PromotionTarget,
  deps: PromotionDeps,
): Promise<PromotionOutcome> => {
  const source = { content: ref.entry.content, selection };
  const title = promotionTitle(source);
  if (title === '') {
    return { changed: false, message: '这条记录是空的，没法提升。' };
  }

  if (target === 'note') {
    /*
     * A selection becomes a note about *that* sentence: its words are the title
     * and the body starts from them, because the rest of the record is a
     * different thought. The whole record keeps its shape — first line as the
     * title, the rest as the body — and either way the note names where it came
     * from (`ADR-0027`).
     */
    const [, ...rest] = ref.entry.content.split('\n');
    const body =
      selection === null
        ? [...rest, '', journalReference(ref.entry.id)].join('\n').trim()
        : `${selection}\n\n${journalReference(ref.entry.id)}`;
    const note = await deps.noteRepository.create({ title: title.slice(0, 120), body });
    deps.openNote(note.slug);
    return { changed: true, message: '已整理成笔记。' };
  }

  // A task joins the record it came from, so it inherits the record's dates and
  // leads back to it (`ADR-0030`).
  const promoted = promoteToTask(source);
  if (!promoted.added && !hasTask(ref.entry.content, title)) {
    return { changed: false, message: '这条记录还没有可以写待办的地方。' };
  }
  if (promoted.added) {
    await deps.repository.update(ref, promoted.content);
  }
  if (target === 'today') {
    deps.addToMyDay(`journal:${ref.entry.id}:${promoted.lineIndex}`);
    return {
      changed: true,
      message: promoted.added
        ? '已提升为待办，并加进「我的一天」。'
        : '这件事已经在这条记录的待办里了，已加进「我的一天」。',
    };
  }
  return {
    changed: promoted.added,
    message: promoted.added
      ? '已提升为待办，就在这条记录里。'
      : '这件事已经在这条记录的待办里了。',
  };
};
