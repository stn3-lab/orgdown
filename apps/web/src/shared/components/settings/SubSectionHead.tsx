import type { ReactNode } from 'react';

/**
 * The name of a group nested inside a settings section.
 *
 * It is smaller than {@link SectionHead} on purpose: a sub-group is a part of
 * one decision, not another chapter of the page. The shape is the same, so the
 * eye reads one grammar from the section down to the row.
 */
const SubSectionHead = ({
  title,
  note,
  icon,
}: {
  readonly title: string;
  readonly note?: ReactNode;
  readonly icon?: ReactNode;
}) => (
  <div className="mb-1">
    <h3 className="flex items-center gap-1.5 text-h3-d font-medium text-text-soft">
      {icon}
      {title}
    </h3>
    {note !== undefined && <p className="mt-1 text-label text-text-secondary">{note}</p>}
  </div>
);

export default SubSectionHead;
