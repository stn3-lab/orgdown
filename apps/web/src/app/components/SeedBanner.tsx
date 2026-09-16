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
        Part of the page, not a lid on it (`docs/design-system.md` §5): the strip
        scrolls away with the page instead of sticking to the top.

        It used to be `sticky top-0 z-40` — the same rows, and a higher layer,
        as every header this application sticks (a page's own header, the task
        panel's) — so scrolling covered the task panel's close button with the
        strip's reset button. Measured with `scripts/layer-probe.mjs`.
      */}
      <div
        role="status"
        className="relative z-30 flex items-center gap-2 border-b border-border-subtle bg-brand-primary/10 px-6 py-1.5 text-label text-text-secondary"
      >
        <FlaskConical size={13} strokeWidth={1.75} aria-hidden="true" className="text-brand-primary" />
        <span>
          演示数据「{seed}」 · 改动只写进这份副本，不会碰到你的工作区
        </span>
        <button
          type="button"
          onClick={reset}
          disabled={isResetting}
          className="ml-auto shrink-0 rounded-full border border-border-default px-2 py-0.5 transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
        >
          {isResetting ? '重置中…' : '重置'}
        </button>
      </div>
    </>
  );
};

export default SeedBanner;
