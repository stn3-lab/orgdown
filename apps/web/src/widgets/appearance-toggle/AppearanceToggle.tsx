import { useCallback, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { resolveAppearance } from '@/shared/lib/settings/appearance';
import { DEFAULT_WORKSPACE_SETTINGS } from '@/shared/lib/settings/workspace-settings';

interface AppearanceToggleProps {
  /** Called after the workspace has been asked for the new appearance. */
  readonly onToggle?: (() => void) | undefined;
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
const AppearanceToggle = ({ onToggle }: AppearanceToggleProps) => {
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
      className="flex h-[31px] w-full items-center gap-[9px] rounded-[9px] px-[9px] text-[12px] text-text-secondary transition-colors hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]"
    >
      <Icon size={15} strokeWidth={1.55} aria-hidden="true" />
      <span className="flex-1 truncate text-left">外观</span>
      <span className="text-[9.5px] tabular-nums text-text-disabled">{isDark ? '深色' : '浅色'}</span>
    </button>
  );
};

export default AppearanceToggle;
