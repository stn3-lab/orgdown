import { Check } from 'lucide-react';
import ChoiceButton from '@/shared/components/ui/ChoiceButton';
import type { HeadingIndent } from '@/shared/lib/settings/heading-indent';

/** The two layouts, in the order the settings offer them. */
const HEADING_INDENT_OPTIONS: readonly {
  readonly value: HeadingIndent;
  readonly label: string;
}[] = [
  { value: 'by-level', label: '按层级' },
  { value: 'flat', label: '不缩进' },
];

/** One miniature section tree, with real horizontal offsets. */
const IndentPreview = ({ mode }: { readonly mode: HeadingIndent }) => (
  <span
    aria-hidden="true"
    data-heading-indent-preview={mode}
    className="block space-y-1 rounded-[7px] bg-bg-content px-2 py-1.5"
  >
    {[
      { stars: '*', label: '一级', offset: 0 },
      { stars: '**', label: '二级', offset: 1 },
      { stars: '***', label: '正文', offset: 2 },
    ].map((row) => (
      <span
        key={row.stars}
        className="flex h-[11px] items-center gap-1 text-[8px] leading-none"
        style={{
          paddingLeft: mode === 'by-level' ? `${String(row.offset * 6)}px` : '0px',
        }}
      >
        <span className="w-4 shrink-0 text-right text-text-disabled">{row.stars}</span>
        <span className="h-[5px] w-9 rounded-full bg-text-soft/70" />
        <span className="text-text-disabled">{row.label}</span>
      </span>
    ))}
  </span>
);

/**
 * Chooses whether section hierarchy moves horizontally, with the result drawn.
 *
 * @param props - The current mode and the change handler.
 * @returns The rendered preview choice.
 */
const HeadingIndentChoice = ({
  value,
  onChange,
}: {
  readonly value: HeadingIndent;
  readonly onChange: (mode: HeadingIndent) => void;
}) => (
  <div role="group" aria-label="标题与正文缩进" className="flex gap-2">
    {HEADING_INDENT_OPTIONS.map((option) => {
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
          <IndentPreview mode={option.value} />
          <span className="mt-1.5 flex items-center justify-between gap-2 text-label">
            <span>{option.label}</span>
            {chosen && <Check size={12} strokeWidth={1.8} aria-hidden="true" />}
          </span>
        </ChoiceButton>
      );
    })}
  </div>
);

export default HeadingIndentChoice;
