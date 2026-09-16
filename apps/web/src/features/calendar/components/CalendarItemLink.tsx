import type React from 'react';
import { Link } from 'react-router-dom';
import type { CalendarItem } from '../model/calendar';

interface CalendarItemLinkProps {
  /** The item being drawn. */
  readonly item: CalendarItem;
  /** How the grid wants it drawn; the same either way. */
  readonly className?: string;
  /** The hover text: title and time. */
  readonly title?: string;
  /** Called when the link is followed, for grids whose cell is also clickable. */
  readonly onFollow?: (event: React.MouseEvent) => void;
  /** The title itself. */
  readonly children: React.ReactNode;
}

/**
 * A name on a calendar grid: a link when the item lives in a file, a line of text
 * when it does not.
 *
 * Almost everything a calendar draws is a reading of the user's own files, and
 * clicking it goes to the line that says it. An imported event is the exception
 * (`ADR-0037`): it belongs to somebody else's calendar, so there is nowhere to go
 * — and a link that went nowhere would be worse than no link at all. The
 * difference is one attribute (`CalendarItem.href`) and this is the only place it
 * is read.
 *
 * @param props - Component props.
 * @returns The rendered name.
 */
const CalendarItemLink = ({
  item,
  className,
  title,
  onFollow,
  children,
}: CalendarItemLinkProps) =>
  item.href === '' ? (
    <span className={className} title={title}>
      {children}
    </span>
  ) : (
    /*
     * A calendar line is one text line tall (18px), which is under the floor a
     * finger needs — and it **cannot wear the invisible ring** the other small
     * controls wear: `truncate` sets `overflow: hidden`, so a ring drawn around
     * it is clipped away (`ADR-0225` measured exactly that). Growing the line
     * itself is a month grid's density, which is a design decision rather than a
     * bug fix, so the control is marked as the open gap and the probe reports it
     * by name instead of passing over it.
     */
    <Link to={item.href} data-hit-target-pending className={className} title={title} onClick={onFollow}>
      {children}
    </Link>
  );

export default CalendarItemLink;
