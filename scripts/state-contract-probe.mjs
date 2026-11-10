#!/usr/bin/env node
/**
 * Interaction state is one shared contract, measured in the browser (§7).
 *
 * The rule is not "these two buttons look similar". It is that every standard
 * interaction role answers the pointer and selection with the same semantic
 * recipes:
 *
 * * rest is transparent with secondary ink;
 * * hover uses exactly the one `bg-bg-ui-hover` token and primary ink;
 * * selection uses the neutral pill or bounded-choice fill with an inset
 *   hairline, never an outer border or glow;
 * * a pickable note card uses `shadow-card-hover`, never the work card's
 *   `shadow-content`;
 * * the standard durations and easing come from the motion tokens.
 *
 * The application mounts `StateProbe` only in development for
 * `?state-probe=1`. Every element in that matrix uses the production recipes,
 * so this probe reads computed styles rather than comparing strings in source.
 * It runs in light and dark appearance and once with reduced motion requested.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/state-contract-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The five standard roles, and the selected shape each one owns. */
const STANDARD_ROLES = new Map([
  ['chrome-button', { fill: 'active-pill-fill', shadow: 'selected-shadow' }],
  ['nav-row', { fill: 'active-pill-fill', shadow: 'selected-shadow' }],
  ['outline-row', { fill: 'active-pill-fill', shadow: 'selected-shadow' }],
  ['document-tab', { fill: 'active-pill-fill', shadow: 'selected-shadow' }],
  ['bounded-choice', { fill: 'selected-fill', shadow: 'choice-selected-shadow' }],
]);

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

/**
 * Removes Tailwind's transparent ring placeholders from a box-shadow value.
 *
 * `shadow-*` utilities emit several zero-alpha layers so a later ring utility
 * can replace one without changing the declaration. They are not visible
 * elevation and must not make an otherwise shared shadow fail comparison.
 *
 * @param value - A computed `box-shadow`.
 * @returns Visible shadow layers, normalized for comparison.
 */
const visibleShadows = (value) =>
  value
    .split(/,\s*(?=rgba?\(|color\()/u)
    .map((part) => part.trim().replace(/\s+/gu, ' '))
    .filter(
      (part) =>
        part !== '' &&
        !/^rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?: inset)?$/u.test(part),
    );

/**
 * Asserts that two computed shadows have the same visible layers.
 *
 * @param actual - Measured shadow.
 * @param expected - Token-reference shadow.
 * @param label - Failure context.
 */
const assertShadowEquals = (actual, expected, label) => {
  assert.deepEqual(
    visibleShadows(actual),
    visibleShadows(expected),
    `${label}: ${actual}`,
  );
};

/**
 * Switches appearance and waits for the shared colour transition to settle.
 *
 * Reading immediately after toggling would compare a token's destination value
 * with the element's transitional value, which is a measurement race rather
 * than a design failure.
 *
 * @param page - The page showing the state matrix.
 * @param dark - Whether to select dark appearance.
 */
const selectAppearance = async (page, dark) => {
  await page.evaluate((wanted) => {
    document.documentElement.classList.toggle('dark', wanted);
  }, dark);
  await page.waitForTimeout(260);
};

/**
 * Reads every probe element and the CSS-engine token references beside it.
 *
 * @param page - The page showing the state matrix.
 * @returns Computed tokens and role/state records.
 */
const readContract = (page) =>
  page.evaluate(() => {
    const styleOf = (element) => {
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        color: style.color,
        boxShadow: style.boxShadow,
        borderColor: style.borderColor,
        opacity: style.opacity,
        transitionDuration: style.transitionDuration,
        transitionTimingFunction: style.transitionTimingFunction,
        animationDuration: style.animationDuration,
      };
    };

    const tokens = {};
    for (const element of document.querySelectorAll('[data-state-probe-token]')) {
      tokens[element.getAttribute('data-state-probe-token')] = styleOf(element);
    }
    const rootStyle = getComputedStyle(document.documentElement);

    const roles = {};
    for (const element of document.querySelectorAll(
      '[data-state-probe-role][data-state-probe-state]',
    )) {
      const role = element.getAttribute('data-state-probe-role');
      const state = element.getAttribute('data-state-probe-state');
      roles[role] ??= {};
      roles[role][state] = styleOf(element);
    }

    return {
      tokens,
      motion: {
        fast: rootStyle.getPropertyValue('--app-motion-fast').trim(),
        standard: rootStyle.getPropertyValue('--app-motion-standard').trim(),
        easing: rootStyle.getPropertyValue('--app-ease-standard').trim(),
      },
      roles,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });

/**
 * Reads the milliseconds from a comma-separated transition duration.
 *
 * @param value - A computed `transitionDuration`.
 * @returns Every value in milliseconds.
 */
const durationMilliseconds = (value) =>
  value.split(',').map((part) => {
    const trimmed = part.trim();
    return trimmed.endsWith('ms')
      ? Number.parseFloat(trimmed)
      : Number.parseFloat(trimmed) * 1000;
  });

/**
 * Reads timing functions without splitting inside `cubic-bezier(...)`.
 *
 * @param value - A computed `transitionTimingFunction`.
 * @returns Normalized timing functions.
 */
const timingFunctions = (value) =>
  (value.match(/cubic-bezier\([^)]*\)|ease(?:-in|-out|-in-out)?|linear|step-start|step-end/gu) ?? [])
    .map((part) => part.replace(/\s+/gu, ''));

/**
 * Asserts that every transition on an element uses one duration and easing.
 *
 * @param actual - The measured interaction state.
 * @param token - A token reference giving that role's duration and easing.
 * @param label - Failure context.
 */
const assertMotion = (actual, token, label) => {
  const expectedDuration = durationMilliseconds(token.transitionDuration)[0];
  const actualDurations = durationMilliseconds(actual.transitionDuration);
  assert.ok(
    actualDurations.length > 0 &&
      actualDurations.every((duration) => Math.abs(duration - expectedDuration) < 0.01),
    `${label}: transition duration is ${actual.transitionDuration}, expected ${token.transitionDuration}`,
  );

  const expectedEasing = timingFunctions(token.transitionTimingFunction);
  const actualEasings = timingFunctions(actual.transitionTimingFunction);
  assert.ok(expectedEasing.length > 0, `${label}: token easing could not be read`);
  assert.ok(
    actualEasings.length > 0 &&
      actualEasings.every((easing) => easing === expectedEasing[0]),
    `${label}: transition easing is ${actual.transitionTimingFunction}, expected ${token.transitionTimingFunction}`,
  );
};

/**
 * Checks one appearance against the interaction contract.
 *
 * @param contract - Measured tokens and states.
 * @param appearance - Human-readable appearance name.
 */
const assertContract = (contract, appearance) => {
  const { tokens, motion, roles, reducedMotion } = contract;
  assert.equal(reducedMotion, false, `${appearance}: expected the normal motion preference`);

  for (const token of [
    'hover-fill',
    'secondary-text',
    'primary-text',
    'brand-primary',
    'active-pill-fill',
    'selected-fill',
    'selected-shadow',
    'choice-selected-shadow',
    'card-hover-shadow',
    'content-shadow',
  ]) {
    assert.ok(tokens[token] !== undefined, `${appearance}: token reference ${token} is missing`);
  }
  assert.ok(motion.fast !== '', `${appearance}: --app-motion-fast is missing`);
  assert.ok(motion.standard !== '', `${appearance}: --app-motion-standard is missing`);
  assert.ok(motion.easing !== '', `${appearance}: --app-ease-standard is missing`);
  const fastMotion = {
    transitionDuration: motion.fast,
    transitionTimingFunction: motion.easing,
  };
  const standardMotion = {
    transitionDuration: motion.standard,
    transitionTimingFunction: motion.easing,
  };

  for (const [role, selectedShape] of STANDARD_ROLES) {
    const states = roles[role];
    assert.ok(states !== undefined, `${appearance}: ${role} is missing`);
    for (const state of ['rest', 'hover', 'selected', 'disabled']) {
      assert.ok(states[state] !== undefined, `${appearance}: ${role}/${state} is missing`);
    }

    assert.equal(
      states.rest.backgroundColor,
      TRANSPARENT,
      `${appearance}: ${role} rest paint is not transparent`,
    );
    assert.equal(
      states.rest.color,
      tokens['secondary-text'].color,
      `${appearance}: ${role} rest ink is not secondary`,
    );

    assert.equal(
      states.selected.backgroundColor,
      tokens[selectedShape.fill].backgroundColor,
      `${appearance}: ${role} selected fill is not ${selectedShape.fill}`,
    );
    assertShadowEquals(
      states.selected.boxShadow,
      tokens[selectedShape.shadow].boxShadow,
      `${appearance}: ${role} selected shape is not the shared inset hairline`,
    );
    assert.ok(
      visibleShadows(states.selected.boxShadow).every((shadow) => shadow.endsWith(' inset')),
      `${appearance}: ${role} selected state added an outer shadow`,
    );
    assert.equal(
      states.selected.color,
      tokens['primary-text'].color,
      `${appearance}: ${role} selected ink is not primary`,
    );

    assert.ok(
      Math.abs(Number.parseFloat(states.disabled.opacity) - 0.35) < 0.001,
      `${appearance}: ${role} disabled opacity is ${states.disabled.opacity}, expected 0.35`,
    );

    for (const state of ['rest', 'hover', 'selected', 'disabled']) {
      assertMotion(
        states[state],
        fastMotion,
        `${appearance}: ${role}/${state}`,
      );
    }
  }

  const note = roles['note-card'];
  assert.ok(note?.rest !== undefined, `${appearance}: note-card/rest is missing`);
  assert.ok(note?.hover !== undefined, `${appearance}: note-card/hover is missing`);
  assertMotion(note.rest, standardMotion, `${appearance}: note-card/rest`);
  assertMotion(note.hover, standardMotion, `${appearance}: note-card/hover`);

  const work = roles['work-card']?.rest;
  assert.ok(work !== undefined, `${appearance}: work-card/rest is missing`);
  assertShadowEquals(
    work.boxShadow,
    tokens['content-shadow'].boxShadow,
    `${appearance}: the work card does not own shadow-content`,
  );

  console.log(
    `✓ ${appearance}: 5 standard roles · note/工作 card elevation · ` +
      `${durationMilliseconds(motion.fast)[0]}ms / ` +
      `${durationMilliseconds(motion.standard)[0]}ms`,
  );
};

/**
 * Presses the browser's actual `:hover` state on one matrix element.
 *
 * A literal `bg-bg-ui-hover text-text-primary` class pair cannot model a hover
 * state: both are static utilities, so their cascade order, not the pointer,
 * decides which ink wins. The probe therefore moves to the element and reads
 * the recipe's real `hover:` rules.
 *
 * @param page - The page showing the state matrix.
 * @param role - The role whose hover cell should be measured.
 * @param appearance - Human-readable appearance name.
 */
const assertHoverState = async (page, role, appearance) => {
  await page
    .locator(
      `[data-state-probe-role="${role}"][data-state-probe-state="hover"]`,
    )
    .hover({ force: true });
  await page.waitForTimeout(220);
  const contract = await readContract(page);
  const { tokens, roles } = contract;
  const actual = roles[role].hover;

  assert.equal(
    actual.backgroundColor,
    tokens['hover-fill'].backgroundColor,
    `${appearance}: ${role} hover does not use bg-bg-ui-hover`,
  );
  assert.equal(
    actual.color,
    tokens['primary-text'].color,
    `${appearance}: ${role} hover ink is not primary`,
  );
  assert.notEqual(
    actual.backgroundColor,
    tokens['brand-primary'].backgroundColor,
    `${appearance}: ${role} uses brand colour as a generic hover fill`,
  );
  assert.notEqual(
    actual.color,
    tokens['brand-primary'].backgroundColor,
    `${appearance}: ${role} uses brand colour as generic hover ink`,
  );
};

/**
 * Checks the one card role whose hover elevation is part of the contract.
 *
 * @param page - The page showing the state matrix.
 * @param appearance - Human-readable appearance name.
 */
const assertNoteCardHover = async (page, appearance) => {
  await page
    .locator(
      '[data-state-probe-role="note-card"][data-state-probe-state="hover"]',
    )
    .hover({ force: true });
  await page.waitForTimeout(220);
  const { tokens, roles } = await readContract(page);
  const hover = roles['note-card'].hover;
  assertShadowEquals(
    hover.boxShadow,
    tokens['card-hover-shadow'].boxShadow,
    `${appearance}: note-card hover does not use shadow-card-hover`,
  );
  assert.notDeepEqual(
    visibleShadows(hover.boxShadow),
    visibleShadows(tokens['content-shadow'].boxShadow),
    `${appearance}: note-card hover incorrectly uses shadow-content`,
  );
};

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes?state-probe=1`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.locator('[data-state-probe]').waitFor({ timeout: 30_000 });

  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));

  await selectAppearance(page, false);
  assertContract(await readContract(page), 'light');
  for (const role of STANDARD_ROLES.keys()) {
    await assertHoverState(page, role, 'light');
  }
  await assertNoteCardHover(page, 'light');

  await selectAppearance(page, true);
  assertContract(await readContract(page), 'dark');
  for (const role of STANDARD_ROLES.keys()) {
    await assertHoverState(page, role, 'dark');
  }
  await assertNoteCardHover(page, 'dark');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.locator('[data-state-probe]').waitFor({ timeout: 30_000 });
  const reduced = await readContract(page);
  assert.equal(reduced.reducedMotion, true, 'reduced motion was not reported by the browser');

  for (const role of STANDARD_ROLES.keys()) {
    for (const state of ['rest', 'hover', 'selected', 'disabled']) {
      assert.ok(
        durationMilliseconds(reduced.roles[role][state].transitionDuration).every(
          (duration) => duration <= 1,
        ),
        `reduced motion: ${role}/${state} still transitions for ` +
          `${reduced.roles[role][state].transitionDuration}`,
      );
    }
  }
  for (const state of ['rest', 'hover']) {
    assert.ok(
      durationMilliseconds(reduced.roles['note-card'][state].transitionDuration).every(
        (duration) => duration <= 1,
      ),
      `reduced motion: note-card/${state} still transitions`,
    );
  }
  console.log('✓ reduced motion: every probed transition is 0.01ms');
} finally {
  await browser.close();
}
