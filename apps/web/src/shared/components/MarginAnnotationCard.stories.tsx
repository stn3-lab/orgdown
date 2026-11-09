import type { Meta, StoryObj } from '@storybook/react-vite';
import MarginAnnotationCard from './MarginAnnotationCard';

const meta = {
  title: 'Shared/MarginAnnotationCard',
  component: MarginAnnotationCard,
  decorators: [
    (Story) => (
      <div className="w-[288px] bg-bg-content p-3">
        <Story />
      </div>
    ),
  ],
  args: {
    kind: 'reference',
    title: 'A note',
    summary: 'The sentence that cites this note.',
    meta: '2026-11-05 · L12',
  },
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof MarginAnnotationCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The default compact reference summary. */
export const Reference: Story = {};

/** Document information opens in place without changing the card shell. */
export const InformationExpanded: Story = {
  args: {
    kind: 'information',
    title: 'Document information',
    summary: '#+AUTHOR: San · +3',
    meta: '4 项 · L1–8',
    expanded: true,
    onActivate: () => undefined,
    onToggle: () => undefined,
    children: (
      <div className="font-mono text-caption leading-5 text-text-secondary">
        <p>#+TITLE: Reading notes</p>
        <p>#+AUTHOR: San</p>
        <p>#+LANGUAGE: zh-CN</p>
      </div>
    ),
  },
};

/** Comments use the same shell and differ only by their quiet marker. */
export const Comment: Story = {
  args: {
    kind: 'comment',
    title: 'Clarify this example',
    summary: 'The second sentence can stand on its own.',
    meta: '未解决',
  },
};

/** A stale reference stays readable but no longer claims to lead anywhere. */
export const StaleReference: Story = {
  args: {
    disabled: true,
    meta: '按上次保存',
    onActivate: () => undefined,
  },
};
