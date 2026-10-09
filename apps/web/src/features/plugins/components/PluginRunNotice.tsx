import { useState } from 'react';
import { Puzzle } from 'lucide-react';
import { usePluginStore } from '../store/plugin-store';
import PluginRunAnswer from './PluginRunAnswer';

/**
 * What a plugin answered, when the user asked for it (`ADR-0134`).
 *
 * Only a run the user asked for speaks up. A capture-triggered run is the quiet
 * kind — the entry it wrote is in the timeline where entries live, and the runs
 * are listed in the settings — because a notice after every capture would be an
 * application talking over the person using it, which is the opposite of the
 * "静默" this product promises.
 *
 * The answer has nowhere else to go: a command in the palette closes the palette
 * and returns to the document, so this is the one corner where what the plugin
 * said can be read.
 *
 * @returns The notice, or nothing.
 */
const PluginRunNotice = () => {
  const { runs } = usePluginStore();
  /** The run this notice has already been dismissed for. */
  const [dismissed, setDismissed] = useState<number | null>(null);

  const latest = runs.find((run) => run.via === 'command');
  if (latest === undefined || latest.at === dismissed) {
    return null;
  }

  return (
    <aside
      aria-label="插件的结果"
      /* Its own card takes no pointer, so the page keeps its scroll (`ADR-0258`). */
      data-floating-notice
      /* Above the compact shell's bar on a narrow window, like the other corner (`ADR-0123`). */
      className="fixed bottom-16 left-4 right-4 z-40 flex max-w-md flex-col gap-1 rounded-card border border-border-default bg-bg-subtle px-3 py-2 shadow-overlay lg:right-auto lg:bottom-4"
    >
      <p className="flex items-center gap-1.5 text-label text-text-secondary">
        <Puzzle size={13} strokeWidth={1.75} aria-hidden="true" />
        {latest.name}
      </p>
      {/*
        A plugin does not write (`ADR-0036`). Entries it asked for have been
        written by the application; changes it asked for have not, and saying
        which is which is the difference between a report and a lie.
      */}
      <PluginRunAnswer run={latest} />
      <button
        type="button"
        onClick={() => {
          setDismissed(latest.at);
        }}
        className="mt-0.5 self-start rounded-control px-1.5 text-label text-text-disabled transition-colors hover:text-text-primary"
      >
        知道了
      </button>
    </aside>
  );
};

export default PluginRunNotice;
