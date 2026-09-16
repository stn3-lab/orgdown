import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import InsightsSection from './InsightsSection';

/** Draws the limit one kind has, so the setting can be watched arriving. */
const LimitProbe = () => <span data-testid="gaps-limit">{useInsightLimit('gaps')}</span>;

/** Writes one kind's number, the way the section itself does. */
const Setter = ({ value }: { readonly value: number }) => {
  const { settings, updateSettings } = useWorkspace();
  return (
    <button
      type="button"
      onClick={() => {
        void updateSettings({ insights: { ...settings.insights!, gaps: value } });
      }}
    >
      设成 {value}
    </button>
  );
};

/*
 * `F-IA-005` AC32: how many suggestions of each kind, and which kinds at all.
 * What matters is that the number a person picks reaches the surface that reads
 * it, and that zero is a real answer rather than a very small one.
 */
describe('the insight budget section', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers a row for every kind of suggestion', () => {
    render(
      <WorkspaceProvider>
        <InsightsSection />
      </WorkspaceProvider>,
    );

    for (const label of ['值得重温', '相关发现', '旧知识', '可能缺的一节', '还没有名字的主题']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('carries the number a person picks to the surface that reads it', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <Setter value={1} />
        <LimitProbe />
      </WorkspaceProvider>,
    );

    expect(screen.getByTestId('gaps-limit')).toHaveTextContent('8');
    await user.click(screen.getByRole('button', { name: '设成 1' }));

    expect(await screen.findByTestId('gaps-limit')).toHaveTextContent('1');
  });

  it('turns one kind off, which is a number and not an error', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <InsightsSection />
        <LimitProbe />
      </WorkspaceProvider>,
    );

    /*
     * The row for 可能缺的一节; the first 「关」 in it belongs to that row, and the
     * section is the fourth of five.
     */
    const rows = screen.getAllByRole('group');
    const gapRow = rows[3];
    expect(gapRow).toBeDefined();
    await user.click(within(gapRow as HTMLElement).getByRole('button', { name: '关' }));

    expect(await screen.findByTestId('gaps-limit')).toHaveTextContent('0');
  });
});
