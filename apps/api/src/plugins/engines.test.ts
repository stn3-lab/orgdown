import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineMismatch, judgeEngine } from './engines.ts';

test('a range is judged against the version that would run it', () => {
  /*
   * The language is npm's, because a version range invented here would be a
   * second dialect nobody could check against anything (`ADR-0143`). These are
   * the shapes a plugin author actually writes, including the one `ADR-0003`'s
   * own manifest example has carried since the beginning.
   */
  assert.equal(judgeEngine('>=0.1', '0.1.0'), 'satisfied');
  assert.equal(judgeEngine('>=0.1', '0.2.0'), 'satisfied');
  assert.equal(judgeEngine('^0.1.0', '0.1.0'), 'satisfied');
  assert.equal(judgeEngine('^0.1.0', '0.2.0'), 'unsatisfied');
  assert.equal(judgeEngine('~0.1.0', '0.1.9'), 'satisfied');
  assert.equal(judgeEngine('~0.1.0', '0.2.0'), 'unsatisfied');
  assert.equal(judgeEngine('>0.1.0 <0.3.0', '0.2.5'), 'satisfied');
  assert.equal(judgeEngine('*', '0.1.0'), 'satisfied');
  assert.equal(judgeEngine('>=1.0.0', '0.1.0'), 'unsatisfied');
});

test('a range nobody can read is its own verdict, not a quiet yes', () => {
  /*
   * "We cannot judge this" and "we judged it and it does not match" are
   * different facts, and both keep the plugin from being run — the alternative
   * is an application that guesses at a compatibility claim it cannot check.
   */
  assert.equal(judgeEngine('the newest one', '0.1.0'), 'unreadable');
  assert.equal(judgeEngine('', '0.1.0'), 'unreadable');
  assert.equal(judgeEngine('>=', '0.1.0'), 'unreadable');
});

test('the mismatch sentence names both sides, so somebody knows what to update', () => {
  // Every plugin written before `engines` existed declares nothing, and nothing
  // is not a mismatch (`ADR-0143` §2).
  assert.equal(engineMismatch(null, '0.1.0'), null);
  assert.equal(engineMismatch('>=0.1', '0.1.0'), null);

  const outside = engineMismatch('>=2.0.0', '0.1.0') ?? '';
  assert.match(outside, />=2\.0\.0/u);
  assert.match(outside, /0\.1\.0/u);

  const unreadable = engineMismatch('the newest one', '0.1.0') ?? '';
  assert.match(unreadable, /读不懂/u);
  assert.match(unreadable, /0\.1\.0/u);
});
