import type { ButtonHTMLAttributes } from 'react';
import { pageActionClass, type PageActionShape } from './interaction';

interface PageActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Whether the control is a word or a square glyph. */
  readonly shape?: PageActionShape;
  /** Whether the action represents an active mode. */
  readonly selected?: boolean;
}

/**
 * A control in a system page's toolbar.
 *
 * The component owns the page-action interaction recipe. Its caller supplies
 * only layout that is specific to this toolbar, never a second hover or
 * selected treatment.
 *
 * @param props - Native button attributes plus the action's shape and state.
 * @returns The rendered page action.
 */
const PageActionButton = ({
  shape = 'label',
  selected = false,
  type = 'button',
  className = '',
  ...props
}: PageActionButtonProps) => (
  <button
    {...props}
    type={type}
    data-interaction-role="page-action"
    data-interaction-state={selected ? 'selected' : 'rest'}
    aria-pressed={props['aria-pressed'] ?? (selected || undefined)}
    className={`${pageActionClass(shape, selected)} ${className}`}
  />
);

export default PageActionButton;
