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

