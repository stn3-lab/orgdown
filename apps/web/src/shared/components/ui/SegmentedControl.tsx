import type { LucideIcon } from 'lucide-react';
import ChoiceButton from './ChoiceButton';

/** One choice in a compact segmented toolbar control. */
export interface SegmentedControlOption<T extends string> {
  /** The value written when this option is chosen. */
  readonly value: T;
  /** The visible label. */
  readonly label: string;
  /** An optional 14–16px mark shown before the label. */
  readonly icon?: LucideIcon;
  /** Tooltip and accessible explanation, when the label alone is terse. */
  readonly title?: string;
}

interface SegmentedControlProps<T extends string> {
  /** The group's accessible name. */
  readonly label: string;
  /** The chosen value. */
  readonly value: T;
  /** The available complete choices. */
  readonly options: readonly SegmentedControlOption<T>[];
  /** Receives the next chosen value. */
  readonly onChange: (value: T) => void;
  /** Layout-only additions, typically responsive visibility. */
  readonly className?: string;
}

/**
 * A compact row of mutually exclusive view choices.
 *
 * The control groups its options and delegates their interaction state to
 * `ChoiceButton`; pages should not hand-write selected fills for a list/board
 * or similar mode switch.
 *
 * @param props - Component props.
 * @returns The rendered segmented control.
 */
const SegmentedControl = <T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: SegmentedControlProps<T>) => (
  <div
    role="group"
    aria-label={label}
    data-page-segmented-control
    className={`flex items-center gap-0.5 rounded-control bg-bg-ui p-0.5 ${className}`}
  >
    {options.map((option) => {
      const Icon = option.icon;
      const selected = option.value === value;
      return (
        <ChoiceButton
          key={option.value}
          selected={selected}
          aria-label={option.title ?? option.label}
          title={option.title}
          onClick={() => onChange(option.value)}
          className="flex h-[26px] items-center gap-1.5 rounded-control px-2 text-label"
        >
          {Icon !== undefined && <Icon size={14} strokeWidth={1.6} aria-hidden="true" />}
          <span className={Icon === undefined ? '' : 'sr-only'}>{option.label}</span>
        </ChoiceButton>
      );
    })}
  </div>
);

export default SegmentedControl;
