import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  describeUntrustedRequest,
  hostNameOf,
  isLoopbackAddress,
  isLoopbackHostName,
  isLoopbackOrigin,
} from './request-guard.ts';

test('serves a client that sends no browser headers', () => {
  // The command line and the desktop's main process talk to the bridge
  // directly, and a program that can reach this port can already do more than
  // the bridge can.
  assert.equal(describeUntrustedRequest(), null);
  assert.equal(describeUntrustedRequest({}), null);
});

test('refuses a request that arrived from another machine, however it is addressed', () => {
  /*
   * The headers are the caller's own words, so a workspace that opened its
   * calendar to the network (`ADR-0037` §4) would hand the whole bridge to the
   * network if the peer address did not decide too: measured before this rule,
   * `POST /agents/run` with `Host: 127.0.0.1` from the LAN answered 200 and ran
   * an agent.
   */
  const fromLan = describeUntrustedRequest({ host: '127.0.0.1:3000', peer: '192.168.31.160' });
  assert.notEqual(fromLan, null);
  assert.match(String(fromLan), /only answers this machine/u);
  assert.notEqual(describeUntrustedRequest({ peer: '::ffff:192.168.31.160' }), null);
});

test('serves this machine, however its address is written', () => {
  for (const peer of ['127.0.0.1', '127.0.0.5', '::1', '::1%lo0', '::ffff:127.0.0.1']) {
    assert.equal(isLoopbackAddress(peer), true, peer);
    assert.equal(
      describeUntrustedRequest({ host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', peer }),
      null,
      peer,
    );
  }
});

test('serves the window and the development server', () => {
  assert.equal(
    describeUntrustedRequest({ host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' }),
    null,
  );
  // Vite serves the app on its own port and proxies `/agents` to the bridge, so
  // the origin that reaches us is the dev server's.
  assert.equal(
    describeUntrustedRequest({ host: '127.0.0.1:3000', origin: 'http://localhost:5173' }),
    null,
  );
  assert.equal(describeUntrustedRequest({ host: '[::1]:3000', origin: 'http://[::1]:3000' }), null);
});

test('refuses a page on the web', () => {
  // `text/plain` is enough for a browser to send this without a preflight, so
  // the refusal has to come from us rather than from CORS.
  assert.notEqual(
    describeUntrustedRequest({ host: '127.0.0.1:3000', origin: 'https://evil.example' }),
    null,
  );
});

test('refuses a request whose Host is not this machine', () => {
  // DNS rebinding: the browser believes the page and the bridge share an
  // origin, and only the Host header still says otherwise.
  assert.notEqual(describeUntrustedRequest({ host: 'evil.example' }), null);
  assert.notEqual(describeUntrustedRequest({ host: 'evil.example:3000' }), null);
  assert.notEqual(describeUntrustedRequest({ host: '127.0.0.1.evil.example' }), null);
});

test('refuses an origin that is not an origin we run', () => {
  // A sandboxed frame reports `null`, and a local document reports `file://`;
  // neither is a caller we ship.
  assert.notEqual(
    describeUntrustedRequest({ origin: 'null', host: '127.0.0.1:3000' }),
    null,
  );
  assert.notEqual(
    describeUntrustedRequest({ origin: 'file:///tmp/capture.html', host: '127.0.0.1:3000' }),
    null,
  );
  assert.notEqual(
    describeUntrustedRequest({ origin: 'http://127.0.0.1.evil.example', host: '127.0.0.1:3000' }),
    null,
  );
});

test('refuses a header that arrived more than once', () => {
  // Two Host headers are a request that wants two different answers.
  const refusal = describeUntrustedRequest({ host: ['127.0.0.1:3000', 'evil.example'] });

  assert.notEqual(refusal, null);
});

test('explains the refusal without repeating what was sent', () => {
  const refusal = describeUntrustedRequest({ host: 'evil.example' });

  assert.ok(refusal !== null);
  assert.ok(!refusal.includes('evil.example'));
});

test('reads a host name without mistaking IPv6 for a port', () => {
  assert.equal(hostNameOf('127.0.0.1:3000'), '127.0.0.1');
  assert.equal(hostNameOf('127.0.0.1'), '127.0.0.1');
  assert.equal(hostNameOf('localhost:5173'), 'localhost');
  assert.equal(hostNameOf('[::1]:3000'), '[::1]');
  assert.equal(hostNameOf('::1'), '::1');
  assert.equal(hostNameOf('   '), null);
  // A host that cannot be read whole is handed back as written, which fails the
  // loopback check rather than passing it.
  assert.equal(hostNameOf('[::1'), null);
  assert.equal(hostNameOf('evil.example:80:90'), 'evil.example:80:90');
});

test('counts the whole loopback block, and only it', () => {
  assert.equal(isLoopbackHostName('127.0.0.1'), true);
  assert.equal(isLoopbackHostName('127.1.2.3'), true);
  assert.equal(isLoopbackHostName('127.0.0.1.'), true);
  assert.equal(isLoopbackHostName('LOCALHOST'), true);
  assert.equal(isLoopbackHostName('::1'), true);
  assert.equal(isLoopbackHostName('[::1]'), true);

  assert.equal(isLoopbackHostName('evil.example'), false);
  assert.equal(isLoopbackHostName('127.0.0.1.evil.example'), false);
  assert.equal(isLoopbackHostName('2127.0.0.1'), false);
  assert.equal(isLoopbackHostName(''), false);
});

test('reads an origin through its scheme and port', () => {
  assert.equal(isLoopbackOrigin('http://localhost:5173'), true);
  assert.equal(isLoopbackOrigin('https://127.0.0.1:8443'), true);
  assert.equal(isLoopbackOrigin('http://[::1]:3000'), true);

  assert.equal(isLoopbackOrigin('https://evil.example'), false);
  assert.equal(isLoopbackOrigin('http://127.0.0.1.evil.example'), false);
  assert.equal(isLoopbackOrigin('null'), false);
  assert.equal(isLoopbackOrigin('file:///tmp/a.html'), false);
});
