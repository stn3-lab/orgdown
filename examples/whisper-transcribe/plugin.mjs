/**
 * The example **transcriber**: a plugin that is the application's engine port.
 *
 * `ADR-0125` §4 said the engine belongs in the host and the *choice* of engine
 * belongs to a plugin; `ADR-0185` is that port. What arrives on standard input is
 * one recording's **path** — not its bytes: an engine is a program on this
 * machine either way, and a recording is the largest thing a workspace holds.
 *
 * This plugin does one thing: run the program *you* configured, over that file,
 * and hand back what it wrote to standard output as `{"text": "…"}`. It has no
 * default engine on purpose — guessing at a binary's name and flags is how a
 * button turns into a failure nobody can see (`ADR-0164` made the same decision
 * for the workspace setting).
 *
 * Its configuration (`.orgdown/plugins/whisper-transcribe/config.json`):
 *
 * * `command` — the program, looked up on `PATH`.
 * * `args` — its arguments, where `{file}` becomes the recording's path.
 *   Defaults to `{file}`.
 *
 * The failure sentences are on standard error, which is what the host shows the
 * user: a plugin that exits non-zero has its first line read out.
 */

import { spawnSync } from 'node:child_process';

/** Everything the host wrote to us, which is one JSON object. */
let raw = '';
process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  /* The request, and the part of it that is this run's material. */
  let request;
  try {
    request = JSON.parse(raw);
  } catch {
    fail('宿主发来的不是一个 JSON 请求。');
    return;
  }
  const input = request?.input ?? {};

  const config = input?.config ?? {};
  const command = typeof config.command === 'string' ? config.command.trim() : '';
  if (command === '') {
    fail('这个插件还没有配置转写程序：在「设置 ▸ 插件」里给它填一个 command。');
    return;
  }

  const audio = input?.audio;
  const file = typeof audio?.absolute === 'string' ? audio.absolute : '';
  if (file === '') {
    fail('这次调用没有录音：转写插件只会拿到一个文件的路径。');
    return;
  }

  /*
   * `{file}` in the argument line, exactly as the workspace setting spells it —
   * one convention for "put the path here" in this product.
   */
  const args = (
    typeof config.args === 'string' && config.args.trim() !== ''
      ? config.args.trim().split(/\s+/u)
      : ['{file}']
  ).map((argument) => (argument === '{file}' ? file : argument));

  const run = spawnSync(command, args, { encoding: 'utf8' });
  if (run.error !== undefined && run.error !== null) {
    fail(`跑不了「${command}」：${run.error.message}`);
    return;
  }
  if (run.status !== 0) {
    const first = (run.stderr ?? '').trim().split('\n')[0] ?? '';
    fail(`「${command}」没有正常结束${first === '' ? '' : `：${first}`}`);
    return;
  }

  const text = (run.stdout ?? '').trim();
  if (text === '') {
    fail(`「${command}」没有输出任何字。`);
    return;
  }
  /*
   * The one line the host reads: the transcript, as text. Nothing else is
   * written — the application is the one that puts it into the entry
   * (`ADR-0036`).
   */
  process.stdout.write(JSON.stringify({ text }));
});

/**
 * Says why, and stops with a non-zero code — which is how the host learns that a
 * run failed and what to tell the user.
 *
 * @param message - One line a person can act on.
 */
function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
