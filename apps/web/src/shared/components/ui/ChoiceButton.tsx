import type { ButtonHTMLAttributes } from 'react';
import { quietChoiceClass } from './interaction';

interface ChoiceButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Whether this is the chosen option. */
  readonly selected: boolean;
  /** Whether the choice owns a visible border. */
  readonly bounded?: boolean;
}

/**
 * A compact choice chip or option.
 *
 * Layout stays at the call site because a filter chip and a preview card have
 * different geometry. The interaction state does not: it comes from one
 * mutually exclusive recipe pair.
 *
 * @param props - Native button attributes plus choice state.
 * @returns The rendered choice control.
 */
const ChoiceButton = ({
  selected,
  bounded = false,
  type = 'button',
  className,
  role,
  'aria-pressed': ariaPressed,
  ...props
}: ChoiceButtonProps) => {
  const classes = [quietChoiceClass(selected, bounded), className]
    .filter((value) => value !== undefined && value !== '')
    .join(' ');

  return (
    <button
      {...props}
      type={type}
      role={role}
      aria-pressed={ariaPressed ?? (role === 'tab' ? undefined : selected)}
      className={classes}
    />
  );
};

export default ChoiceButton;
