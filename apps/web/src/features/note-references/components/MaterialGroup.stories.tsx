import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import MaterialGroup from './MaterialGroup';

const materials: readonly BacklinkSource[] = [
  {
    kind: 'note',
    id: 'spaced-repetition',
    label: '间隔重复',
    day: '',
    line: 10,
    context: '把下一次复习写进日程，而不是等记忆消退以后再重新学习。',
  },
  {
    kind: 'journal',
    id: 'weekly-review',
    label: '周回顾',
    day: '2026-09-14',
    line: 11,
    context: '一周结束后回看真正发生的事，再决定下周保留什么。',
  },
];

const meta = {
  title: 'Features/Note references/MaterialGroup',
  component: MaterialGroup,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="w-[320px] p-6">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  args: {
    paragraph: 3,
    line: 9,
    items: materials,
    firstOrdinal: 1,
    onReveal: () => undefined,
  },
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof MaterialGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The paragraph is present, but the caret is somewhere else. */
export const Resting: Story = {};

/** The caret paragraph owns the mark and the material beside it. */
export const LiveLine: Story = {
  args: {
    active: true,
  },
};

/** The desktop margin uses the cards and connector, without a second panel. */
export const Rail: Story = {
  args: {
    active: true,
    showParagraphLabel: false,
  },
};

/** The index still describes the saved file, so its line cannot be trusted. */
export const SavedVersion: Story = {
  args: {
    stale: true,
  },
};

/** A material whose label already carries the whole sentence needs no quote. */
export const WithoutQuotes: Story = {
  args: {
    items: [materials[0]!, materials[1]!].map((item) => ({
      ...item,
      context: item.label,
    })),
  },
};
