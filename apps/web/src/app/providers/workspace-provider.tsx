import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { withSnapshots } from '@/shared/lib/workspace/snapshot-storage';
import { withAdoptedNotes } from '@/shared/lib/workspace/adopted-notes';
import { withOwnWrites } from '@/shared/lib/workspace/own-writes';
import {
  createDirectoryStorage,
  createIndexedDbStorage,
  createMemoryStorage,
  createShellStorage,
  hasWritePermission,
  isDirectoryStorageSupported,
  isIndexedDbAvailable,
  isShellStorageAvailable,
  pickWorkspaceDirectory,
  shellWorkspace,
  type StoragePort,
} from '@/shared/lib/storage';
import {
  readStoredDirectoryHandle,
  storeDirectoryHandle,
} from '@/shared/lib/storage/workspace-handle-store';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  readWorkspaceSettings,
  writeWorkspaceSettings,
  type WorkspaceSettings,
} from '@/shared/lib/settings/workspace-settings';
import {
  applyAppearance,
  cacheAppearancePreference,
  resolveAppearance,
} from '@/shared/lib/settings/appearance';
import {
  applyInterfaceTheme,
  cacheInterfaceTheme,
  DEFAULT_INTERFACE_THEME,
} from '@/shared/theme/interface-theme';
import { syncNativeAppearance } from '@/shared/theme/native-appearance';
import { applyReadingWidth } from '@/shared/lib/settings/presentation';
import { applyTextSize } from '@/shared/lib/settings/presentation';
import { applySourceFrameStyle } from '@/shared/lib/settings/presentation';
import { applyHeadingIndent } from '@/shared/lib/settings/presentation';
import { clientEnv } from '@/shared/config/env';
import { seedWorkspace } from '@/dev/workspace-seed/seed';
import { markWorkspaceChanged } from './use-workspace-repositories';
import { WorkspaceContext, type Workspace, type WorkspaceStatus } from './workspace-context';
import { useExternalChangeWatch } from './use-external-change-watch';

/**
 * A carrier as the window uses it.
 *
 * Three promises sit around the raw port rather than inside it: documents have
 * a past (`withSnapshots`), a workspace kept in another program is read where
 * its files already are (`withAdoptedNotes`, `ADR-0293`), and the outside-change
 * watch can tell this window's writes from anybody else's (`withOwnWrites`,
 * `ADR-0294`). All three are decisions about the workspace, not about a
 * carrier, which is why they are applied here once instead of in each of the
 * five places a carrier can be chosen.
 *
 * The write counter is outermost, over the whole stack, so that every way a
 * save can reach the carrier — a note, an entry, a settings field, a delete —
 * is counted at the one seam they share.
 *
 * @param inner - The carrier itself.
 * @returns The carrier the application is allowed to see.
 */
const carrierOf = (inner: StoragePort): StoragePort =>
  withOwnWrites(withSnapshots(withAdoptedNotes(inner)));

/**
 * Resolves the workspace carrier and exposes it to the tree.
 *
 * Resolution order follows ADR-0002: prefer a directory the user granted in a
 * previous session, fall back to browser storage as a cache, and use memory only
 * when nothing else exists. The initial value is memory so the first paint never
 * waits on asynchronous storage probing.
 *
 * @param props - Component props.
 * @returns The provider element.
 */
export const WorkspaceProvider = ({ children }: { readonly children: ReactNode }) => {
  const [storage, setStorage] = useState<StoragePort>(() =>
    // The first carrier is wrapped like every other one: a document edited
    // before the real workspace is resolved still gets a version (`F-OE-012`).
    carrierOf(createMemoryStorage()),
  );
  const [status, setStatus] = useState<WorkspaceStatus>('resolving');
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_WORKSPACE_SETTINGS);
  /**
   * The development dataset this session is a copy of, if any.
   *
   * Read once, and only in a dev build: a production bundle must not be able to
   * open somebody's workspace as a demo (`docs/guides/dev-datasets.md`).
   */
  const [seed, setSeed] = useState<string | null>(null);
  const seedName = import.meta.env.DEV ? clientEnv.workspaceSeed : '';
  const settingsRef = useRef(settings);
  /** The carrier currently rendered, used to ignore writes from a replaced one. */
  const activeStorageRef = useRef(storage);
  activeStorageRef.current = storage;
  /**
   * Settings are local state first and persisted second.
   *
   * A switch in the window should not wait for a file round-trip, and a failed
   * write must not fold the interface back to its previous shape. The counter
   * also prevents a slow initial read from replacing edits the user made while
   * it was in flight.
   */
  const settingsRevisionRef = useRef(0);
  /** One writer at a time, so concurrent patches cannot overwrite each other. */
  const settingsWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  /**
   * The carrier whose configuration has been read.
   *
   * Settings live beside the content (`ADR-0002`) and are read asynchronously,
   * so a carrier being chosen is not the same moment as the workspace being
   * readable. Keeping `status` at `resolving` until both halves are in is what
   * makes that field mean "the workspace is readable" — and it is the field a
   * consumer has to be able to trust, because the alternative is a window that
   * draws the *defaults* and then writes them back over the file's own list.
   */
  const [settingsOf, setSettingsOf] = useState<StoragePort | null>(null);

  /*
   * Plain text is written by other programs too, and this is where the app
   * notices (`F-DP-005`): the carrier that can be changed from outside reports
   * a fingerprint, and the watcher turns a difference into the same change
   * counter an in-app write would have moved.
   */
  useExternalChangeWatch(storage);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Settings live with the content, so they are re-read whenever the carrier
  // changes — including after the user connects a directory.
  useEffect(() => {
    let cancelled = false;
    const revisionAtRead = settingsRevisionRef.current;
    setSettingsOf(null);
    settingsWriteQueueRef.current = Promise.resolve();
    /*
     * A carrier that cannot be read has no settings, which is the defaults: the
     * alternative is a workspace that never becomes readable because one read
     * failed.
     */
    void readWorkspaceSettings(storage)
      .catch(() => DEFAULT_WORKSPACE_SETTINGS)
      .then((loaded) => {
        if (!cancelled && activeStorageRef.current === storage) {
          if (settingsRevisionRef.current === revisionAtRead) {
            settingsRef.current = loaded;
            setSettings(loaded);
          }
          setSettingsOf(storage);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  /*
   * Appearance is applied here rather than in a component of its own so that it
   * is correct on every route: the setting lives in the workspace, and the
   * resolution depends on the device, which is listening below.
   */
  useEffect(() => {
    const preference = settings.appearance ?? DEFAULT_WORKSPACE_SETTINGS.appearance;
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');

    const apply = () => {
      applyAppearance(document.documentElement, resolveAppearance(preference, query?.matches ?? false));
    };
    apply();
    cacheAppearancePreference(preference);
    syncNativeAppearance(preference);

    // A system preference can change while the app is open; 'system' means now,
    // not the value it had at launch.
    if (preference !== 'system' || query === undefined) {
      return;
    }
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [settings.appearance]);

  /*
   * The visual language is a second axis: selecting a theme does not decide
   * light or dark, and changing appearance does not replace the theme.
   */
  useEffect(() => {
    const theme = settings.interfaceTheme ?? DEFAULT_INTERFACE_THEME;
    applyInterfaceTheme(document.documentElement, theme);
    cacheInterfaceTheme(theme);
  }, [settings.interfaceTheme]);

  /*
   * The document's own type, applied in the same place and for the same reason:
   * the settings live in the workspace and belong to every route, so no surface
   * has to subscribe in order to be the right size (`ADR-0059`).
   */
  useEffect(() => {
    applyReadingWidth(
      document.documentElement,
      settings.readingWidth ?? DEFAULT_WORKSPACE_SETTINGS.readingWidth,
    );
    applyTextSize(document.documentElement, settings.textSize ?? DEFAULT_WORKSPACE_SETTINGS.textSize);
  }, [settings.readingWidth, settings.textSize]);

  /*
   * The source frame belongs to the writing surface, not to one editor mount.
   * A document dataset reaches every CodeMirror instance, including journal
   * entries and editors opened while the preference changes.
   */
  useEffect(() => {
    applySourceFrameStyle(
      document.documentElement,
      settings.sourceFrameStyle ?? DEFAULT_WORKSPACE_SETTINGS.sourceFrameStyle,
    );
  }, [settings.sourceFrameStyle]);

  /*
   * The indentation step is inherited by every CodeMirror line, so a preference
   * change reaches the note, journal entries and template editors in place.
   */
  useEffect(() => {
    applyHeadingIndent(
      document.documentElement,
      settings.headingIndent ?? DEFAULT_WORKSPACE_SETTINGS.headingIndent,
    );
  }, [settings.headingIndent]);

  useEffect(() => {
    let cancelled = false;

    const resolve = async () => {
      /*
       * A dataset wins over everything else, including a granted folder: its
       * whole purpose is to be pokeable, and the workspace the user actually has
       * must not be the thing that gets poked.
       *
       * `import.meta.env.DEV` is a build-time literal, so in a production build
       * this whole branch — the dynamic import included — is removed before
       * Rollup resolves it. That is what keeps `test-fixtures` (and its `node:fs`
       * reader, which no bundle can run) out of `dist`.
       */
      if (import.meta.env.DEV && seedName !== '') {
        const { datasetFor } = await import('@/dev/workspace-seed/dataset');
        const dataset = datasetFor(seedName);
        const bare = isIndexedDbAvailable()
          ? createIndexedDbStorage(`orgdown-workspace-${seedName}`)
          : createMemoryStorage();
        const carrier = carrierOf(bare);
        await seedWorkspace(carrier, dataset);

        if (!cancelled) {
          setStorage(carrier);
          setSeed(dataset.name);
          setStatus(carrier.kind === 'indexeddb' ? 'indexeddb' : 'memory');
        }
        return;
      }

      /*
       * The desktop shell first, when it is there: it has already asked the user
       * for a folder, the service beside it is reading the same one, and the two
       * halves of the product agreeing is the whole point of the shell owning the
       * choice (`ADR-0039`). A shell with nothing chosen falls through to the
       * carriers below, so the window still opens on something.
       */
      const shell = shellWorkspace();
      if (shell !== null) {
        const opened = await shell.read();
        if (opened !== null) {
          if (!cancelled) {
            setStorage(carrierOf(createShellStorage(shell, opened)));
            setStatus('directory');
          }
          return;
        }
      }

      if (isDirectoryStorageSupported()) {
        const handle = await readStoredDirectoryHandle();
        if (handle !== null && (await hasWritePermission(handle))) {
          if (!cancelled) {
            setStorage(carrierOf(createDirectoryStorage(handle)));
            setStatus('directory');
          }
          return;
        }
      }

      if (!cancelled) {
        if (isIndexedDbAvailable()) {
          setStorage(carrierOf(createIndexedDbStorage()));
          setStatus('indexeddb');
        } else {
          setStatus('memory');
        }
      }
    };

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [seedName]);

  const connectDirectory = useCallback(async () => {
    /*
     * One button, two shapes. In the shell the folder is chosen by the shell —
     * the only half that can hand the same path to the service — and in a browser
     * it is the File System Access picker, whose handle never leaves the page.
     */
    const shell = shellWorkspace();
    if (shell !== null) {
      const chosen = await shell.choose();
      if (chosen === null) {
        return false;
      }
      setStorage(carrierOf(createShellStorage(shell, chosen)));
      setStatus('directory');
      return true;
    }

    const handle = await pickWorkspaceDirectory();
    if (handle === null) {
      return false;
    }
    await storeDirectoryHandle(handle);
    setStorage(carrierOf(createDirectoryStorage(handle)));
    setStatus('directory');
    return true;
  }, []);

  /**
   * Puts the dataset back.
   *
   * The only path that discards anything in a seeded session, and it is always
   * the user asking: a reset that happened on its own would throw away the work
   * of poking at the demo.
   */
  const resetSeed = useCallback(async () => {
    /*
     * The `DEV` test comes first for the same reason it does in `resolve`: the
     * dynamic import below is the only other reference to the dataset, and a
     * production build has to drop this branch entirely rather than ship a chunk
     * nobody can reach (`docs/guides/dev-datasets.md`).
     */
    if (!import.meta.env.DEV || seed === null) {
      return;
    }
    const { datasetFor } = await import('@/dev/workspace-seed/dataset');
    await seedWorkspace(storage, datasetFor(seed), { force: true });
    // Every view reads the workspace through this counter.
    markWorkspaceChanged(storage);
  }, [seed, storage]);

  const updateSettings = useCallback(
    async (patch: Partial<WorkspaceSettings>) => {
      const carrier = storage;
      if (activeStorageRef.current !== carrier) {
        return;
      }

      const next = { ...settingsRef.current, ...patch };
      settingsRevisionRef.current += 1;
      settingsRef.current = next;
      setSettings(next);

      /*
       * Merge every patch against the latest local snapshot, then persist the
       * snapshots in order. Parallel writes used to race on one settings file,
       * and a slower patch could overwrite a newer one.
       */
      const write = settingsWriteQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (activeStorageRef.current === carrier) {
            await writeWorkspaceSettings(carrier, next);
          }
        });
      settingsWriteQueueRef.current = write.catch(() => undefined);

      try {
        await write;
      } catch (error) {
        /*
         * The local choice remains usable. Most callers intentionally do not
         * await a preference write, so rejecting here would surface as an
         * unhandled rejection without giving the user a way to recover.
         */
        if (activeStorageRef.current === carrier) {
          console.warn('OrgDown: workspace settings could not be persisted.', error);
        }
      }
    },
    [storage],
  );

  const value = useMemo<Workspace>(
    () => ({
      storage,
      /*
       * `resolving` until the configuration is in as well as the carrier: a
       * consumer that acted on the status alone used to be acting on defaults.
       */
      status: status !== 'resolving' && settingsOf === storage ? status : 'resolving',
      isSovereign: storage.isSovereign,
      // The shell can always be asked for a folder; a browser only when it has
      // the File System Access API.
      canConnectDirectory: isShellStorageAvailable() || isDirectoryStorageSupported(),
      settings,
      connectDirectory,
      updateSettings,
      seed,
      resetSeed,
    }),
    [storage, status, settingsOf, settings, connectDirectory, updateSettings, seed, resetSeed],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};
