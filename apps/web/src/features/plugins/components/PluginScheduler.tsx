import { useEffect } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  usePluginOutcomeTarget,
} from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';
import { runScheduleLoop } from '../model/schedule-loop';
import { appPluginStore } from '../store/plugin-store';

/**
 * How often the application asks whether a cadence has come round.
 *
 * Five minutes is far more often than a day needs, and it costs one comparison
 * per check when nothing is due (the bridge is asked, and answers with an empty
 * list). The alternative — a timer that fires at a stored time of day — is an
 * alarm this application deliberately does not keep (`ADR-0136` §1).
 */
const CHECK_EVERY_MS = 5 * 60 * 1000;

/**
 * The scheduled plugins' clock (`ADR-0136`).
 *
 * There is no daemon: a schedule runs **while the application is open**, and the
 * checks are the moments a person could have noticed something happen — the
 * window appearing (start, or coming back from the background), and a slow
 * interval for a window left open overnight. Everything else — whose day it is,
 * whether it already had its turn — belongs to the bridge (`§3`), so this
 * component only asks.
 *
 * **Not before the workspace is known.** This component mounts with the shell,
 * and at that moment the carrier may still be the provisional one the
 * application starts with — a plugin run against it writes a file nobody will
 * see and remembers ownership of it in a carrier that is about to be thrown
 * away. The probe for `A7`'s connector found exactly that: the file landed in
 * the folder while the produced-files memory landed in memory, so the next
 * scheduled turn could not refresh the file it had just made (`ADR-0150`).
 *
 * @returns Nothing: it draws no interface.
 */
const PluginScheduler = () => {
  const outcomes = usePluginOutcomeTarget();
  const { status } = useWorkspace();
  const isReady = status !== 'resolving';

  const check = useMemoizedFn(() => {
    void runScheduleLoop({ store: appPluginStore, outcomes });
  });

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    /*
     * Coming back to the window is the moment a "every day" promise is most
     * likely to have come due: a laptop that slept through the morning is
     * exactly the case catch-up exists for (`ADR-0136` §1).
     */
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') {
        check();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check, isReady]);

  return null;
};

export default PluginScheduler;
