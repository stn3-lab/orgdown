/** One option of a {@link ChoiceGroup}. */
export interface Choice {
  /** What is written to the workspace. */
  readonly value: string;
  /** What the option is called. */
  readonly label: string;
  /** An optional line under the name, for choices that need one. */
  readonly note?: string;
}

/**
 * A short list of answers, drawn as compact pills (`ADR-0279`).
 *
 * Not a segmented bar: a segmented control stretches to the width of its
 * container, which on a wide settings panel draws a three-metre underline for a
 * two-word choice. The pills keep their own width and sit in the row's value
 * column, where the decision is.
 */
const ChoiceGroup = ({
  label,
  options,
  value,
  onChange,
  vertical = false,
}: {
  readonly label: string;
  readonly options: readonly Choice[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Stack full-width options, for choices that carry a sentence each. */
  readonly vertical?: boolean;
}) => (
  <div
    role="group"
    aria-label={label}
    className={
      vertical ? 'flex w-full flex-col gap-1 sm:w-[260px]' : 'flex flex-wrap gap-1 sm:justify-end'
    }
  >
    {options.map((option) => {
      const chosen = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={chosen}
          onClick={() => onChange(option.value)}
          className={`rounded-control border px-2.5 py-1.5 text-left text-caption transition-colors ${
            chosen
              ? 'border-border-default bg-bg-active-pill text-text-primary'
              : 'border-border-subtle text-text-secondary hover:border-border-default hover:text-text-primary'
          }`}
        >
          <span className={chosen ? 'block font-medium' : 'block'}>{option.label}</span>
          {option.note !== undefined && (
            <span className="mt-0.5 block text-text-disabled">{option.note}</span>
          )}
        </button>
      );
    })}
  </div>
);

export default ChoiceGroup;
