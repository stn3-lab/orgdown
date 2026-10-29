import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import Modal from '@/shared/components/Modal';
import type { PublishedFeeds } from '@/shared/api/calendar-bridge';
import { isImeComposing } from '@/shared/lib/dom/ime';

/** What the subscription is doing, as the page can tell it. */
export interface SubscriptionStatus {
  /** Whether this is bad news the user should act on. */
  readonly isError: boolean;
  /** The line itself. */
  readonly text: string;
}

interface CalendarSubscriptionDialogProps {
  /** Whether the dialog is on screen. */
  readonly open: boolean;
  /** The address the workspace holds, or `null` when nothing is subscribed. */
  readonly url: string | null;
  /** What the last read said, when there is something to say. */
  readonly status: SubscriptionStatus | null;
  /** What this workspace offers to a subscriber, or `null` while that is unknown. */
  readonly published: PublishedFeeds | null;
  /** Turns publishing on, off, or over. */
  readonly onPublish: (input: {
    readonly enabled: boolean;
    readonly rotate?: boolean;
    readonly lan?: boolean;
  }) => void;
  /** Saves the address, or clears it when given `null`. */
  readonly onSave: (url: string | null) => void;
  /** Closes without saving. */
  readonly onClose: () => void;
}

/**
 * The dialog that points the calendar at somebody else's calendar.
 *
 * One field, because there is only one thing to decide: which address. The rest
 * of the dialog is the two facts a user cannot guess — a subscription is
 * **read-only**, so nothing of theirs is changed and nothing of the other
 * calendar's is copied into their files (`ADR-0037`), and the reading happens
 * through the local bridge, because a page cannot fetch another origin.
 *
 * The status lives here rather than in a toast: an address that failed is an
 * address to fix, and the field it was typed into is the only place that makes
 * sense.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const CalendarSubscriptionDialog = ({
  open,
  url,
  status,
  published,
  onPublish,
  onSave,
  onClose,
}: CalendarSubscriptionDialogProps) => {
  const [draft, setDraft] = useState(url ?? '');
  const [copied, setCopied] = useState<string | null>(null);

  /*
   * The field follows the workspace rather than the other way round: opening the
   * dialog shows the address that is actually in use, not the last thing that
   * was typed before the user changed their mind.
   */
  useEffect(() => {
    if (open) {
      setDraft(url ?? '');
    }
  }, [open, url]);

  const commit = (): void => {
    onSave(draft.trim() === '' ? null : draft.trim());
    onClose();
  };

  /**
   * Copies an address, and says so for a moment.
   *
   * The address is the secret here, so it is shown in a field that can be
   * selected by hand as well as copied by button: a browser that refuses the
   * clipboard permission must not be the thing that stops somebody subscribing.
   */
  const copy = (address: string): void => {
    void navigator.clipboard?.writeText(address).then(
      () => setCopied(address),
      () => setCopied(null),
    );
  };

  return (
    <Modal open={open} title="订阅日历" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">订阅日历</h2>
      <p className="mt-2 text-small text-text-secondary">
        填入一个日历订阅地址（<span className="font-mono text-label">.ics</span>）。它作为<strong>只读</strong>来源显示在日历里，
        不会写进你的文件，也不会被改动 —— 订阅是视图，不是存储。
      </p>

      <label className="mt-4 block">
        <span className="text-label font-medium text-text-secondary">订阅地址</span>
        <input
          type="url"
          value={draft}
          placeholder="https://example.com/work.ics"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (isImeComposing(event)) {
              return;
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
          }}
          className="mt-1 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
        />
      </label>

      {status !== null && (
        <p
          role={status.isError ? 'alert' : 'status'}
          className={`mt-2 text-small ${status.isError ? 'text-functional-error' : 'text-text-secondary'}`}
        >
          {status.text}
        </p>
      )}

      <p className="mt-4 text-label text-text-disabled">
        订阅由本地 agent 桥接去读，所以地址要能从这台机器访问；如果提示连不上，先运行
        <span className="ml-1 font-mono">pnpm --filter @orgdown/api dev</span>。
      </p>

      {/*
        The other direction, in the same dialog because it is the same decision:
        a subscription is an address somebody gave you, and publishing is an
        address you give out. Both are the calendar crossing the machine's edge.
      */}
      <section className="mt-6 border-t border-border-subtle pt-4">
        <h3 className="text-label font-medium text-text-secondary">让别人订阅 OrgDown</h3>
        {published === null ? (
          <p className="mt-2 text-small text-text-secondary">正在读发布地址…</p>
        ) : published.enabled ? (
          <>
            <p className="mt-2 text-small text-text-secondary">
              每个来源一个地址，粘进 Apple 日历（文件 ▸ 新建日历订阅）或 Outlook 即可。地址本身就是秘密：
              谁拿到它，谁就能读到这个日历。
            </p>
            {/*
              The switch is the service's, so the buttons say what they will do
              to it — and when the token came from the environment, there is
              nothing here to press: the operator's override wins, and pretending
              otherwise would make this screen lie about the one thing it is for.
            */}
            <div className="mt-2 flex items-center gap-2">
              {published.source === 'env' ? (
                <p className="text-label text-text-disabled">
                  这份服务是用启动参数 <span className="font-mono">ORGDOWN_CALENDAR_TOKEN</span> 打开的，
                  应用里改不了它；要关就换掉那个参数再启动。
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onPublish({ enabled: true, rotate: true })}
                    className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                  >
                    换一组地址
                  </button>
                  <button
                    type="button"
                    onClick={() => onPublish({ enabled: false })}
                    className="rounded-full px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-functional-error"
                  >
                    关闭发布
                  </button>
                </>
              )}
            </div>
            <ul className="mt-3 space-y-2">
              {published.feeds.map((feed) => (
                <li key={feed.source}>
                  <p className="text-small text-text-primary">{feed.name}</p>
                  <p className="text-label text-text-disabled">{feed.description}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      readOnly
                      aria-label={`${feed.name} 的地址`}
                      value={feed.url}
                      onFocus={(event) => event.currentTarget.select()}
                      className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-subtle px-2 py-1 font-mono text-label text-text-secondary"
                    />
                    <button
                      type="button"
                      aria-label={`复制 ${feed.name} 的地址`}
                      onClick={() => copy(feed.url)}
                      className="flex shrink-0 items-center gap-1 rounded-full border border-border-default px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                    >
                      {copied === feed.url ? (
                        <>
                          <Check size={12} aria-hidden="true" /> 已复制
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden="true" /> 复制
                        </>
                      )}
                    </button>
                  </div>
                  {/*
                    The same feed, reached the other way (`ADR-0037` §4): the
                    address a phone pastes. Shown only when the network switch is
                    on, because a URL that cannot work is worse than none.
                  */}
                  {feed.lanUrl !== undefined && (
                    <div className="mt-1 flex items-center gap-2">
                      <span className="shrink-0 text-label text-text-disabled">局域网</span>
                      <input
                        readOnly
                        aria-label={`${feed.name} 的局域网地址`}
                        value={feed.lanUrl}
                        onFocus={(event) => event.currentTarget.select()}
                        className="min-w-0 flex-1 rounded-control border border-border-subtle bg-bg-subtle px-2 py-1 font-mono text-label text-text-secondary"
                      />
                      <button
                        type="button"
                        aria-label={`复制 ${feed.name} 的局域网地址`}
                        onClick={() => copy(feed.lanUrl as string)}
                        className="flex shrink-0 items-center gap-1 rounded-full border border-border-subtle px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                      >
                        {copied === feed.lanUrl ? (
                          <>
                            <Check size={12} aria-hidden="true" /> 已复制
                          </>
                        ) : (
                          <>
                            <Copy size={12} aria-hidden="true" /> 复制
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-label text-text-disabled">
              默认只绑本机（127.0.0.1）：这个窗口和这台机器上的日历程序能读。
            </p>
            {/*
              The network switch (`ADR-0037` §4). Off unless asked for, and even
              when it is on it opens exactly one thing: a read-only feed behind
              the same token. Saying that here is the point — the user is being
              asked to widen who can reach this machine.
            */}
            <label className="mt-3 flex items-start gap-2 text-small text-text-secondary">
              <input
                type="checkbox"
                aria-label="允许局域网访问日历订阅"
                checked={published.lan.enabled}
                onChange={(event) => {
                  onPublish({ enabled: true, lan: event.target.checked });
                }}
                className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
              />
              <span>
                让同一个局域网里的设备订阅
                <span className="mt-0.5 block text-label text-text-disabled">
                  打开后，服务会监听所有网卡，手机/平板可以订阅下面的地址，也能打开你分享出去的文稿页面。
                  <strong className="font-medium">只开放只读的已发布内容</strong>
                  ：它们仍然需要地址里的 token；agent、捕捉、写入这些接口依旧只接受本机请求。
                  地址就是凭证，别贴到公开的地方。
                </span>
              </span>
            </label>
            {published.lan.enabled && published.lan.address === null && (
              <p className="mt-1 text-label text-functional-error">
                这台机器现在没有网络地址（没连 Wi-Fi 或有线），所以没有可给的局域网地址。
              </p>
            )}
          </>
        ) : (
          <>
            <p className="mt-2 text-small text-text-secondary">
              发布默认是关的：地址谁拿到谁就能读，所以由你决定什么时候有它。打开之后，每个来源会有一个地址，
              地址记在这份工作区的 <span className="font-mono text-label">.orgdown/calendar.json</span> 里。
            </p>
            <button
              type="button"
              onClick={() => onPublish({ enabled: true })}
              className="mt-2 inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
            >
              打开发布
            </button>
            <p className="mt-2 text-label text-text-disabled">
              需要 <span className="font-mono">ORGDOWN_WORKSPACE</span> 指向这份工作区；
              如果桥接说不知道工作区在哪，就是它没被指过。
            </p>
          </>
        )}
      </section>

      <div className="mt-5 flex items-center justify-end gap-2">
        {url !== null && (
          <button
            type="button"
            onClick={() => {
              onSave(null);
              onClose();
            }}
            className="mr-auto inline-flex h-8 items-center rounded-[8px] px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-functional-error"
          >
            解除订阅
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center rounded-[8px] px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          取消
        </button>
        <button
          type="button"
          onClick={commit}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
        >
          保存
        </button>
      </div>
    </Modal>
  );
};

export default CalendarSubscriptionDialog;
