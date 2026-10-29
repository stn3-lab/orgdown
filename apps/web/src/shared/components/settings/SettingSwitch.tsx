/**
 * A switch, with its state written beside it (`ADR-0279`).
 *
 * The settings page used to draw every boolean as a checkbox with the name and
 * a paragraph under it — a writing surface for a decision that has two answers.
 * A switch says "this is a state of the workspace", and the state is said in
 * words as well as drawn, so the row reads without the reader decoding a track.
 */
const SettingSwitch = ({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2 py-1.5 text-caption text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
  >
    <span
      aria-hidden="true"
      className={`relative block h-[17px] w-[30px] rounded-full border transition-colors ${
        checked ? 'border-brand-primary bg-brand-primary/20' : 'border-border-default bg-bg-subtle'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 size-[11px] rounded-full transition-transform ${
          checked ? 'translate-x-[13px] bg-brand-primary' : 'bg-text-disabled'
        }`}
      />
    </span>
    <span>{checked ? '已开启' : '已关闭'}</span>
  </button>
);

export default SettingSwitch;
