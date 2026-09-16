import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { editDocumentPrompt } from '@/ai/prompts/edit-document-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import {
  composeSegments,
  diffSegments,
  type DiffSegment,
} from '@/shared/lib/text/line-diff';
import { extractProposedRewrite, proseOfAnswer } from './model/proposed-rewrite';

/** One Agent-mode pass over a document (`F-IA-007` US-IA-007-006). */
export interface DocumentEdit {
  /** Whether a request is in flight. */
  readonly isAsking: boolean;
  /** What the agent said around the proposal, for the panel to show. */
  readonly note: string | null;
  /** The comparison between the document and the proposal. */
  readonly segments: readonly DiffSegment[];
  /** Ids of the changes the user has accepted. */
  readonly accepted: ReadonlySet<string>;
  /** Which agent answered, so the panel can say (`AC-US1-10`). */
  readonly agent: string | null;
  /** The document that would be written if the current choices were applied. */
  readonly preview: string;
  /** Whether anything would change. */
  readonly isPending: boolean;
  /** Asks for a pass. */
  readonly ask: (instruction: string) => void;
  /** Takes or drops one change. */
  readonly toggle: (id: string) => void;
  /** Takes every change the agent proposed. */
  readonly acceptAll: () => void;
  /** Writes the accepted result. */
  readonly apply: () => void;
  /** Throws the proposal away and starts over. */
  readonly reset: () => void;
}

/** Options for {@link useDocumentEdit}. */
export interface DocumentEditOptions {
  /** Title of the note, so the prompt can talk about the document by name. */
  readonly title: string;
  /** Current document, read at the moment the instruction is sent. */
  readonly read: () => string;
  /** Runs a prompt through the user's own local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
  /** Writes the accepted document back. */
  readonly onApply: (text: string) => Promise<void>;
  /**
   * Builds the prompt for one pass.
   *
   * The *shape* of the pass is this hook's business — ask, compare, take what
   * you want, apply — and *what is asked* is the caller's: the note page asks
   * for an edit of the document it has, and a workbench asks for a composition
   * out of its materials (`ADR-0130`). The default is the document-editing
   * prompt, which is what every existing caller means.
   */
  readonly prompt?:
    | ((input: { readonly title: string; readonly document: string; readonly instruction: string }) => string)
    | undefined;
  /**
   * Whether a pass may start from an empty document.
   *
   * The note page edits what is there; a workbench may start from nothing — a
   * brand-new note is exactly the case its materials are for — so it says so
   * rather than teaching the hook about canvases.
   */
  readonly allowEmptyDocument?: boolean | undefined;
}

/**
 * Runs one Agent-mode instruction over a whole document.
 *
 * The shape of the interaction is the point (`US-IA-007-006`): ask, look at
 * what would change, and take the parts worth taking. Nothing is written until
 * the user says so, and the write goes through the same path a manual edit
 * takes, so one Cmd+Z puts the document back (`F-OE-016`).
 *
 * Every change starts accepted. The agent was asked to do one thing and did it;
 * making the user click each line to agree with their own instruction would be
 * ceremony. What the review is for is the case where it did *more* than asked.
 *
 * @param options - Document reader, agent runner and write callback.
 * @returns The pass, its comparison and its actions.
 */
export const useDocumentEdit = ({
  title,
  read,
  run,
  onApply,
  prompt,
  allowEmptyDocument = false,
}: DocumentEditOptions): DocumentEdit => {
  const [isAsking, setIsAsking] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [proposal, setProposal] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  const [segments, setSegments] = useState<readonly DiffSegment[]>([]);

  const reset = useMemoizedFn(() => {
    setBefore(null);
    setProposal(null);
    setNote(null);
    setAgent(null);
    setAccepted(new Set());
    setSegments([]);
  });

  const ask = useMemoizedFn(async (instruction: string) => {
    const document = read();
    const trimmed = instruction.trim();
    if (trimmed === '' || (!allowEmptyDocument && document.trim() === '')) {
      return;
    }

    setIsAsking(true);
    const answer = await run(
      prompt?.({ title, document, instruction: trimmed }) ??
        editDocumentPrompt.build({ title, document, instruction: trimmed }),
    );
    setIsAsking(false);
    if (answer === null) {
      // The bridge already explained itself through its own error state.
      return;
    }

    const proposed = extractProposedRewrite(answer.text);
    const comparison = proposed === null ? [] : diffSegments(document, proposed);
    setAgent(answer.agent);
    setBefore(document);
    setProposal(proposed);
    setNote(proposed === null ? answer.text.trim() : proseOfAnswer(answer.text));
    setSegments(comparison);
    // Everything starts accepted: the agent was asked to do one thing and did
    // it, and clicking through its work to agree with your own instruction is
    // ceremony. The review is for the case where it did more than asked.
    setAccepted(
      new Set(
        comparison.flatMap((segment) => (segment.kind === 'change' ? [segment.id] : [])),
      ),
    );
  });

  const toggle = useMemoizedFn((id: string) => {
    setAccepted((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  });

  const acceptAll = useMemoizedFn(() => {
    setAccepted(
      new Set(
        segments.flatMap((segment) => (segment.kind === 'change' ? [segment.id] : [])),
      ),
    );
  });

  const preview = before === null ? '' : composeSegments(segments, accepted);
  const isPending = before !== null && preview !== before;

  const apply = useMemoizedFn(async () => {
    if (before === null || proposal === null || !isPending) {
      return;
    }
    const text = composeSegments(segments, accepted);
    await onApply(text);
    reset();
  });

  return {
    isAsking,
    note,
    segments,
    accepted,
    agent,
    preview,
    isPending,
    ask: (instruction) => {
      void ask(instruction);
    },
    toggle,
    acceptAll,
    apply: () => {
      void apply();
    },
    reset,
  };
};
