import type { ButtonHTMLAttributes } from 'react';
import {
  chromeButtonClass,
  type ChromeButtonVariant,
} from './interaction';

interface ChromeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The control's size and whether it carries a text label. */
  readonly variant?: ChromeButtonVariant;
  /** Whether the control represents an active mode. */
  readonly selected?: boolean;
}

/**
 * A button in the window chrome.
 *
 * The component keeps the mutually exclusive rest and selected recipes in one
 * place, so a caller cannot accidentally layer a selected ink colour over the
 * resting one.
 *
 * @param props - Native button attributes plus the chrome variant and state.
 * @returns The rendered chrome control.
 */
const ChromeButton = ({
  variant = 'icon',
  selected = false,
  type = 'button',
  className,
  ...props
}: ChromeButtonProps) => {
  const classes = [chromeButtonClass(variant, selected), className]
    .filter((value) => value !== undefined && value !== '')
    .join(' ');

  return <button {...props} type={type} className={classes} />;
};

export default ChromeButton;
