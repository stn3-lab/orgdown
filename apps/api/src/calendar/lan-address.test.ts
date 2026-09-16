import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NetworkInterfaceInfo } from 'node:os';
import { isPrivateAddress, lanCandidates, preferredLanAddress } from './lan-address.ts';

/** One interface entry, with the fields this module reads. */
const entry = (address: string, internal = false): NetworkInterfaceInfo =>
  ({
    address,
    netmask: '255.255.255.0',
    family: 'IPv4',
    mac: '00:00:00:00:00:00',
    internal,
    cidr: `${address}/24`,
  }) as NetworkInterfaceInfo;

test('knows the ranges a home or office network lives in', () => {
  for (const address of ['10.0.0.5', '172.16.4.9', '172.31.255.1', '192.168.1.24']) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  // A routable address is not private, and neither is one the machine invented
  // because it could not get a lease.
  for (const address of ['8.8.8.8', '172.32.0.1', '192.169.0.1', '169.254.3.4', '::1']) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});

test('offers the private address, and never the loopback one', () => {
  const interfaces = {
    lo0: [entry('127.0.0.1', true)],
    en0: [entry('192.168.1.24')],
    utun3: [entry('100.64.0.7')],
  };

  assert.deepEqual(
    lanCandidates(interfaces).map((candidate) => candidate.address),
    ['192.168.1.24', '100.64.0.7'],
  );
  assert.equal(preferredLanAddress(interfaces), '192.168.1.24');
});

test('answers with nothing when there is no network address at all', () => {
  // A machine with Wi-Fi off has no address to hand a phone, and inventing one
  // would be a URL that fails in somebody else's hand.
  assert.equal(preferredLanAddress({ lo0: [entry('127.0.0.1', true)] }), null);
  assert.equal(preferredLanAddress({}), null);
});
