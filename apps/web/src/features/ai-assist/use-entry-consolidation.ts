import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { journalReference } from '@orgdown/orgdown-core';
import { consolidateEntriesPrompt } from '@/ai/prompts/consolidate-entries-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import type { NoteSource } from '@/shared/lib/org/note-sources';
import { consolidatedNoteOf, type ConsolidatedNote } from './model/consolidate-note';
import { extractProposedRewrite, proseOfAnswer } from './model/proposed-rewrite';

/** One entry the user picked, as the consolidation needs it. */
export interface ConsolidationCandidate {
  /** Entry identifier. */
  readonly id: string;
  /** Local day the entry was written, `YYYY-MM-DD`. */
  readonly day: string;
  /** How the entry is named in the source list: a date and a time. */
  readonly label: string;
  /** The entry's text. */
  readonly text: string;
}

/** Consolidating several entries into one note (`F-IA-007`). */
export interface EntryConsolidation {
  /** Whether a request is in flight. */
  readonly isAsking: boolean;
  /** The note the agent proposed, or `null` when there is nothing to keep. */
  readonly proposal: ConsolidatedNote | null;
  /** What the agent said around the document, for the panel to show. */
  readonly note: string | null;
  /** Which agent answered (`AC-US1-10`). */
  readonly agent: string | null;
  /** Entries that were sent, so the panel can say what the note will cite. */
  readonly sources: readonly NoteSource[];
  /** Asks the agent for a document made of these entries. */
  readonly consolidate: (candidates: readonly ConsolidationCandidate[], instruction: string) => void;
  /** Writes the proposed note. */
  readonly save: () => void;
  /** Throws the proposal away. */
  readonly discard: () => void;
}

/** Options for {@link useEntryConsolidation}. */
export interface EntryConsolidationOptions {
  /** Runs a prompt through the user's own local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
  /** Keeps the note the user accepted. */
  readonly onCreate: (note: ConsolidatedNote) => Promise<void>;
}

/**
 * Turns selected entries into one note, through the user's own agent.
 *
 * The entries are **sent**, and the sources are derived from what was sent
 * rather than from what the agent wrote: a note that cites an id it invented
 * would be a dangling reference in the graph, and the whole point of keeping
 * the sources is that the claim can be checked (`F-OE-009`).
 *
 * Consolidating never deletes: the entries stay in the journal, and the note
 * points back at them.
 *
 * @param options - Agent runner and the write that keeps the note.
 * @returns The proposal, its sources and the actions on it.
 */
export const useEntryConsolidation = ({
  run,
  onCreate,
}: EntryConsolidationOptions): EntryConsolidation => {
  const [isAsking, setIsAsking] = useState(false);
  const [proposal, setProposal] = useState<ConsolidatedNote | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  const [sources, setSources] = useState<readonly NoteSource[]>([]);

  const discard = useMemoizedFn(() => {
    setProposal(null);
    setNote(null);
    setAgent(null);
    setSources([]);
  });

  const consolidate = useMemoizedFn(
    async (candidates: readonly ConsolidationCandidate[], instruction: string) => {
      if (candidates.length === 0) {
        return;
      }

      setIsAsking(true);
      const answer = await run(
        consolidateEntriesPrompt.build({
          entries: candidates.map((candidate) => ({
            day: candidate.day,
            text: candidate.text,
          })),
          instruction,
        }),
      );
      setIsAsking(false);
      if (answer === null) {
        // The bridge explains its own failures; the panel shows no proposal.
        return;
      }

      const cited = candidates.map(
        (candidate): NoteSource => ({
          reference: journalReference(candidate.id),
          label: candidate.label,
        }),
      );
      setAgent(answer.agent);
      setSources(cited);
      setProposal(consolidatedNoteOf(answer.text, cited));
      setNote(
        extractProposedRewrite(answer.text) === null
          ? answer.text.trim()
          : proseOfAnswer(answer.text),
      );
    },
  );

  const save = useMemoizedFn(async () => {
    if (proposal === null) {
      return;
    }
    await onCreate(proposal);
    discard();
  });

  return {
    isAsking,
    proposal,
    note,
    agent,
    sources,
    consolidate: (candidates, instruction) => {
      void consolidate(candidates, instruction);
    },
    save: () => {
      void save();
    },
    discard,
  };
};
