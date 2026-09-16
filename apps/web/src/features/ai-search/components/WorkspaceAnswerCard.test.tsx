import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import type { WorkspaceAnswer } from '../hooks/use-workspace-answer';
import WorkspaceAnswerCard from './WorkspaceAnswerCard';

/** One document, named so the rows read. */
const source = (label: string): WorkspaceAnswerSource => ({
  reference: `orgdown://note/${label}`,
  label,
  day: '',
  text: `${label} 的正文`,
});

/** One turn, answered from these documents. */
const turn = (question: string, sources: readonly WorkspaceAnswerSource[]): WorkspaceAnswer => ({
  title: `问：${question}`,
  noteTitle: question,
  text: `${question} 的回答`,
  sources,
  question,
});

const renderCard = (turns: readonly WorkspaceAnswer[]) =>
  render(<WorkspaceAnswerCard turns={turns} onDismiss={vi.fn()} />);

describe('the answer card, when a question brings new material', () => {
  it('says how many documents this question brought in', () => {
    /*
     * `ADR-0177`: a follow-up that names something searches for it, and what it
     * finds leads the material. A list that grew without a word would be an
     * answer citing a document the reader never agreed to send.
     */
    renderCard([
      turn('这周读了什么？', [source('间隔重复')]),
      turn('那装修清单呢？', [source('装修清单'), source('间隔重复')]),
    ]);

    expect(screen.getByText('这一问又找了 1 篇，材料共 2 篇。')).toBeInTheDocument();
    // The material itself is listed, numbered the way the prompt numbered it.
    expect(screen.getByText(/\[1\] 装修清单/u)).toBeInTheDocument();
    expect(screen.getByText(/\[2\] 间隔重复/u)).toBeInTheDocument();
  });

  it('says nothing when the material did not change', () => {
    const material = [source('间隔重复')];
    renderCard([turn('这周读了什么？', material), turn('那第二点呢？', material)]);

    expect(screen.queryByText(/这一问又找了/u)).toBeNull();
  });

  it('says nothing about the first question of a conversation', () => {
    // Nothing came "again": the first turn is the material, not an addition.
    renderCard([turn('这周读了什么？', [source('间隔重复')])]);

    expect(screen.queryByText(/这一问又找了/u)).toBeNull();
  });
});
