import { FileText, Network, PenLine } from 'lucide-react';
import { Link } from 'react-router-dom';

/** The three readings of one note. */
export type NoteView = 'document' | 'annotations' | 'canvas';

const tabClass = (active: boolean): string =>
  `flex h-[26px] items-center gap-1.5 rounded-[7px] px-2.5 text-[9.5px] transition-colors ${
    active
      ? 'bg-panel-strong font-semibold text-text-primary shadow-card'
      : 'text-text-secondary hover:text-text-primary'
  }`;

const VIEWS = [
  { id: 'document', label: '正文', icon: PenLine },
  { id: 'annotations', label: '引用', icon: FileText },
  { id: 'canvas', label: '画布', icon: Network },
] as const satisfies readonly {
  readonly id: NoteView;
  readonly label: string;
  readonly icon: typeof PenLine;
}[];

/**
 * Switches between the body, its references and the material canvas.
 *
 * The three readings share one note address. They are links rather than local
 * buttons so a refresh, a back gesture and a shared link return to the same
 * reading.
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
    className="flex items-center rounded-[10px] border border-border-panel bg-quiet-surface p-[3px] shadow-[inset_0_1px_2px_rgba(54,78,102,0.04)]"
  >
    {VIEWS.map(({ id, label, icon: Icon }) => (
      <Link
        key={id}
        to={hrefFor(id)}
        aria-current={view === id ? 'page' : undefined}
        className={tabClass(view === id)}
      >
        <Icon size={12} strokeWidth={1.75} aria-hidden="true" />
        {label}
      </Link>
    ))}
  </div>
);

export default NoteViewSwitch;
