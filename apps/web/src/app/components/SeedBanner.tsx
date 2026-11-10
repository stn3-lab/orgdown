import { useState } from 'react';
import { FlaskConical, RotateCcw } from 'lucide-react';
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
 * It sits in the rail's foot rather than at the head of the page. The page's
 * first screen belongs to the work; a strip above the toolbar pushed every
 * record down and made the demo read as a debug build. The rail is where the
 * session's own facts live (who this workspace is, what is running, where
 * settings are), so the dataset is one more line there. The full sentence is
 * kept as the status line's name for anybody who needs it spelled out.
 *
 * @returns The rendered status line, or nothing when no dataset is in use.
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
        A row in the rail's foot, beside the other window-level facts.

        It used to be a strip at the head of the card. That strip was always in
        the way of the first screen — the record stream began a toolbar and a
        banner lower than it needed to — while the rail already carries the
        session's identity, its clock and its settings. Here it is still always
        on screen on the desktop, never covers a control, and costs the page
        nothing.
      */}
      <div
        role="status"
        data-seed-banner
        aria-label={`演示数据「${seed}」 · 改动只写进这份副本`}
        title={`演示数据「${seed}」 · 改动只写进这份副本`}
        className="mt-1 flex h-7 items-center gap-1.5 rounded-[8px] px-[9px] text-caption text-text-disabled"
      >
        <FlaskConical size={12} strokeWidth={1.6} aria-hidden="true" className="shrink-0 text-brand-primary" />
        <span className="min-w-0 flex-1 truncate">演示 · {seed}</span>
        <button
          type="button"
          onClick={reset}
          disabled={isResetting}
          aria-label="重置"
          title="重置演示数据"
          className="grid size-6 shrink-0 place-items-center rounded-[8px] transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-50"
        >
          <RotateCcw size={12} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
    </>
  );
};

export default SeedBanner;
