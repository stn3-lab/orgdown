import type { FetchLike } from './bridge-fetch';
import type {
  PluginPermission,
  PluginSchedule,
  PluginTrigger,
} from '@orgdown/plugin-sdk';

/**
 * The application's side of the plugin bridge (`ADR-0003`, `ADR-0065`).
 *
 * Four calls and no state: what is installed, what the user turned on, one run,
 * and one event the application says happened (`ADR-0134`). A plugin is a
 * program on this machine, so every one of them answers only the machine's own
 * windows (`ADR-0023`) — which is why a failure here is reported as a sentence
 * rather than thrown: "the bridge is not running" is the common case and it is
 * not a bug.
 */

/*
 * The three vocabularies come from the contract (`@orgdown/plugin-sdk`,
 * `ADR-0192`), not from a copy: this file's own list of triggers was a word
 * behind the host's — it had never heard of `transcribe` — and a copy that is
 * merely *probably* right is how a settings dialog comes to disagree with the
 * program it configures.
 */
export type { PluginPermission, PluginSchedule, PluginTrigger };

/** One file format a plugin reads (`ADR-0163`). */
export interface PluginImport {
  /** Lowercase letters and digits, no dot. */
  readonly extension: string;
  /** What the import dialog offers it as. */
  readonly name: string;
}

/** One installed plugin, as the bridge describes it. */
export interface PluginInfo {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly permissions: readonly PluginPermission[];
  /** Whether the user turned it on; being on is permission to be *asked*. */
  readonly enabled: boolean;
  /** How it asks to be woken; empty means "only when I press 运行". */
  readonly triggers: readonly PluginTrigger[];
  /**
   * Themes it contributes to the export (`F-DP-003` US5, `ADR-0160`).
   *
   * Carried raw, because whether a theme is renderable is the export package's
   * own question (`parseContributedThemes`): the bridge reports what the manifest
   * said, and the thing that draws a page decides what a page can be.
   */
  readonly themes?: unknown;
  /**
   * The answers the user gave this plugin (`F-DP-003` US3.4).
   *
   * A flat object of strings, numbers and booleans: what a key/value editor can
   * show, and what the host hands the plugin as `input.config`. What the keys
   * *mean* is the plugin's business — the host and this page never interpret
   * them (`ADR-0125` §5.2).
   */
  readonly config: Readonly<Record<string, PluginConfigValue>>;
  /** Where those answers live, workspace-relative, for a row to show. */
  readonly configFile: string;
  /** Why the file could not be read, when it could not. */
  readonly configError?: string;
  /** Its cadence when it declared the `schedule` trigger, or `null`. */
  readonly schedule: PluginSchedule | null;
  /**
   * When it last had its scheduled turn, as an ISO timestamp, or `null`.
   *
   * "每天自动跑" without a date is a promise nobody can check, so the settings
   * row says this.
   */
  readonly lastRun: string | null;
  /**
   * The OrgDown versions it was written for, from `engines.orgdown` (`ADR-0143`).
   *
   * `null` means it declares none, which is every plugin written before the
   * field existed.
   */
  readonly engines: string | null;
  /**
   * Whether this application may run it (`ADR-0143`).
   *
   * `false` means it is installed, readable, and **not asked**: the version it
   * was written against and the version that would run it do not meet. The row
   * shows {@link PluginInfo.incompatibleReason} rather than a switch, because a
   * switch that does nothing is worse than a sentence.
   */
  readonly compatible: boolean;
  /** Why it will not be run, when it will not (`ADR-0143`). */
  readonly incompatibleReason?: string;
  /**
   * The formats this plugin reads (`ADR-0163`).
   *
   * Absent means none, which is every plugin written before the field existed: it
   * is not a permission, and the application decides who reads a file — a format
   * it reads itself is never handed to a plugin.
   */
  readonly imports?: readonly PluginImport[];
}

/**
 * A folder in `.orgdown/plugins/` the host cannot read (`ADR-0193`).
 *
 * `PluginInfo` is what a plugin *says* — this is the opposite: something is
 * there and could not be understood, so there is no name, no permission and
 * nothing to switch. It exists because the list is where somebody who just
 * copied a folder in looks, and a name that is simply absent is not an answer.
 */
export interface UnreadablePlugin {
  /** The folder's name, which is what the user can go and look at. */
  readonly folder: string;
  /** Why it is not a plugin, in the host's own words. */
  readonly error: string;
}

/** What one listing answers: the plugins, and the folders that are not ones. */
export interface PluginListing {
  readonly plugins: readonly PluginInfo[];
  /**
   * Optional because it is a **crossing**: this host always sends it, and a page
   * that demanded it would turn an older bridge into a crash instead of a
   * shorter list.
   */
  readonly unreadable?: readonly UnreadablePlugin[];
}

/** One value a plugin can be configured with. */
export type PluginConfigValue = string | number | boolean;

/** What a run produced. */
export interface PluginRunResult {
  /** What the plugin said. */
  readonly text: string;
  /** Files it asked to change; the application applies them, not the plugin. */
  readonly writes: readonly { readonly path: string; readonly content: string }[];
  /** Journal entries it asked to append. */
  readonly captures: readonly string[];
  /**
   * New files it asked for (`ADR-0140`).
   *
   * The difference from `writes` is the difference between adding something that
   * is not there and changing something that is: the application creates these
   * directly (undoable, like any other new thing), and only *reports* a change.
   * A derivative a plugin produces — a deck, a report, a script — is this.
   */
  readonly creates: readonly { readonly path: string; readonly text: string }[];
  /**
   * What an import could not read (`ADR-0163`).
   *
   * One reason per thing, from the same closed vocabulary the application's own
   * readers report in, so the import plan counts a plugin's losses beside its
   * own. Empty for every occasion but an import, and optional because it is a
   * **crossing**: this host always sends it, and a page that assumed so would
   * treat anything else answering on that port as a crash rather than as a
   * bridge with nothing to report.
   */
  readonly kept?: readonly { readonly reason: string; readonly text: string }[];
}

/** The entry a capture trigger was woken for. */
export interface PluginCaptureEvent {
  readonly id: string;
  /** Local day it landed in, `YYYY-MM-DD`, or `''` when nobody can say. */
  readonly day: string;
  readonly content: string;
}

/** What one plugin did with an event, or why it did nothing. */
export interface PluginTriggerOutcome {
  readonly id: string;
  readonly name: string;
  /** What it produced, when it ran. */
  readonly result?: PluginRunResult;
  /** Why it did not, when it did not. */
  readonly error?: string;
}

/** The three answers a caller has to tell apart. */
export type PluginReply<T> = { readonly value: T } | { readonly error: string };

/** What the application can ask about plugins. */
export interface PluginBridge {
  /** Lists what is installed, and whether each is on. */
  readonly list: () => Promise<PluginReply<PluginListing>>;
  /** Turns one on or off, and answers with the list as it stands afterwards. */
  readonly setEnabled: (
    id: string,
    enabled: boolean,
  ) => Promise<PluginReply<PluginListing>>;
  /**
   * Writes one plugin's configuration, and answers with the list afterwards.
   *
   * The application stores what the user typed and computes nothing: a schema
   * here would be a page inventing an interface on a plugin's behalf.
   */
  readonly setConfig: (
    id: string,
    config: Readonly<Record<string, PluginConfigValue>>,
  ) => Promise<PluginReply<PluginListing>>;
  /**
   * Takes one off the list, and answers with the list afterwards.
   *
   * What goes is the **name**, not the program: the folder is the user's file
   * and deleting it is their act (`ADR-0125` §5.5). The answer says where it
   * still is, so the row can say so too.
   */
  readonly uninstall: (
    id: string,
  ) => Promise<PluginReply<PluginListing & { readonly folder: string }>>;
  /** Runs one over a workspace file, when it wants one. */
  readonly run: (id: string, path?: string) => Promise<PluginReply<PluginRunResult>>;
  /**
   * Hands one file to a plugin that reads that format (`ADR-0163`).
   *
   * The bytes are the user's own file from the import picker, which is why this
   * needs no permission: nothing is read out of the workspace. What comes back is
   * a document the application turns into a **plan** the user sees before
   * anything is written (`ADR-0075`).
   */
  readonly importFile: (
    id: string,
    name: string,
    bytes: Uint8Array,
  ) => Promise<PluginReply<PluginRunResult>>;
  /**
   * Tells the bridge that an event happened, and answers with who woke.
   *
   * The caller is what decides an event happened — the application knows a
   * capture landed because it wrote it — and applying the answers is the
   * caller's business too: nothing here writes (`ADR-0036`).
   */
  readonly triggerCapture: (
    capture: PluginCaptureEvent,
  ) => Promise<PluginReply<readonly PluginTriggerOutcome[]>>;
  /**
   * Asks the bridge whose cadence has come round, and answers with who ran.
   *
   * The application only knows it is worth asking — the bridge owns the clock
   * and the last-run markers (`ADR-0136` §3), so this returns an empty list when
   * nothing is due.
   */
  readonly checkSchedule: () => Promise<PluginReply<readonly PluginTriggerOutcome[]>>;
}

/**
 * Builds the plugin client.
 *
 * @param baseUrl - Where the bridge answers, usually the page's own origin.
 * @param fetchImpl - `fetch`, injected in tests.
 * @returns The client.
 */
/**
 * The list in an answer, or an empty one.
 *
 * The bridge always sends `plugins`, and an answer without it is a service that
 * is not this one — a test double, an older build. A settings dialog that
 * crashes because *something else* answered is worse than one that says it has
 * no plugins, and the failure is still visible as "还没有安装插件".
 *
 * @param value - Whatever came back under `plugins`.
 * @returns The plugins, when they are a list.
 */
const pluginList = (value: unknown): readonly PluginInfo[] =>
  Array.isArray(value) ? (value as readonly PluginInfo[]) : [];

/**
 * The folders the host could not read (`ADR-0193`).
 *
 * Absent, or not an array, is "nothing to say": a bridge answering the older
 * shape is a bridge with no such list, not a broken one.
 *
 * @param value - What came back under `unreadable`.
 * @returns The folders, as the host described them.
 */
const unreadableList = (value: unknown): readonly UnreadablePlugin[] =>
  Array.isArray(value) ? (value as readonly UnreadablePlugin[]) : [];

/**
 * One answer from a route that lists plugins.
 *
 * Every route that says "here is the list" says the same two things — the
 * plugins, and the folders that are not ones — because a page that replaced the
 * list after enabling a plugin would otherwise drop the second half.
 *
 * @param value - The route's body.
 * @returns The listing.
 */
const listing = (value: { readonly plugins?: unknown; readonly unreadable?: unknown }): PluginListing => ({
  plugins: pluginList(value.plugins),
  unreadable: unreadableList(value.unreadable),
});

/**
 * A byte array as base64, for a JSON body (`ADR-0163`).
 *
 * In chunks rather than with spread: `String.fromCharCode(...bytes)` takes one
 * argument per byte and a 20 MB export would be twenty million arguments — the
 * call stack gives out long before the file is done. 32 KB at a time keeps the
 * intermediate strings small enough to concatenate.
 *
 * @param bytes - The file.
 * @returns The base64 text the bridge decodes.
 */
const toBase64 = (bytes: Uint8Array): string => {
  const CHUNK = 0x8000;
  let binary = '';
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
};

export const createPluginBridge = (
  baseUrl: string,
  fetchImpl?: FetchLike,
): PluginBridge => {
  /*
   * The default is read per call rather than captured once, because the
   * application's plugin client is built at module load (`appPluginStore`) — a
   * `fetch` captured then is a `fetch` that no test and no polyfill can replace,
   * and the client would be talking to an implementation nobody chose.
   */
  const http: FetchLike = (input, init) => (fetchImpl ?? fetch)(input, init);

  /**
   * One call, with the failures the bridge can answer written where the request
   * was made.
   *
   * @param path - Route, relative to the bridge.
   * @param method - HTTP method.
   * @param body - JSON body, when there is one.
   * @returns The answer, or a sentence explaining why there is none.
   */
  const call = async <T>(
    path: string,
    method: 'GET' | 'POST',
    body?: unknown,
  ): Promise<PluginReply<T>> => {
    try {
      const response = await http(`${baseUrl}${path}`, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const text = await response.text();
      if (!response.ok) {
        let reason = text;
        try {
          const parsed = JSON.parse(text) as { readonly error?: string };
          reason = parsed.error ?? text;
        } catch {
          // A body that is not JSON is already an explanation.
        }
        return { error: reason === '' ? `插件服务答了 ${response.status}。` : reason };
      }
      return { value: JSON.parse(text) as T };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? `${error.message}（插件需要本机桥接在运行。）`
            : '插件服务没有回答。',
      };
    }
  };

  return {
    list: async () => {
      const reply = await call<{ readonly plugins?: unknown; readonly unreadable?: unknown }>(
        '/plugins',
        'GET',
      );
      return 'error' in reply ? reply : { value: listing(reply.value) };
    },
    setEnabled: async (id, enabled) => {
      const reply = await call<{ readonly plugins?: unknown; readonly unreadable?: unknown }>(
        '/plugins/enable',
        'POST',
        { id, enabled },
      );
      return 'error' in reply ? reply : { value: listing(reply.value) };
    },
    setConfig: async (id, config) => {
      const reply = await call<{ readonly plugins?: unknown; readonly unreadable?: unknown }>(
        '/plugins/config',
        'POST',
        {
          id,
          config,
        },
      );
      return 'error' in reply ? reply : { value: listing(reply.value) };
    },
    importFile: async (id, name, bytes) =>
      call<PluginRunResult>('/plugins/import', 'POST', {
        id,
        name,
        bytes: toBase64(bytes),
      }),
    uninstall: async (id) => {
      const reply = await call<{
        readonly plugins?: unknown;
        readonly unreadable?: unknown;
        readonly folder?: unknown;
      }>('/plugins/uninstall', 'POST', { id });
      return 'error' in reply
        ? reply
        : {
            value: {
              ...listing(reply.value),
              // A folder nobody named is not a folder to show: the row says
              // where the program is only when the bridge said.
              folder: typeof reply.value.folder === 'string' ? reply.value.folder : '',
            },
          };
    },
    run: async (id, path) =>
      call<PluginRunResult>('/plugins/run', 'POST', path === undefined ? { id } : { id, path }),
    triggerCapture: async (capture) => {
      const reply = await call<{ readonly results: readonly PluginTriggerOutcome[] }>(
        '/plugins/trigger',
        'POST',
        { event: 'capture', entry: capture },
      );
      return 'error' in reply ? reply : { value: reply.value.results };
    },
    checkSchedule: async () => {
      const reply = await call<{ readonly results: readonly PluginTriggerOutcome[] }>(
        '/plugins/trigger',
        'POST',
        { event: 'schedule' },
      );
      return 'error' in reply ? reply : { value: reply.value.results };
    },
  };
};
