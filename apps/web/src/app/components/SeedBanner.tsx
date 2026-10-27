import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useCommand } from '@/features/commands';

/**
 * Registers the reset as a command, so it can also be found by name.
 *
 * Split from the banner because commands are registered with a hook and the
 * banner renders nothing when there is no dataset: a hook cannot be called
 * conditionally, but a component can be.
 *
 * @param props - The action to run.
 * @returns Nothing.
 */
const SeedResetCommand = ({ onReset }: { readonly onReset: () => void }) => {
  useCommand({
    id: 'dev.resetSeed',
    title: '重置演示数据',
    keywords: ['seed', 'demo', 'reset', '演示', '重置'],
    run: () => onReset(),
  });

  return null;
};

/**
 * Says that this workspace is a copy, and offers to put it back.
 *
 * The one thing that must never be ambiguous about a dataset session
 * (`docs/guides/dev-datasets.md`): it is not the user's workspace, and the way
 * to get the starting point back is one click. Everything else about the mode
 * is meant to look exactly like the real thing — that is what makes it useful.
 *
 * @returns The rendered banner, or nothing when no dataset is in use.
 */
const SeedBanner = () => {
  const { seed, resetSeed } = useWorkspace();
  const [isResetting, setIsResetting] = useState(false);

  if (seed === undefined || seed === null || seed === '') {
    return null;
  }

  const reset = () => {
    if (resetSeed === undefined || isResetting) {
      return;
    }
    setIsResetting(true);
    void resetSeed().finally(() => setIsResetting(false));
  };

  return (
    <>
      <SeedResetCommand onReset={reset} />
      {/*
        A corner notice, not a second toolbar row (`docs/design-system.md` §5).
        The dataset is a fact about this session, so it floats over the content
        card without changing the page's 56px topbar or its first content row.

        It used to be a full-width strip in document flow. Measured with
        `scripts/layer-probe.mjs`: that row moved every page down by 37px and
        made the rebuilt shell stop matching its prototype before the content
        even began.
      */}
      <div
        role="status"
        data-seed-banner
        className="absolute right-[22px] top-[64px] z-40 flex max-w-[calc(100%-44px)] sm:max-w-[420px] items-center gap-2 rounded-[11px] border border-white/[0.72] bg-[rgba(247,250,253,0.86)] px-3 py-1.5 text-[10px] text-text-secondary shadow-[0_8px_22px_rgba(31,55,78,0.1)] backdrop-blur-[16px] dark:border-white/[0.09] dark:bg-[rgba(15,23,34,0.88)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.3)]"
      >
        <FlaskConical size={12} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-brand-primary" />
        <span className="min-w-0 truncate">
          演示数据「{seed}」 · 改动只写进这份副本
        </span>
        <button
          type="button"
          onClick={reset}
          disabled={isResetting}
          className="ml-auto shrink-0 rounded-[7px] border border-border-default px-2 py-0.5 transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
        >
          {isResetting ? '重置中…' : '重置'}
        </button>
      </div>
    </>
  );
};

export default SeedBanner;
