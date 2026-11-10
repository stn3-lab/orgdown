import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { FileText, List, Search } from 'lucide-react';
import {
  chromeButtonClass,
  navRowClass,
  outlineRowClass,
  PICKABLE_CARD_CLASS,
  quietChoiceClass,
} from './interaction';
import { WORK_CARD_CLASS } from './surface';

type PreviewState = 'rest' | 'hover' | 'selected' | 'disabled';

interface StateCardProps {
  readonly label: string;
  readonly state: PreviewState;
  readonly className: string;
  readonly children: ReactNode;
}

const StateCard = ({ label, state, className, children }: StateCardProps) => (
  <div className="min-w-0">
    <p className="mb-2 text-label font-medium text-text-secondary">{label}</p>
    <div
      data-interaction-role="story-state"
      data-interaction-state={state}
      className={`flex min-h-20 items-center justify-center rounded-panel border border-border-subtle bg-bg-base p-4 ${className}`}
    >
      {children}
    </div>
  </div>
);

const StateRow = ({
  title,
  states,
}: {
  readonly title: string;
  readonly states: readonly StateCardProps[];
}) => (
  <section className="mb-8">
    <h2 className="mb-3 font-content-serif text-h2-d font-medium text-text-primary">{title}</h2>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {states.map((state) => (
        <StateCard key={`${title}-${state.label}`} {...state} />
      ))}
    </div>
  </section>
);

const InteractionStates = () => (
  <div className="min-h-screen bg-bg-base p-8 text-text-primary">
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 border-b border-border-subtle pb-5">
        <p className="text-label font-medium tracking-[0.08em] text-text-disabled">MIST</p>
        <h1 className="mt-1 font-content-serif text-section font-medium">Interaction states</h1>
      </header>

      <StateRow
        title="Chrome"
        states={[
          {
            label: 'Rest',
            state: 'rest',
            className: '',
            children: (
              <button type="button" aria-label="Search" className={chromeButtonClass('icon')}>
                <Search size={16} aria-hidden="true" />
              </button>
            ),
          },
          {
            label: 'Hover',
            state: 'hover',
            className: '',
            children: (
              <button
                type="button"
                aria-label="Search"
                className={chromeButtonClass('icon')}
              >
                <Search size={16} aria-hidden="true" />
              </button>
            ),
          },
          {
            label: 'Selected toggle',
            state: 'selected',
            className: '',
            children: (
              <button
                type="button"
                aria-label="Search"
                aria-pressed
                className={chromeButtonClass('icon', true)}
              >
                <Search size={16} aria-hidden="true" />
              </button>
            ),
          },
          {
            label: 'Disabled',
            state: 'disabled',
            className: '',
            children: (
              <button
                type="button"
                aria-label="Search"
                disabled
                className={chromeButtonClass('icon')}
              >
                <Search size={16} aria-hidden="true" />
              </button>
            ),
          },
        ]}
      />

      <StateRow
        title="Sidebar navigation"
        states={[
          {
            label: 'Rest',
            state: 'rest',
            className: '',
            children: (
              <button type="button" className={`${navRowClass('rest')} w-full`}>
                <List size={14} aria-hidden="true" />
                <span>随记</span>
              </button>
            ),
          },
          {
            label: 'Hover',
            state: 'hover',
            className: '',
            children: (
              <button
                type="button"
                className={`${navRowClass('rest')} w-full`}
              >
                <List size={14} aria-hidden="true" />
                <span>随记</span>
              </button>
            ),
          },
          {
            label: 'Selected',
            state: 'selected',
            className: '',
            children: (
              <button
                type="button"
                aria-current="page"
                className={`${navRowClass('selected')} w-full`}
              >
                <List size={14} aria-hidden="true" />
                <span>随记</span>
              </button>
            ),
          },
          {
            label: 'Parent of selection',
            state: 'selected',
            className: '',
            children: (
              <button
                type="button"
                className={`${navRowClass('soft-selected')} w-full`}
              >
                <FileText size={14} aria-hidden="true" />
                <span>文稿</span>
              </button>
            ),
          },
        ]}
      />

      <StateRow
        title="Outline"
        states={[
          {
            label: 'Rest',
            state: 'rest',
            className: '',
            children: (
              <button type="button" className={`${outlineRowClass('rest')} w-full`}>
                <span className="truncate">Summary</span>
              </button>
            ),
          },
          {
            label: 'Hover',
            state: 'hover',
            className: '',
            children: (
              <button
                type="button"
                className={`${outlineRowClass('rest')} w-full`}
              >
                <span className="truncate">Summary</span>
              </button>
            ),
          },
          {
            label: 'Current location',
            state: 'selected',
            className: '',
            children: (
              <button
                type="button"
                aria-current="location"
                className={`${outlineRowClass('selected')} w-full`}
              >
                <span className="truncate">Summary</span>
              </button>
            ),
          },
          {
            label: 'Nested',
            state: 'rest',
            className: '',
            children: (
              <button type="button" className={`${outlineRowClass('rest')} w-full pl-8`}>
                <span className="truncate">Detail</span>
              </button>
            ),
          },
        ]}
      />

      <StateRow
        title="Bounded choice"
        states={[
          {
            label: 'Rest',
            state: 'rest',
            className: 'bg-bg-content',
            children: (
              <button
                type="button"
                className={`${quietChoiceClass(false, true)} rounded-control px-3 py-1.5`}
              >
                按层级
              </button>
            ),
          },
          {
            label: 'Hover',
            state: 'hover',
            className: 'bg-bg-content',
            children: (
              <button
                type="button"
                className={`${quietChoiceClass(false, true)} rounded-control px-3 py-1.5`}
              >
                按层级
              </button>
            ),
          },
          {
            label: 'Selected',
            state: 'selected',
            className: 'bg-bg-content',
            children: (
              <button
                type="button"
                aria-pressed
                className={`${quietChoiceClass(true, true)} rounded-control px-3 py-1.5`}
              >
                按层级
              </button>
            ),
          },
        ]}
      />

      <StateRow
        title="Cards"
        states={[
          {
            label: 'Note card',
            state: 'rest',
            className: '',
            children: (
              <div className={`${PICKABLE_CARD_CLASS} w-full p-3`}>
                <p className="font-content-serif text-h2-d">间隔重复</p>
                <p className="mt-1 text-label text-text-secondary">一本读了一半的书</p>
              </div>
            ),
          },
          {
            label: 'Note card hover',
            state: 'hover',
            className: '',
            children: (
              <div className={`${PICKABLE_CARD_CLASS} w-full p-3`}>
                <p className="font-content-serif text-h2-d">间隔重复</p>
                <p className="mt-1 text-label text-text-secondary">一本读了一半的书</p>
              </div>
            ),
          },
          {
            label: 'Work card',
            state: 'rest',
            className: '',
            children: (
              <div className={`${WORK_CARD_CLASS} min-h-24 w-full p-4`}>
                <p className="text-small text-text-secondary">The one working surface</p>
              </div>
            ),
          },
        ]}
      />
    </div>
  </div>
);

const meta = {
  title: 'Design system/Interaction states',
  component: InteractionStates,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof InteractionStates>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Every role together, so drift between neighbouring states is visible. */
export const Matrix: Story = {};
