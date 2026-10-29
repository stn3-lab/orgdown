import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarClock, Check, FolderOpen, ShieldCheck, Sparkles, Waypoints } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { describeChord } from '@/features/journal-settings/model/capture-chord';
import Button from '@/shared/components/ui/Button';
import { shellWorkspace } from '@/shared/lib/storage';
import { markWelcomeSeen } from '@/shared/lib/settings/welcome';

/**
 * The first thing a new window says (`ADR-0280`).
 *
 * The application used to open on the timeline of an empty workspace, which
 * answered a question nobody had asked yet: there was writing to do and no
 * account of where the writing would go. This screen is that account — the
 * folder, the permissions, and the fact that the files stay plain text — and
 * then one action, because a welcome that asks for three decisions is a form.
 *
 * It stands **outside** the shell: there is no workspace to navigate yet, so
 * the rail, the card and the compact bar would all be destinations into an
 * empty place. What is drawn instead is one card on the plane, which is the
 * window the reader is about to work in.
 *
 * The screen is not a dead end after the first visit (`/welcome` stays
 * reachable): connected, it reports the folder and the permissions it has,
 * which is where somebody goes to check what OrgDown may touch.
 *
 * @returns The rendered welcome screen.
 */
const WelcomePage = () => {
  const { storage, isSovereign, canConnectDirectory, connectDirectory, settings } = useWorkspace();
  const navigate = useNavigate();
  const [isConnecting, setIsConnecting] = useState(false);

  /**
   * The desktop shell's global chords.
   *
   * Only the shell registers them (`ADR-0012` §7), so only the shell may
   * promise them: a browser reader told to press `⌘⇧I` anywhere would find
   * that it does nothing.
   */
  const chords =
    shellWorkspace() === null ? null : (settings.captureShortcuts ?? null);
  const blankChord = chords === null ? null : describeChord(chords.blank);
  const contextChord = chords === null ? null : describeChord(chords.context);

  const enter = (): void => {
    markWelcomeSeen();
    // `replace`: the welcome is not somewhere to come back to with the back key.
    navigate('/timeline', { replace: true });
  };

  const chooseFolder = (): void => {
    setIsConnecting(true);
    void connectDirectory().finally(() => {
      setIsConnecting(false);
    });
  };

  /** What the permission list says about reading and writing the folder. */
  const folderPermission = isSovereign ? '已允许' : canConnectDirectory ? '连接后允许' : '仅浏览器存储';

  return (
    <div className="app-canvas flex min-h-screen flex-col text-text-primary">
      {/*
        The window still has to be movable: the shell's chrome owns the drag
        region on every other route, and this screen is outside the shell.
      */}
      <div aria-hidden="true" data-window-drag className="h-[var(--app-toolbar-height)] shrink-0" />

      <main className="flex flex-1 items-center justify-center px-5 pb-8 pt-2 sm:px-8">
        <div className="w-full max-w-[1080px] rounded-content-card border border-border-content bg-bg-content shadow-content">
          <div className="grid gap-10 px-6 py-9 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(340px,0.92fr)] lg:items-center lg:gap-14 lg:px-14 lg:py-14">
            <div className="min-w-0">
              <p className="mb-12 flex items-center gap-3 text-[17px] font-semibold tracking-[-0.01em] text-text-primary">
                <span
                  aria-hidden="true"
                  className="grid size-8 place-items-center rounded-[9px] bg-brand-primary text-white"
                >
                  <Waypoints size={17} strokeWidth={1.7} />
                </span>
                OrgDown
              </p>

              <p className="mb-3.5 font-mono text-caption tracking-[0.08em] text-text-secondary">
                一条不会断的随记
              </p>
              <h1 className="font-content-serif text-[clamp(2.5rem,5.2vw,4rem)] font-medium leading-[1.06] tracking-[-0.035em] text-text-primary">
                先记下来。
                <br />
                <span className="text-brand-text">以后再想清楚。</span>
              </h1>
              <p className="mt-6 max-w-[34rem] font-content-serif text-lg leading-[1.7] text-text-secondary">
                你的随记、文稿和待办都留在一个本地文件夹里。没有账户，没有同步队列，
                也没有必须清空的收件箱。
              </p>

              <ul className="mt-10 flex flex-col gap-4">
                <li className="flex items-start gap-3">
                  <ShieldCheck size={17} strokeWidth={1.7} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-text" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="text-small font-medium text-text-primary">文件是你的</strong>
                    <small className="text-label leading-[1.5] text-text-secondary">
                      纯文本 Org，随时可以用别的工具打开。
                    </small>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Sparkles size={17} strokeWidth={1.7} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-text" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="text-small font-medium text-text-primary">智能先提议</strong>
                    <small className="text-label leading-[1.5] text-text-secondary">
                      改稿和整理都要经过你确认，不会直接写入。
                    </small>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Waypoints size={17} strokeWidth={1.7} aria-hidden="true" className="mt-0.5 shrink-0 text-brand-text" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="text-small font-medium text-text-primary">每一步都有来路</strong>
                    <small className="text-label leading-[1.5] text-text-secondary">
                      文稿和任务都能回到当初的记录。
                    </small>
                  </span>
                </li>
              </ul>

              {blankChord !== null && contextChord !== null && (
                <p className="mt-10 flex flex-wrap items-center gap-1.5 border-t border-border-toolbar pt-4 text-caption text-text-secondary">
                  <span>随时按</span>
                  <kbd className="rounded-[3px] border border-border-default bg-bg-subtle px-1.5 py-px font-mono text-caption">
                    {blankChord}
                  </kbd>
                  <span>记一条；选中文字按</span>
                  <kbd className="rounded-[3px] border border-border-default bg-bg-subtle px-1.5 py-px font-mono text-caption">
                    {contextChord}
                  </kbd>
                  <span>连出处一起记。</span>
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-3.5">
              <section
                aria-labelledby="welcome-start-title"
                className={`rounded-[var(--app-panel-radius)] border bg-bg-content p-7 shadow-card sm:p-8 ${
                  isSovereign ? 'border-brand-primary/40' : 'border-border-panel'
                }`}
              >
                <p className="font-mono text-caption tracking-[0.08em] text-text-secondary">
                  {isSovereign ? '工作区已就绪' : '第一次见面'}
                </p>
                <h2
                  id="welcome-start-title"
                  className="mt-2.5 font-content-serif text-[1.7rem] font-medium leading-[1.25] text-text-primary"
                >
                  {isSovereign ? '文件留在这个文件夹。' : '你的文件留在这个文件夹。'}
                </h2>

                {isSovereign ? (
                  <code className="mt-3 block truncate font-mono text-label text-text-secondary">
                    {storage.label}
                  </code>
                ) : (
                  <p className="mt-3 text-label leading-[1.65] text-text-secondary">
                    选择一个本地文件夹，OrgDown 只读写这里。没有云端账户，也没有隐藏的同步。
                  </p>
                )}

                <ul className="mt-4 border-t border-border-subtle">
                  <li className="flex items-center justify-between gap-4 border-b border-border-subtle py-2.5 text-small text-text-secondary">
                    <span className="flex items-center gap-2">
                      <Check size={14} strokeWidth={1.7} aria-hidden="true" className="text-brand-text" />
                      读写 Org 与 Markdown
                    </span>
                    <strong className="text-caption font-medium text-text-secondary">{folderPermission}</strong>
                  </li>
                  <li className="flex items-center justify-between gap-4 border-b border-border-subtle py-2.5 text-small text-text-secondary">
                    <span className="flex items-center gap-2">
                      <CalendarClock size={14} strokeWidth={1.7} aria-hidden="true" className="text-brand-text" />
                      日历与通知
                    </span>
                    <strong className="text-caption font-medium text-text-secondary">需要时再申请</strong>
                  </li>
                  <li className="flex items-center justify-between gap-4 border-b border-border-subtle py-2.5 text-small text-text-secondary">
                    <span className="flex items-center gap-2">
                      <Sparkles size={14} strokeWidth={1.7} aria-hidden="true" className="text-brand-text" />
                      本地 agent
                    </span>
                    <strong className="text-caption font-medium text-text-secondary">
                      由你按需连接
                    </strong>
                  </li>
                </ul>

                <div className="mt-6 flex flex-col gap-2">
                  {isSovereign ? (
                    <Button variant="primary" className="h-9 w-full" onClick={enter}>
                      进入随记
                      <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                    </Button>
                  ) : canConnectDirectory ? (
                    <>
                      <Button
                        variant="primary"
                        className="h-9 w-full"
                        disabled={isConnecting}
                        onClick={chooseFolder}
                      >
                        <FolderOpen size={15} strokeWidth={1.7} aria-hidden="true" />
                        {isConnecting ? '选择中…' : '选择文件夹'}
                      </Button>
                      <Button variant="secondary" className="h-9 w-full" onClick={enter}>
                        先不连接，直接开始
                      </Button>
                    </>
                  ) : (
                    <Button variant="primary" className="h-9 w-full" onClick={enter}>
                      开始使用
                      <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                    </Button>
                  )}
                </div>

                {!isSovereign && !canConnectDirectory && (
                  <p className="mt-3 text-caption leading-[1.55] text-text-disabled">
                    这个浏览器不能打开本地文件夹，内容会先放在浏览器存储里；清理站点数据时会一并删除。
                  </p>
                )}
              </section>

              <p className="text-center text-caption leading-[1.5] text-text-disabled">
                {settings.clipboardCapture === true
                  ? '不会上传，也不会创建账户。'
                  : '不会读取剪贴板，也不会在你没看见的时候写入文件。'}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default WelcomePage;
