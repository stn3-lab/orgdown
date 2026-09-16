import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { queryFromSentencePrompt } from '@/ai/prompts/query-from-sentence-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import { querySuggestionFrom } from '../model/parse-query-suggestion';

/** What a translation is doing, or what came back. */
export interface QueryFromSentence {
  /** Whether the agent is being asked right now. */
  readonly isParsing: boolean;
  /**
   * The query to offer the user, or `null`.
   *
   * Offered rather than applied: the reader sees the filters their sentence
   * became, and pressing one button runs them (`ADR-0074`'s habit — a model
   * proposes, the application disposes).
   */
  readonly suggestion: string | null;
  /**
   * Whether the last answer could **not** be used, so the surface can say so
   * (`''` when nothing was asked, `'refused'` when the agent said the sentence
   * is not a search, `'unreadable'` when what it wrote is not a query this
   * application understands).
   */
  readonly problem: '' | 'refused' | 'unreadable';
  /**
   * What the agent actually wrote, when its answer could not be used.
   *
   * Shown to the reader: "we did not understand the model" is a dead end,
   * "它写的是 `todo:whatever`" is something a person can act on — and it is what
   * makes this message useful when the prompt eventually needs tightening.
   */
  readonly problemText: string;
  /** Which agent answered, so the page can say. */
  readonly agent: string | null;
  /** Asks the agent to turn one sentence into a query. */
  readonly ask: (sentence: string, today: string) => void;
  /** Drops the suggestion. */
  readonly clear: () => void;
}

/** Options for {@link useQueryFromSentence}. */
export interface QueryFromSentenceOptions {
  /** Runs a prompt through the user's own local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
}

/**
 * Turns a sentence into this application's filter syntax (`F-IA-003` AC2).
 *
 * The answer is validated before it is shown (`querySuggestionFrom`) and shown
 * before it is run: a translation the reader cannot inspect is a search they
 * cannot correct, and the whole point of writing a query in the application's
 * own grammar is that the reader can then edit it.
 *
 * @param options - How to reach the agent.
 * @returns The suggestion, and how it went.
 */
export const useQueryFromSentence = ({ run }: QueryFromSentenceOptions): QueryFromSentence => {
  const [isParsing, setIsParsing] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [problem, setProblem] = useState<'' | 'refused' | 'unreadable'>('');
  const [problemText, setProblemText] = useState('');
  const [agent, setAgent] = useState<string | null>(null);

  const ask = useMemoizedFn((sentence: string, today: string) => {
    const trimmed = sentence.trim();
    if (trimmed === '') {
      return;
    }
    setIsParsing(true);
    setProblem('');
    setSuggestion(null);
    void run(queryFromSentencePrompt.build({ sentence: trimmed, today }))
      .then((answer) => {
        if (answer === null) {
          // The bridge explains its own failures through its own error state.
          return;
        }
        setAgent(answer.agent);
        const query = querySuggestionFrom(answer.text);
        if (query === null) {
          setProblemText(answer.text.trim().slice(0, 120));
          setProblem(answer.text.trim().startsWith('无法') ? 'refused' : 'unreadable');
          return;
        }
        setSuggestion(query);
      })
      .finally(() => setIsParsing(false));
  });

  const clear = useMemoizedFn(() => {
    setSuggestion(null);
    setProblem('');
    setProblemText('');
  });

  return { isParsing, suggestion, problem, problemText, agent, ask, clear };
};
