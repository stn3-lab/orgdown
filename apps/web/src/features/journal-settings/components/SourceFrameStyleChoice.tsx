import { Check } from 'lucide-react';
import ChoiceButton from '@/shared/components/ui/ChoiceButton';
import type { SourceFrameStyle } from '@/shared/lib/settings/source-frame-style';

/** The two frame treatments, in the order the settings offer them. */
const FRAME_STYLE_OPTIONS: readonly {
  readonly value: SourceFrameStyle;
  readonly label: string;
}[] = [
  { value: 'dashed', label: '虚线' },
  { value: 'solid', label: '实线' },
];

/**
 * Chooses how an expanded source range is framed, with the result drawn.
 *
 * A line-style control without a line is an abstraction: both options show the
 * same miniature block and differ only in the edge they are choosing.
 *
 * @param props - The current style and the change handler.
 * @returns The rendered preview choice.
 */
const SourceFrameStyleChoice = ({
  value,
  onChange,
}: {
  readonly value: SourceFrameStyle;
  readonly onChange: (style: SourceFrameStyle) => void;
}) => (
  <div role="group" aria-label="展开块边框" className="flex gap-2">
    {FRAME_STYLE_OPTIONS.map((option) => {
      const chosen = option.value === value;
      return (
        <ChoiceButton
          key={option.value}
          selected={chosen}
          bounded
          aria-label={option.label}
          onClick={() => onChange(option.value)}
          className="w-[132px] rounded-[10px] p-1.5 text-left"
        >
          <span
            aria-hidden="true"
            data-source-frame-preview={option.value}
            className={`relative block h-[54px] rounded-[7px] border bg-bg-content ${
              option.value === 'dashed' ? 'border-dashed' : 'border-solid'
            } border-border-default`}
          >
            <span className="absolute left-2 top-0 -translate-y-1/2 rounded-[3px] bg-bg-content px-1 text-caption text-text-disabled">
              #+BEGIN
            </span>
            <span className="absolute inset-x-3 top-[22px] h-px bg-border-default" />
            <span className="absolute inset-x-3 top-[31px] h-px w-2/3 bg-border-default" />
          </span>
          <span className="mt-1.5 flex items-center justify-between gap-2 text-label">
            <span>{option.label}</span>
            {chosen && <Check size={12} strokeWidth={1.8} aria-hidden="true" />}
          </span>
        </ChoiceButton>
      );
    })}
  </div>
);

export default SourceFrameStyleChoice;
