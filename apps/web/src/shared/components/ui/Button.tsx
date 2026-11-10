import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** The four weights a button may carry in this interface. */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** How loud the action is. A view carries at most one `primary`. */
  readonly variant?: ButtonVariant;
  /** 28px beside a field, 32px at the foot of a dialog. */
  readonly size?: 'sm' | 'md';
  /** The label. */
  readonly children: ReactNode;
}

/**
 * Tailwind scans source text, so every variant stays a complete literal here
 * rather than being assembled from fragments at the call site.
 */
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-primary text-on-accent hover:opacity-90 disabled:opacity-40',
  secondary:
    'border border-border-subtle bg-bg-content text-text-primary hover:bg-bg-ui-hover disabled:opacity-40',
  quiet:
    'text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-40',
  danger:
    'border border-functional-error/30 text-functional-error hover:bg-functional-error/10 disabled:opacity-40',
};

const SIZE_CLASS = {
  sm: 'h-7 px-2.5 text-label',
  md: 'h-8 px-4 text-ui',
} as const;

/**
 * One button, four weights, two heights.
 *
 * The interface has one accent, so a primary action is the only filled control
 * on a view; everything else is a hairline or a quiet row. Sizes are 28px
 * beside a field and 32px at the foot of a dialog — the same two heights the
 * rest of the shell uses for its controls.
 *
 * @param props - Variant, size and the native button's own attributes.
 * @returns The rendered button.
 */
const Button = ({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) => (
  <button
    type={type}
    className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[8px] font-medium transition-colors ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`}
    {...props}
  >
    {children}
  </button>
);

export default Button;
