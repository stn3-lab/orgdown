/**
 * The contract between OrgDown and the programs it runs (`ADR-0003`,
 * `ADR-0192`).
 *
 * Two halves, and neither is a runtime library: what a plugin **declares**
 * ({@link PluginManifestFile} and the closed vocabularies beside it) and what
 * **crosses the pipe** ({@link PluginRequest} in, {@link PluginAnswer} out).
 * A plugin author imports the types — their build erases them — and the
 * application imports the same ones, which is what keeps the two from drifting:
 * the web application's copy of the trigger list was one word behind the host's
 * for a whole release, and nothing could have noticed.
 *
 * What this package deliberately does **not** do is run anything. A plugin is
 * the user's own program, started by the host with `node` or whatever its
 * manifest names; handing plugin authors a helper that reads stdin would tie
 * them to a build step this application does not control. The examples in this
 * repository are dependency-free on purpose, and they are the smallest complete
 * answer to "what does a plugin look like".
 */

export {
  PLUGIN_PERMISSIONS,
  PLUGIN_SCHEDULES,
  PLUGIN_TRIGGERS,
  type PluginImport,
  type PluginManifestFile,
  type PluginPermission,
  type PluginSchedule,
  type PluginTrigger,
} from './manifest.ts';

export {
  PLUGIN_PROTOCOL_VERSION,
  type PluginAnswer,
  type PluginAnswerCreate,
  type PluginAnswerKept,
  type PluginAnswerWrite,
  type PluginRequest,
  type PluginRequestActivity,
  type PluginRequestActivitySample,
  type PluginRequestAudio,
  type PluginRequestCapture,
  type PluginRequestImport,
  type PluginRequestInput,
  type PluginTriggerSource,
} from './protocol.ts';
