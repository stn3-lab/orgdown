import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parsePluginManifest,
  PLUGIN_PERMISSIONS,
  PLUGIN_SCHEDULES,
  PLUGIN_TRIGGERS,
} from './manifest.ts';

/** A manifest as a plugin author would write one. */
const manifest = (overrides: Record<string, unknown> = {}): string =>
  JSON.stringify({
    manifestVersion: 1,
    id: 'orgdown-srs',
    name: '间隔重复',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    ...overrides,
  });

test('a manifest is read, with what it declares', () => {
  assert.deepEqual(parsePluginManifest(manifest()), {
    id: 'orgdown-srs',
    name: '间隔重复',
    version: '1.0.0',
    description: '',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: [],
    schedule: null,
    // No requirement is no requirement: a plugin that says nothing about
    // versions is the shape every plugin had before `ADR-0143`.
    engines: null,
  });
});

test('a manifest says what wakes it, and a word we do not know is a refusal', () => {
  /*
   * Absent means "nothing but being run by hand", which is what every plugin was
   * before this existed (`ADR-0134`) — so an older manifest keeps working and
   * gains no behaviour.
   */
  assert.deepEqual(parsePluginManifest(manifest())?.triggers, []);
  assert.deepEqual(parsePluginManifest(manifest({ triggers: ['capture', 'command'] }))?.triggers, [
    'capture',
    'command',
  ]);
  // A trigger written against a host with more than we have is a refusal, by the
  // same rule as an unknown permission.
  // `schedule` without a cadence is the same kind of half: see below.
  assert.equal(parsePluginManifest(manifest({ triggers: ['schedule'] })), null);
  assert.equal(parsePluginManifest(manifest({ triggers: ['nonsense'] })), null);
  assert.deepEqual([...PLUGIN_TRIGGERS], ['capture', 'command', 'schedule', 'transcribe']);
});

test('asking to transcribe without asking to read is a contradiction', () => {
  /*
   * The transcriber port has the same rule a capture has (`ADR-0185`): the host points the
   * plugin at one of the user's files, so a manifest that asks to transcribe
   * without declaring `workspace:read` is asking for a path it said it has no
   * business with.
   */
  assert.equal(parsePluginManifest(manifest({ triggers: ['transcribe'], permissions: [] })), null);
  assert.deepEqual(
    parsePluginManifest(manifest({ triggers: ['transcribe'], permissions: ['workspace:read'] }))
      ?.triggers,
    ['transcribe'],
  );
});

test('asking to be woken by a capture without asking to read is a contradiction', () => {
  /*
   * A capture trigger hands the plugin the entry it woke for, and an entry is
   * workspace text: `workspace:read` is the permission this application already
   * has a name for. Waking it with nothing to look at would be a plugin that
   * runs on every capture and can never do anything — worse than a file that
   * says no.
   */
  assert.equal(parsePluginManifest(manifest({ triggers: ['capture'], permissions: [] })), null);
  assert.deepEqual(
    parsePluginManifest(manifest({ triggers: ['capture'] }))?.triggers,
    ['capture'],
  );
  // A command asks for nothing, so it needs nothing.
  assert.deepEqual(
    parsePluginManifest(manifest({ triggers: ['command'], permissions: [] }))?.triggers,
    ['command'],
  );
});

test('a manifest may say which versions of OrgDown it was written for', () => {
  /*
   * `ADR-0003`'s own example has carried `engines` since the plugin design was
   * written, and nothing read it until `ADR-0143`. A manifest that says nothing
   * reads as no requirement; a requirement that is not a string we can hand to a
   * range check is a manifest we refuse, like an unknown permission.
   */
  assert.equal(
    parsePluginManifest(manifest({ engines: { orgdown: '>=0.1' } }))?.engines,
    '>=0.1',
  );
  assert.equal(parsePluginManifest(manifest({ engines: {} }))?.engines, null);
  assert.equal(parsePluginManifest(manifest({ engines: null }))?.engines, null);

  assert.equal(parsePluginManifest(manifest({ engines: { orgdown: 1 } })), null);
  assert.equal(parsePluginManifest(manifest({ engines: { orgdown: '   ' } })), null);
  assert.equal(parsePluginManifest(manifest({ engines: '>=0.1' })), null);
  assert.equal(parsePluginManifest(manifest({ engines: ['>=0.1'] })), null);
});

test('a schedule needs a cadence, and a cadence needs the trigger', () => {
  /*
   * Either half alone is a manifest that contradicts itself: asking to be woken
   * on a schedule without saying how often says nothing, and a cadence nobody
   * asked to be woken by is a line nobody reads (`ADR-0136` §2).
   */
  assert.equal(parsePluginManifest(manifest({ triggers: ['schedule'] })), null);
  assert.equal(parsePluginManifest(manifest({ schedule: 'day' })), null);
  assert.equal(parsePluginManifest(manifest({ triggers: ['schedule'], schedule: 'hourly' })), null);
  assert.deepEqual([...PLUGIN_SCHEDULES], ['day', 'week']);

  const scheduled = parsePluginManifest(manifest({ triggers: ['schedule'], schedule: 'week' }));
  assert.equal(scheduled?.schedule, 'week');
  assert.deepEqual(scheduled?.triggers, ['schedule']);
  // And a plugin that declared none still reads as none.
  assert.equal(parsePluginManifest(manifest())?.schedule, null);
});

test('an unknown permission is a refusal', () => {
  /*
   * A manifest naming something outside the vocabulary is a plugin written
   * against a host that has more than we do. Half-reading it would mean guessing
   * what it is allowed to do (`ADR-0003` §4).
   */
  assert.equal(parsePluginManifest(manifest({ permissions: ['workspace:read', 'filesystem:all'] })), null);
  // The vocabulary itself is closed and known.
  assert.deepEqual([...PLUGIN_PERMISSIONS], [
    'workspace:read',
    'workspace:write',
    'journal:capture',
    'activity:read',
    'network',
  ]);
});

test('a manifest that cannot say what to run is not a manifest', () => {
  assert.equal(parsePluginManifest('{ not json'), null);
  assert.equal(parsePluginManifest(manifest({ command: '' })), null);
  assert.equal(parsePluginManifest(manifest({ id: '  ' })), null);
  assert.equal(parsePluginManifest(manifest({ manifestVersion: 2 })), null);
  assert.equal(parsePluginManifest(manifest({ args: ['ok', 3] })), null);
});

test('a manifest says which formats it reads, and the shape is closed', () => {
  /*
   * `ADR-0163`: a plugin that reads a format the application does not says so in
   * its manifest, and the dialog is what offers it. Nothing here is a permission
   * — the file is one the user chose for this plugin — so the field is read as
   * data, and a shape we cannot read refuses the manifest like every other
   * closed vocabulary.
   */
  assert.deepEqual(
    parsePluginManifest(
      manifest({ imports: [{ extension: 'csv', name: 'Zotero 导出（CSV）' }] }),
    )?.imports,
    [{ extension: 'csv', name: 'Zotero 导出（CSV）' }],
  );
  // Saying nothing and saying "nothing" are the same answer, and the key is not
  // invented when the manifest does not carry it.
  assert.equal(parsePluginManifest(manifest())?.imports, undefined);
  assert.deepEqual(parsePluginManifest(manifest({ imports: [] }))?.imports, undefined);

  // A dot, a capital, a space, an empty name, a non-array and an entry that is
  // not an object are all formats nobody can offer.
  for (const imports of [
    [{ extension: '.csv', name: 'x' }],
    [{ extension: 'CSV', name: 'x' }],
    [{ extension: 'cs v', name: 'x' }],
    [{ extension: '', name: 'x' }],
    [{ extension: 'csv', name: '   ' }],
    [{ extension: 'csv' }],
    'csv',
    [42],
  ]) {
    assert.equal(parsePluginManifest(manifest({ imports })), null, JSON.stringify(imports));
  }
});
