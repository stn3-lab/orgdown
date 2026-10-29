import { useEffect, useState } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { isImeComposing } from '@/shared/lib/dom/ime';

/**
 * Which program turns a recording into text (`F-CI-005`, `ADR-0164`).
 *
 * The recording's own button used to answer 「没有配置转写程序」 with no way to
 * fix it: the program was named by an environment variable read when the bridge
 * started, which somebody who installed the application cannot set. The choice
 * is a workspace setting now, the bridge reads the same file per request, and
 * this is where the user writes it.
 *
 * Two fields, saved when the fields are left (or on Enter) rather than on every
 * keystroke: each character of a command would otherwise be a write to the
 * workspace file, and a half-typed program is a program that fails.
 *
 * @returns The rendered section.
 */
const TranscriberSection = () => {
  const { settings, updateSettings } = useWorkspace();
  const savedCommand = settings.transcriber?.command ?? '';
  const savedArgs = settings.transcriber?.args ?? '';
  const [command, setCommand] = useState(savedCommand);
  const [args, setArgs] = useState(savedArgs);

  /*
   * The settings file can change under this dialog — another window, a text
   * editor, a folder that synced — so the fields follow it. **Except while
   * somebody is typing into them**, which is not a detail: saving one field
   * writes both, so following the save would wipe whatever is half-typed in the
   * other one (the probe caught exactly that: a command saved on blur reset the
   * arguments being entered beside it).
   */
  const edited = command !== savedCommand || args !== savedArgs;
  useEffect(() => {
    if (edited) {
      return;
    }
    setCommand(savedCommand);
    setArgs(savedArgs);
  }, [savedCommand, savedArgs, edited]);

  const save = (): void => {
    const wanted = command.trim();
    const wantedArgs = args.trim();
    if (wanted === savedCommand && wantedArgs === savedArgs) {
      return;
    }
    void updateSettings({
      transcriber: wanted === '' ? null : { command: wanted, args: wantedArgs },
    });
  };

  return (
    <section aria-label="转写" data-settings-surface="transcriber" className="mt-4">
      <div>
        <label className="flex flex-col gap-2.5 border-b border-border-subtle py-[18px] sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-7">
          <span className="min-w-0">
            <span className="block text-ui font-medium text-text-primary">程序</span>
            <span className="mt-1 block text-caption text-text-secondary">
              把文本打印到标准输出；清空表示不配置。
            </span>
          </span>
          <input
            type="text"
            aria-label="转写程序"
            value={command}
            placeholder="whisper-cli"
            onChange={(event) => setCommand(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (isImeComposing(event)) {
                return;
              }
              if (event.key === 'Enter') {
                save();
                event.currentTarget.blur();
              }
            }}
            className="h-8 w-full rounded-[8px] border border-border-default bg-bg-subtle px-2.5 font-mono text-label text-text-primary sm:w-[260px]"
          />
        </label>
        <label className="flex flex-col gap-2.5 border-b border-border-subtle py-[18px] last:border-b-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-7">
          <span className="min-w-0">
            <span className="block text-ui font-medium text-text-primary">参数</span>
            <span className="mt-1 block text-caption text-text-secondary">
              <code>{'{file}'}</code> 会换成录音路径；留空表示不带参数。
            </span>
          </span>
          <input
            type="text"
            aria-label="转写参数"
            value={args}
            placeholder="-f {file} --output-txt -l zh"
            onChange={(event) => setArgs(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (isImeComposing(event)) {
                return;
              }
              if (event.key === 'Enter') {
                save();
                event.currentTarget.blur();
              }
            }}
            className="h-8 w-full rounded-[8px] border border-border-default bg-bg-subtle px-2.5 font-mono text-label text-text-primary sm:w-[260px]"
          />
        </label>
      </div>
    </section>
  );
};

export default TranscriberSection;
