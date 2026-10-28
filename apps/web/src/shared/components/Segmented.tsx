import { useId } from 'react';

/**
 * One row of choices, where the choice is visible at a glance.
 *
 * A group with a name rather than a heading above some buttons: a screen reader
 * should hear "导出主题, 纸感" instead of an option floating free, which matters as
 * soon as two rows offer the same words. Worth sharing for the same reason: two
 * rows that look different for no reason is how a product stops looking like one
 * product.
 *
 * @param props - Component props.
 * @returns The rendered row.
 */
const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) => {
  const labelId = useId();

  return (
    <>
      <p id={labelId} className="mt-4 px-1 text-label font-medium text-text-secondary">
        {label}
      </p>
      <div
        role="group"
        aria-labelledby={labelId}
        className="mt-1 flex gap-1 rounded-control bg-quiet-surface p-1"
      >
        {options.map((option) => {
          const isActive = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(option.value)}
              className={`flex-1 rounded-control px-3 py-1.5 text-small tabular-nums transition-colors ${
                isActive
                  ? 'bg-panel-surface font-medium text-text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </>
  );
};

export default Segmented;
