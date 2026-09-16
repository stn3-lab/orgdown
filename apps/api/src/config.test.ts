import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from './config.ts';

test('has no working directory until the user names one', () => {
  // File access is the user's to grant, so an unconfigured bridge stays at the
  // process's own directory.
  assert.equal(readConfig({}).defaultWorkingDirectory, null);
});

test('reads the workspace directory from the environment', () => {
  const config = readConfig({ ORGDOWN_WORKSPACE: '  /home/user/notes  ' });

  assert.equal(config.defaultWorkingDirectory, '/home/user/notes');
});

test('treats a blank workspace setting as unset', () => {
  assert.equal(readConfig({ ORGDOWN_WORKSPACE: '   ' }).defaultWorkingDirectory, null);
});

test('picks a default agent that exists in the configuration', () => {
  const config = readConfig({ ORGDOWN_DEFAULT_AGENT: 'claude' });

  assert.equal(config.defaultAgent, 'claude');
  assert.ok(config.agents.some((agent) => agent.id === 'claude'));
});

test('serves only the agent API until a web root is named', () => {
  // A development bridge is not the app's origin: Vite is.
  assert.equal(readConfig({}).webRoot, null);
  assert.equal(readConfig({ ORGDOWN_WEB_ROOT: '   ' }).webRoot, null);
});

test('reads the web root the desktop shell passes in', () => {
  const config = readConfig({ ORGDOWN_WEB_ROOT: '/opt/orgdown/web' });

  assert.equal(config.webRoot, '/opt/orgdown/web');
});

test('does not open the feeds to the network unless asked', () => {
  /*
   * `null` is the normal answer: the switch lives beside the workspace, where
   * the application can turn it on (`ADR-0037` §4), and a packaged app has
   * nobody to type an environment variable.
   */
  assert.equal(readConfig({}).calendarLan, null);
  assert.equal(readConfig({ ORGDOWN_CALENDAR_LAN: '  ' }).calendarLan, null);
  assert.equal(readConfig({ ORGDOWN_CALENDAR_LAN: '1' }).calendarLan, true);
  assert.equal(readConfig({ ORGDOWN_CALENDAR_LAN: 'TRUE' }).calendarLan, true);
  // Anything else is off, rather than "truthy": a typo must not expose a service.
  assert.equal(readConfig({ ORGDOWN_CALENDAR_LAN: 'maybe' }).calendarLan, false);
});

test('publishes no calendar until a token names one', () => {
  /*
   * A feed is an address anyone who has it can read, so it does not exist until
   * somebody decides it should (`ADR-0037` §4). Blank is not a token.
   */
  assert.equal(readConfig({}).calendarToken, null);
  assert.equal(readConfig({ ORGDOWN_CALENDAR_TOKEN: '   ' }).calendarToken, null);
  assert.equal(
    readConfig({ ORGDOWN_CALENDAR_TOKEN: 'k7Qp2' }).calendarToken,
    'k7Qp2',
  );
});
