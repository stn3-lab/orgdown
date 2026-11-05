import { useId, type ReactNode } from 'react';

/**
 * A preference drawn as a box and its label, with a hit target a finger can find.
 *
 * The box is drawn at 14px because a 24px checkbox reads as a form control from
 * a different product. What the pointer hits is the label around it
 * (`ADR-0225`): 24px square, centred on the box, so the control meets WCAG
 * 2.2's target size without growing the mark. The same measurement is why the
 * label carries the input rather than a pseudo-element ring — a replaced
 * element such as `<input>` never hit-tests a ring of its own
 * (`scripts/hit-target-probe.mjs`).
 *
 * The words are a second label bound with `htmlFor`, so pressing them
 * still toggles the preference even though they are no longer inside the
 * input's own label.
 *
 * @param props - Component props.
 * @returns The rendered row.
 */
const CheckboxField = ({
  checked,
  onChange,
  title,
  ariaLabel,
  className = '',
}: {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly title: ReactNode;
  readonly ariaLabel?: string;
  readonly className?: string;
}) => {
  const id = useId();

  return (
    <div className={`flex items-start gap-2 text-small text-text-secondary ${className}`}>
      <label className="-ml-[5px] inline-grid size-6 shrink-0 cursor-pointer place-items-center">
        <input
          id={id}
          type="checkbox"
          aria-label={ariaLabel}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="h-3.5 w-3.5 cursor-pointer accent-brand-primary"
        />
      </label>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span>{title}</span>
      </label>
    </div>
  );
};

export default CheckboxField;
