#!/usr/bin/env node
/**
 * A digest of the machine's own record (`ADR-0244`, `ADR-0152`).
 *
 * The shell can write down what was in front and whether the machine was left
 * alone; the application turns that into the stretches it offers in its own
 * 「补一条」 dialog. This plugin does the reading half of the same thing — it
 * declares `activity:read`, folds the day it is handed into stretches, and
 * answers with **one** entry, which the application writes through its own
 * journal writer (`ADR-0036`: the plugin proposes, the application writes).
 *
 * Two of the numbers below are the plugin's own, not the application's:
 * `ADR-0152` decides what *it* offers with three settings (a heartbeat, a gap
 * that ends a sitting, a shortest stretch worth offering). A plugin is somebody
 * else's program and may disagree — what it may not do is pretend the
 * application agreed with it.
 *
 * Nothing is written when the day holds nothing: `captures` stays empty and the
 * answer's `text` says so, which the settings screen shows.
 */

const MAX_GAP_MINUTES = 15;
const MIN_MINUTES = 5;

/** The whole request, on stdin. */
const readInput = async () => {
  let raw = '';
  for await (const chunk of process.stdin) {
    raw += chunk;
  }
  return JSON.parse(raw);
};

/** `HH:MM` in the reader's own timezone, which is where the samples were taken. */
const clockOf = (moment) =>
  `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;

/**
 * Folds one day's samples into the stretches worth mentioning.
 *
 * A stretch ends when the application changes, when the record stops for longer
 * than the gap, or when the machine was away — the same three ends `ADR-0152`
 * uses, so a digest and the application's own dialog cannot describe one day in
 * two different ways by accident.
 *
 * @param samples - `input.activity.samples`.
 * @returns Stretches, oldest first.
 */
const stretchesOf = (samples) => {
  const stretches = [];
  let current = null;
  for (const sample of samples) {
    const at = new Date(sample.at);
    const gap = current === null ? 0 : (at - current.endedAt) / 60_000;
    const continues =
      current !== null && !sample.idle && sample.app === current.app && gap <= MAX_GAP_MINUTES;
    if (!continues) {
      if (current !== null) {
        stretches.push(current);
      }
      current = sample.idle
        ? null
        : { app: sample.app, startedAt: at, endedAt: at, minutes: 0 };
      continue;
    }
    current.endedAt = at;
  }
  if (current !== null) {
    stretches.push(current);
  }

  return stretches
    .map((stretch) => ({
      ...stretch,
      minutes: Math.round((stretch.endedAt - stretch.startedAt) / 60_000),
    }))
    .filter((stretch) => stretch.minutes >= MIN_MINUTES);
};

const input = await readInput();
const activity = input?.input?.activity;
if (activity === undefined) {
  process.stderr.write('这个插件要在清单里声明 activity:read，才会拿到今天的时段。\n');
  process.exit(1);
}

const stretches = stretchesOf(activity.samples ?? []);
if (stretches.length === 0) {
  process.stdout.write(
    JSON.stringify({
      text: `${activity.day} 没有记到值得写的时段（机器记录可能没打开）。`,
      captures: [],
    }),
  );
} else {
  const total = stretches.reduce((sum, stretch) => sum + stretch.minutes, 0);
  const said = stretches
    .map(
      (stretch) =>
        `${clockOf(stretch.startedAt)}–${clockOf(stretch.endedAt)} ${
          stretch.app ?? '（没学到应用）'
        }`,
    )
    .join('；');
  process.stdout.write(
    JSON.stringify({
      text: `${activity.day} 记下 ${stretches.length} 段，共 ${total} 分钟。`,
      captures: [`机器记下的时段（${activity.day}，共 ${total} 分钟）：${said}`],
    }),
  );
}
