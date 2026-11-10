import type { HTMLAttributes, ReactNode } from 'react';

/** The two places a page field can stand. */
export type PageFieldVariant = 'input' | 'inline';

interface PageFieldProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'> {
  /** The input and any popover that belongs to it. */
  readonly children: ReactNode;
  /** A leading glyph that labels the field without taking the focus. */
  readonly leading?: ReactNode;
  /** A trailing key hint or action. */
  readonly trailing?: ReactNode;
  /** A bounded input row, or a field drawn directly in the toolbar. */
  readonly variant?: PageFieldVariant;
  /** Layout-only additions. Interaction state belongs to this component. */
  readonly className?: string;
}

const FIELD_VARIANT_CLASS: Readonly<Record<PageFieldVariant, string>> = {
  input:
    'flex items-center gap-2.5 rounded-control border border-border-subtle bg-bg-content/60 px-3 py-2',
  inline: 'relative flex min-w-0 flex-1 items-center gap-3',
};

/**
 * The shared frame around a page's text input.
 *
 * It owns the resting material and deliberately has no focus surface: the caret
 * is the editing state. Pages may place the field differently, but they do not
 * invent a second active border or background.
 *
 * @param props - Field content, optional adornments and layout-only classes.
 * @returns The rendered field frame.
 */
const PageField = ({
  children,
  leading,
  trailing,
  variant = 'input',
  className = '',
  ...props
}: PageFieldProps) => (
  <div
    {...props}
    data-field
    data-page-field={variant}
    className={`${FIELD_VARIANT_CLASS[variant]} ${className}`}
  >
    {leading}
    {children}
    {trailing}
  </div>
);

export default PageField;
