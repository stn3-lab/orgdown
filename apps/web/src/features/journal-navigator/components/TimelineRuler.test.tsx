import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TimelineRuler from './TimelineRuler';
import type { RulerEntry } from '../model/timeline-ruler';

/** Two entries, three days apart, with a month boundary between them. */
const entries: readonly RulerEntry[] = [
  { id: 'b', day: '2026-09-02', time: '09:15', headline: 'Second', snippet: '' },
  { id: 'a', day: '2026-08-31', time: '08:00', headline: 'First', snippet: '' },
];

const dayLabelOf = (day: string) => day;

describe('TimelineRuler', () => {
  it('hands the wheel over the ruler to the column it belongs to', () => {
    // The ruler is drawn outside the flow, so it is no longer in the page's
    // scroll chain: the wheel over it has to be handed to the column by hand.
    const { container } = render(
      <main>
        <div data-main-scroll>
          <TimelineRuler entries={entries} dayLabelOf={dayLabelOf} />
        </div>
      </main>,
    );
    const scrollport = container.querySelector('[data-main-scroll]');
    if (scrollport === null) {
      throw new Error('the ruler belongs to a content scrollport');
    }

    fireEvent.wheel(screen.getByRole('button', { name: /2026-09-02/ }), { deltaY: 240 });

    expect(scrollport.scrollTop).toBe(240);
  });

  it('draws a graduation for every day of the span, and only the written ones as targets', () => {
    render(<TimelineRuler entries={entries} dayLabelOf={dayLabelOf} />);

    // Newest first, the way the stream reads: 09-02, 09-01, 08-31.
    const ruler = screen.getByRole('navigation', { name: '时间标尺' });
    expect(ruler.querySelectorAll('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /2026-09-02/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /2026-09-01，没有记录/ })).toBeDisabled();
  });

  it('keeps every graduation in a lane of its own, so magnification cannot resize the ruler', () => {
    render(<TimelineRuler entries={entries} dayLabelOf={dayLabelOf} />);

    const first = screen.getByRole('button', { name: /2026-09-02/ });
    const month = screen.getByRole('button', { name: /2026-09-01/ });

    expect(first.style.height).toBe('7px');
    expect(first.className).toContain('w-full');
    // A month is drawn longer than a day, and the length is the rank's, not the
    // entry's: that is what makes the scale readable at a glance.
    const day = first.firstElementChild as HTMLElement;
    const monthTick = month.firstElementChild as HTMLElement;
    expect(Number.parseFloat(day.style.width)).toBeLessThan(Number.parseFloat(monthTick.style.width));
    expect(day.style.transform).toContain('scale(');
  });

  it('colours the days something was written on, and leaves the others quiet', () => {
    render(<TimelineRuler entries={entries} dayLabelOf={dayLabelOf} />);

    const written = screen.getByRole('button', { name: /2026-09-02/ }).firstElementChild;
    const empty = screen.getByRole('button', { name: /2026-09-01/ }).firstElementChild;

    expect(written?.className).toContain('bg-accents-amber');
    expect(empty?.className).toContain('bg-text-disabled');
  });
});
