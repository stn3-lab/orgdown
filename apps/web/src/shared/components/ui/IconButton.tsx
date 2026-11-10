import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** The action's name for anybody who cannot see the icon. */
  readonly label: string;
  /** A 16px icon. */
  readonly children: ReactNode;
  /** Marks a toggle that is currently on. */
  readonly pressed?: boolean;
}

/**
 * A 28px square control with one icon.
 *
 * The hit target is 28px, which is the smallest the interface allows for a
 * pointer; the icon inside is 16px so it reads as one weight beside the text it
 * sits next to. The visible box appears on hover rather than existing all the
 * time — a toolbar of framed squares is a toolbar of borders.
 *
 * @param props - The accessible label, the icon and native button attributes.
 * @returns The rendered control.
 */
const IconButton = ({
  label,
  children,
  pressed,
  type = 'button',
  className = '',
  ...props
}: IconButtonProps) => (
  <button
    type={type}
    aria-label={label}
    aria-pressed={pressed}
    title={label}
    className={`grid h-7 w-7 shrink-0 place-items-center rounded-[8px] text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-35 ${className}`}
    {...props}
  >
    {children}
  </button>
);

export default IconButton;
