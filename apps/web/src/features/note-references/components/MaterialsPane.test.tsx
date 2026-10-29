import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import type { OutlineEntry } from '@/features/note-outline/model/outline';
import MaterialsPane from './MaterialsPane';

/** One material the note points at, written on the given line. */
const reference = (id: string, line: number | null): BacklinkSource => ({
  kind: 'note',
  id,
  label: id,
  day: '',
  line,
  context: '',
});

const sections: readonly OutlineEntry[] = [
  { anchor: '方法', title: '方法', level: 1, line: 5 },
  { anchor: '结论', title: '结论', level: 1, line: 12 },
];

const renderPane = (references: readonly BacklinkSource[]) =>
  render(
    <MemoryRouter>
      <MaterialsPane references={references} sections={sections} />
    </MemoryRouter>,
  );

describe('MaterialsPane', () => {
  it('groups the materials by the section the link is written in, in reading order', () => {
    /*
     * The pane answers "what does this part of the text lean on" (`ADR-0285`),
     * so the groups follow the document, not the order the index happened to
     * report them in.
     */
    renderPane([
      reference('结论里的', 14),
      reference('开头就引的', 2),
      reference('方法里的', 7),
    ]);

    const pane = screen.getByRole('complementary', { name: '段落旁' });
    expect(within(pane).getByText('这篇文稿引用 3 份材料')).toBeInTheDocument();
    expect(within(pane).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      '开头',
      '方法',
      '结论',
    ]);
    const method = within(pane).getByRole('heading', { name: '方法' }).closest('section');
    expect(method?.textContent).toContain('方法里的');
    expect(method?.textContent).not.toContain('结论里的');
  });

  it('keeps a material whose line is gone apart from the sections', () => {
    // A document edited since the index was built can point at a line that is
    // no longer there; saying so is honest, guessing a section is not.
    renderPane([reference('位置丢了的', null)]);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('位置未知');
  });

  it('draws nothing when the note points at nothing', () => {
    const { container } = renderPane([]);
    expect(container.querySelector('[aria-label="段落旁"]')).toBeNull();
  });
});
