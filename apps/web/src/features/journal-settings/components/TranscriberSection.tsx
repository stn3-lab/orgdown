import { useEffect, useState } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { PAGE_SETTINGS_SECTION_CLASS } from '@/shared/components/layouts/PageFrame';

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
    <section
      aria-label="转写"
      data-settings-surface="transcriber"
      className={PAGE_SETTINGS_SECTION_CLASS}
    >
      <h3 className="px-1 text-label font-medium text-text-secondary">转写</h3>
      <div className="mt-2 border-y border-border-subtle px-1 py-3">
        <p className="text-small text-text-secondary">
          录音的「转文字」用<strong className="text-text-primary">你本机的程序</strong>
          来跑：音频不出这台机器，也没有 API key。
        </p>
        <label className="mt-3 block">
          <span className="text-label text-text-secondary">程序</span>
          <input
            type="text"
            aria-label="转写程序"
            value={command}
            placeholder="whisper-cli"
            onChange={(event) => setCommand(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                save();
                event.currentTarget.blur();
              }
            }}
            className="mt-1 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-small text-text-primary"
          />
        </label>
        <label className="mt-2 block">
          <span className="text-label text-text-secondary">参数</span>
          <input
            type="text"
            aria-label="转写参数"
            value={args}
            placeholder="-f {file} --output-txt -l zh"
            onChange={(event) => setArgs(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                save();
                event.currentTarget.blur();
              }
            }}
            className="mt-1 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-small text-text-primary"
          />
        </label>
        <p className="mt-2 text-label text-text-secondary">
          <code>{'{file}'}</code> 会换成录音文件的路径；留空表示没有参数。程序要打印文本到标准输出
          ——只写文件的工具用一个两行脚本把它 <code>cat</code> 出来。改完点别处或按回车保存，
          清空程序就表示不配置（下次录音还是会说「还没有选转写程序」）。
        </p>
      </div>
    </section>
  );
};

export default TranscriberSection;
