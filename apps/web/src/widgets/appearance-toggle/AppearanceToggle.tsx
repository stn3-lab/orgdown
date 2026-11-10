import { useCallback, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { resolveAppearance } from '@/shared/lib/settings/appearance';
import { DEFAULT_WORKSPACE_SETTINGS } from '@/shared/lib/settings/workspace-settings';

interface AppearanceToggleProps {
  /** Called after the workspace has been asked for the new appearance. */
  readonly onToggle?: (() => void) | undefined;
  /**
   * How the control stands: the rail's labelled row, or the chrome's icon.
   */
  readonly variant?: 'row' | 'icon';
}

/**
 * The rail's one-click light/dark control.
 *
 * It writes the same workspace setting as the full settings dialog; `system`
 * remains available there. The control deliberately resolves the current
 * appearance instead of reading the `dark` class: on a `system` workspace the
 * class is a consequence of the device, while the setting is the source of
 * truth.
 *
 * @param props - Optional callback for the compact drawer.
 * @returns The appearance control.
 */
const AppearanceToggle = ({ onToggle, variant = 'row' }: AppearanceToggleProps) => {
  const { settings, updateSettings } = useWorkspace();
  const preference = settings.appearance ?? DEFAULT_WORKSPACE_SETTINGS.appearance;
  const subscribe = useCallback((onChange: () => void) => {
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    query?.addEventListener?.('change', onChange);
    return () => query?.removeEventListener?.('change', onChange);
  }, []);
  const prefersDark = useSyncExternalStore(
    subscribe,
    () => globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
    () => false,
  );
  const isDark = resolveAppearance(preference, prefersDark) === 'dark';
  const next = isDark ? 'light' : 'dark';
  const label = isDark ? '当前为深色，切换到浅色' : '当前为浅色，切换到深色';
  const Icon = isDark ? Sun : Moon;

  return (
    <button
      type="button"
      aria-pressed={isDark}
      aria-label={label}
      title={label}
      onClick={() => {
        void updateSettings({ appearance: next }).then(() => onToggle?.());
      }}
      className={
        variant === 'icon'
          ? 'grid size-7 place-items-center rounded-[8px] text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary'
          : 'flex h-8 w-full items-center gap-[9px] rounded-[8px] px-[9px] text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary'
      }
    >
      <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
      {variant === 'row' && (
        <>
          <span className="flex-1 truncate text-left">外观</span>
          <span className="text-caption tabular-nums text-text-disabled">
            {isDark ? '深色' : '浅色'}
          </span>
        </>
      )}
    </button>
  );
};

export default AppearanceToggle;
