import { Network, PenLine } from 'lucide-react';
import { Link } from 'react-router-dom';

/** The two readings of one note (`ADR-0290`). */
export type NoteView = 'document' | 'canvas';

const tabClass = (active: boolean): string =>
  `flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-caption transition-colors ${
    active
      ? 'bg-panel-strong font-semibold text-text-primary shadow-card'
      : 'text-text-secondary hover:text-text-primary'
  }`;

const VIEWS = [
  { id: 'document', label: '正文', icon: PenLine },
  { id: 'canvas', label: '画布', icon: Network },
] as const satisfies readonly {
  readonly id: NoteView;
  readonly label: string;
  readonly icon: typeof PenLine;
}[];

/**
 * Switches between the body and the material canvas.
 *
 * References are not a third reading: they stand beside the body, on the line
 * that quotes them (`ADR-0290`). The two readings that remain share one note
 * address; they are links rather than local buttons so a refresh, a back
 * gesture and a shared link return to the same reading.
 */
const NoteViewSwitch = ({
  view,
  hrefFor,
}: {
  readonly view: NoteView;
  readonly hrefFor: (view: NoteView) => string;
}) => (
  <div
    role="group"
    aria-label="文稿视图"
    className="flex items-center rounded-[8px] border border-border-panel bg-quiet-surface p-[3px]"
  >
    {VIEWS.map(({ id, label, icon: Icon }) => (
      <Link
        key={id}
        to={hrefFor(id)}
        aria-current={view === id ? 'page' : undefined}
        className={tabClass(view === id)}
      >
        <Icon size={12} strokeWidth={1.6} aria-hidden="true" />
        {label}
      </Link>
    ))}
  </div>
);

export default NoteViewSwitch;
