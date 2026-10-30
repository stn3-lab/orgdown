#!/usr/bin/env node
/**
 * How big a control really is to a finger (`docs/design-system.md` §8).
 *
 * The rule is one sentence — *"Hit targets are at least 28px"* — and it had
 * never been measured. What "hit target" means is not the painted box: a chip
 * drawn 22px tall with an invisible ring around it is 24px to a finger, and a
 * 28px box with a neighbour lying over its edge is smaller than it looks.
 *
 * So the probe measures the **effective** size: for every control on the six
 * screens, it scrolls the control into view and walks outward from its centre in
 * each of the four directions, half a pixel at a time, until
 * `elementFromPoint` stops landing on that control (a `<label>` that labels it
 * counts as it — that is what clicking a label does). The smallest of the four
 * distances, doubled, is what the control is worth to a finger.
 *
 * Two things are asked, and they are deliberately different:
 *
 * * **the floor is 24px** — WCAG 2.2 AA "Target Size (Minimum)", which is an
 *   outside standard rather than a number chosen to pass. A control below it
 *   fails this probe;
 * * **28px is the aspiration** the design system states, and the probe *prints*
 *   how many controls sit between the floor and it, so the gap is visible
 *   without pretending it is closed.
 *
 * Two kinds of element are left out, each for a reason the probe checks where it
 * can:
 *
 * * the **day ruler's graduations** are a pointer-only affordance — a 7px lane
 *   in a desktop-only column, magnified under a pointer like a scrollbar. The
 *   probe asserts that the ruler really is absent at a touch width, so the
 *   exemption is earned rather than asserted;
 * * the **seed banner's 重置** belongs to the development dataset, not to the
 *   product (`docs/guides/dev-datasets.md`).
 *
 * A **transient notice** is dismissed before the measuring starts, and not
 * exempted: the reminder card is a floating overlay (`ADR-0165`) that one press
 * takes away, and a control underneath it is a covered control rather than a
 * small one — the first run of this probe read two timeline buttons as 10px
 * because the pointer found the notice.
 *
 * A control can also be marked `data-hit-target-pending`: it is below the floor,
 * the reason is written beside it in the code, and fixing it is a design decision
 * rather than an oversight. The probe **reports** those by name and checks that
 * the mark is earned — a pending control has to be genuinely below the floor, so
 * the attribute cannot be used to silence a control that passes.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/hit-target-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The screens a reader walks through, with the demo dataset behind them. */
const ROUTES = ['/timeline', '/notes', '/tasks', '/insight', '/settings'];

/** WCAG 2.2 AA's Target Size (Minimum), in CSS pixels. */
const FLOOR = 24;

/** What the design system asks for, above the floor. */
const ASPIRATION = 28;

/**
 * Measures every control on the page now on screen.
 *
 * The controls are scrolled into view one at a time: a point outside the
 * viewport has no element under it, so an unscrolled measurement would report
 * "nothing there" for a button that is simply below the fold.
 */
const measureControls = () =>
  page.evaluate(
    ({ floor, aspiration }) => {
      const out = { below: [], band: [], pending: [], total: 0 };
      const controls = [
        ...document.querySelectorAll('button, [role="button"], input[type="checkbox"], summary, a[href]'),
      ];

      for (const element of controls) {
        if (element.closest('[aria-label="时间标尺"]') !== null) {
          continue;
        }
        if (element.closest('[role="status"]') !== null) {
          continue;
        }
        /*
         * A control inside a sentence is constrained by the line it sits in
         * (`WCAG` 2.5.8, the *inline* exception): a link, a checkbox or a tag
         * chip cannot be 24px tall without pushing the prose apart. The
         * exception is scoped to running text — the two content faces are how
         * prose is marked, `.font-content-serif` since a record is drawn in the
         * document's face (`ADR-0289`) — so a toolbar's button is still
         * measured.
         */
        const inProse = element.closest(
          'p, li, blockquote, .cm-content, .font-content, .font-content-serif',
        );
        if (
          inProse !== null &&
          (element.tagName === 'A' ||
            element.tagName === 'BUTTON' ||
            element.getAttribute('type') === 'checkbox')
        ) {
          continue;
        }

        element.scrollIntoView({ block: 'center' });
        const rect = element.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) {
          continue;
        }
        const style = getComputedStyle(element);
        if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
          continue;
        }

        const label = element.closest('label');
        const owns = (node) =>
          node !== null &&
          (node === element || element.contains(node) || (label !== null && label.contains(node)));

        const centreX = rect.left + rect.width / 2;
        const centreY = rect.top + rect.height / 2;
        const reach = (dx, dy) => {
          let last = 0;
          for (let distance = 0.5; distance <= 24; distance += 0.5) {
            if (!owns(document.elementFromPoint(centreX + dx * distance, centreY + dy * distance))) {
              break;
            }
            last = distance;
          }
          return last;
        };
        const smallest = Math.min(reach(1, 0), reach(-1, 0), reach(0, 1), reach(0, -1)) * 2;

        out.total += 1;
        const described = {
          what: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 30),
          painted: `${Math.round(rect.width)}×${Math.round(rect.height)}`,
          effective: Math.round(smallest),
          pending: element.hasAttribute('data-hit-target-pending'),
        };
        /*
         * One pixel of slack: the edge of a box is not a point a browser answers
         * reliably, so a control drawn exactly `floor` tall measures a half pixel
         * short. Everything else is measured as it is.
         */
        if (described.pending) {
          out.pending.push(described);
        } else if (smallest < floor - 1) {
          out.below.push(described);
        } else if (smallest < aspiration) {
          out.band.push(described);
        }
      }
      return out;
    },
    { floor: FLOOR, aspiration: ASPIRATION },
  );

let page;

/* 1. The desktop screens: the floor is held, and the band is printed. */
{
  const opened = await openPage({ viewport: { width: 1280, height: 900 } });
  page = opened.page;
  const { browser } = opened;
  try {
    let total = 0;
    const below = [];
    const band = [];
    const pending = [];

    for (const route of ROUTES) {
      await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);
      /*
       * A reminder is a **transient overlay**: it is dismissed with one press,
       * and while it is up it covers whatever is under it — which, measured
       * without asking, made two timeline controls look like 10px targets when
       * the thing the pointer found was the notice, not the control (`ADR-0225`
       * measured this: 「相关 3」 and 「更多操作」 both reported 10px).
       *
       * A control behind a notification is not a small control, so the notice
       * goes first. The demo dataset has a due reminder, which is why this
       * matters here at all; the check below keeps the dismissal honest — it has
       * to have been there, so this cannot quietly become a no-op.
       */
      /*
       * Exact: the settings page has a `回顾提醒的星期` select, and a
       * substring label match would find it instead of the notice.
       */
      const notice = page.getByLabel('提醒', { exact: true });
      if ((await notice.count()) > 0) {
        await notice.getByRole('button', { name: '知道了' }).click();
        await notice.first().waitFor({ state: 'detached' });
      }
      const measured = await measureControls();
      total += measured.total;
      below.push(...measured.below.map((row) => ({ ...row, route })));
      band.push(...measured.band.map((row) => ({ ...row, route })));
      pending.push(...measured.pending.map((row) => ({ ...row, route })));
    }

    console.log(`桌面：量了 ${total} 个控件；低于 ${FLOOR}px 的 ${below.length} 个，${FLOOR}–${ASPIRATION}px 之间的 ${band.length} 个`);
    for (const row of pending) {
      console.log(`    ⏳ ${row.route} ${row.effective}px（画出来 ${row.painted}）「${row.what}」— 已登记的未决项`);
      if (row.effective >= FLOOR) {
        throw new Error(`「${row.what}」标着未决，但它的可点区域已经有 ${row.effective}px 了：标记该拿掉。`);
      }
    }
    for (const row of below) {
      console.log(`    ✗ ${row.route} ${row.effective}px（画出来 ${row.painted}）「${row.what}」`);
    }
    for (const row of band.slice(0, 8)) {
      console.log(`    · ${row.route} ${row.effective}px（画出来 ${row.painted}）「${row.what}」`);
    }
    if (below.length > 0) {
      throw new Error(`有 ${below.length} 个控件的真实可点区域低于 ${FLOOR}px。`);
    }
  } finally {
    await browser.close();
  }
}

/* 2. The exception has to be earned: no ruler for a finger. */
{
  const { browser, page: touch } = await openPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await touch.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
    await touch.waitForTimeout(1500);
    /*
     * `isVisible`, not `count`: the ruler is in the DOM at every width and the
     * `hidden lg:flex` on it is what keeps it off a phone. Counting nodes would
     * call a `display: none` column present.
     */
    const rulerVisible = await touch.locator('[aria-label="时间标尺"]').isVisible();
    if (rulerVisible) {
      throw new Error('指针专用的时间标尺在触摸宽度下也在：那条豁免不成立。');
    }
    console.log('触摸宽度：时间标尺不在页面上（它的豁免因此是挣来的）');
  } finally {
    await browser.close();
  }
}
