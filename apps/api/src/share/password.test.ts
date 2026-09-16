import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, isUnlocked, readCookie, unlockTicket, verifyPassword } from './password.ts';

test('a password is checked, never stored', () => {
  const stored = hashPassword('correct horse');

  // The file says how to check it, and two hashes of the same password differ
  // because the salt does.
  assert.match(stored, /^[0-9a-f]{32}:[0-9a-f]{64}$/u);
  assert.notEqual(hashPassword('correct horse'), stored);
  assert.equal(verifyPassword('correct horse', stored), true);
  assert.equal(verifyPassword('Correct horse', stored), false);
  assert.equal(verifyPassword('correct horse', 'nonsense'), false);
});

test('the ticket is derived from the password, not from the address', () => {
  const stored = hashPassword('let me in');

  const ticket = unlockTicket('share-token', stored);
  assert.equal(isUnlocked(ticket, 'share-token', stored), true);
  // Another share's address is not this ticket, and a different password is not
  // this ticket either.
  assert.equal(isUnlocked(ticket, 'other-token', stored), false);
  assert.equal(isUnlocked(ticket, 'share-token', hashPassword('something else')), false);
  assert.equal(isUnlocked(null, 'share-token', stored), false);
  assert.equal(isUnlocked('', 'share-token', stored), false);
});

test('a cookie is read out of the header it arrived in', () => {
  const header = 'a=1; orgdown_share=deadbeef; b=2';

  assert.equal(readCookie(header, 'orgdown_share'), 'deadbeef');
  assert.equal(readCookie(header, 'a'), '1');
  assert.equal(readCookie(header, 'missing'), null);
  assert.equal(readCookie(undefined, 'orgdown_share'), null);
});
