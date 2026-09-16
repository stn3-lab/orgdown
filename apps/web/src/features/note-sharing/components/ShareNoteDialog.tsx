import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import Modal from '@/shared/components/Modal';
import { createShareBridge, type ShareLink, type ShareState } from '@/shared/api/share-bridge';
import { clientEnv } from '@/shared/config/env';
import Segmented from '@/shared/components/Segmented';

/** The deadlines the dialog offers, in the words the user reads. */
const EXPIRY_OPTIONS: readonly { readonly value: 'never' | '1' | '7' | '30'; readonly label: string }[] =
  [
    { value: 'never', label: '永久' },
    { value: '1', label: '1 天' },
    { value: '7', label: '7 天' },
    { value: '30', label: '30 天' },
  ];

/** Which expiry choice a date stands for, for the row's highlight. */
const expiryChoiceOf = (expiresAt: string | null): 'never' | '1' | '7' | '30' => {
  if (expiresAt === null) {
    return 'never';
  }
  const days = Math.round((Date.parse(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000));
  if (days <= 1) {
    return '1';
  }
  return days <= 7 ? '7' : '30';
};

interface ShareNoteDialogProps {
  /** Whether the dialog is on screen. */
  readonly open: boolean;
  /** The note being shared. */
  readonly slug: string;
  /** Its title, so the dialog says what is being published. */
  readonly title: string;
  /** Closes the dialog. */
  readonly onClose: () => void;
}

/**
 * Shares one note as a read-only page (`F-OI-004`).
 *
 * What the user has to know is three things, and the dialog says all three
 * because none of them can be guessed from a button:
 *
 * * the page is **read-only** and rendered by the exporter, so it looks like the
 *   export rather than like a second implementation of the note;
 * * the address is a **secret** — anyone who has it can read the note, which is
 *   why it is a long random token and why taking it back takes the page away;
 * * by default it works **on this machine only**. Letting the network reach it
 *   is a separate decision (`ADR-0050`), and the switch says so.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ShareNoteDialog = ({ open, slug, title, onClose }: ShareNoteDialogProps) => {
  const bridge = useMemo(() => createShareBridge(clientEnv.apiBaseUrl), []);
  const [state, setState] = useState<ShareState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // The links live with the service, so they are read when the dialog opens
  // rather than remembered here: a second copy would drift.
  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const answer = await bridge.list();
      if (cancelled) {
        return;
      }
      if ('error' in answer) {
        setError(answer.error);
        setState(null);
        return;
      }
      setError(null);
      setState(answer.state);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, bridge]);

  const link: ShareLink | undefined = state?.links.find((entry) => entry.slug === slug);
  const address = link === undefined ? null : (link.lanUrl ?? link.url);

  /**
   * Runs one change and adopts the state that came back.
   * @param change - What to ask the service to do.
   */
  const run = async (
    change: () => Promise<{ readonly state: ShareState } | { readonly error: string }>,
  ) => {
    setIsBusy(true);
    const answer = await change();
    setIsBusy(false);
    if ('error' in answer) {
      setError(answer.error);
      return;
    }
    setError(null);
    setState(answer.state);
    setCopied(false);
  };

  return (
    <Modal open={open} title="分享这篇笔记" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">分享《{title}》</h2>
      <p className="mt-2 text-small text-text-secondary">
        分享出去的是一张<strong className="font-medium text-text-primary">只读</strong>网页，
        由导出用的同一份渲染器生成：格式、列表、表格、图片都在，但谁也改不了你的文件。
      </p>

      {error !== null && <p className="mt-3 text-small text-functional-error">{error}</p>}

      {state === null && error === null && (
        <p className="mt-4 text-small text-text-disabled">正在问分享服务…</p>
      )}

      {state !== null && link === undefined && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            void run(() => bridge.publish(slug, { lan: state.lan.enabled }));
          }}
          className="mt-4 flex items-center gap-2 rounded-control bg-brand-primary px-3 py-2 text-small font-medium text-white transition-colors hover:bg-brand-primary-hover disabled:opacity-60"
        >
          <Link2 size={16} strokeWidth={1.75} />
          创建分享链接
        </button>
      )}

      {state !== null && link !== undefined && (
        <div className="mt-4">
          <p className="text-label text-text-secondary">把它发给谁，谁就能读这篇笔记</p>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-control bg-bg-ui px-2.5 py-1.5 text-small text-text-primary">
              {address}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(address ?? '').then(() => setCopied(true));
              }}
              className="flex items-center gap-1.5 rounded-control border border-border-subtle px-2.5 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              {copied ? <Check size={15} strokeWidth={1.75} /> : <Copy size={15} strokeWidth={1.75} />}
              {copied ? '已复制' : '复制'}
            </button>
          </div>

          <p className="mt-4 text-label text-text-disabled">
            {link.expiresAt === null
              ? '这个地址一直有效，直到你把它收回来。'
              : `这个地址将在 ${new Date(link.expiresAt).toLocaleString('zh-CN')} 失效。`}
          </p>
          <Segmented
            label="有效期"
            options={EXPIRY_OPTIONS}
            value={expiryChoiceOf(link.expiresAt)}
            onChange={(choice) => {
              void run(() =>
                bridge.publish(slug, {
                  expiresInDays: choice === 'never' ? null : Number(choice),
                }),
              );
            }}
          />

          <label className="mt-4 flex items-start gap-2.5 text-small text-text-secondary">
            <input
              type="checkbox"
              checked={state.lan.enabled}
              onChange={(event) => {
                void run(() => bridge.publish(slug, { lan: event.target.checked }));
              }}
              className="mt-0.5 h-4 w-4 accent-brand-primary"
            />
            <span>
              允许局域网访问
              <span className="mt-0.5 block text-label text-text-disabled">
                打开之后，同一个 Wi-Fi 里的手机也能打开这个地址
                {state.lan.address === null ? '（这台机器现在没有可用的网络地址）' : `：${state.lan.address}`}
                。这个开关是和订阅日历共用的，因为它问的是同一件事。
              </span>
            </span>
          </label>

          {/*
            Being found is a different question from being reachable
            (`ADR-0066`). Off unless the publisher says so: the address *is* the
            secret, and a page in a search result is a page whose secret has been
            spent. The switch says what turning it on cannot take back.
          */}
          <label className="mt-4 flex items-start gap-2.5 text-small text-text-secondary">
            <input
              type="checkbox"
              checked={link.indexable}
              onChange={(event) => {
                void run(() => bridge.publish(slug, { indexable: event.target.checked }));
              }}
              className="mt-0.5 h-4 w-4 accent-brand-primary"
            />
            <span>
              允许搜索引擎收录
              <span className="mt-0.5 block text-label text-text-disabled">
                默认不允许：地址本身就是秘密，被收录等于它已经被花掉了。关掉只会请对方删除，
                已经抓走的那一份能不能忘掉，不由我们决定。
              </span>
            </span>
          </label>

          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              const field = event.currentTarget.elements.namedItem('password');
              const typed = field instanceof HTMLInputElement ? field.value : '';
              void run(() => bridge.publish(slug, { password: typed === '' ? null : typed }));
            }}
          >
            <label className="text-label font-medium text-text-secondary" htmlFor="share-password">
              密码（可留空）
              <span className="mt-0.5 block font-normal text-text-disabled">
                {link.locked
                  ? '这一页现在需要密码；换个新密码会立刻生效，留空提交则取消密码。'
                  : '填一个密码，地址就不再是唯一的门槛。'}
              </span>
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="share-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder={link.locked ? '设置新密码，或留空取消' : '设置密码'}
                className="min-w-0 flex-1 rounded-control border border-border-subtle bg-transparent px-2.5 py-1.5 text-small text-text-primary outline-none placeholder:text-text-disabled"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-control border border-border-subtle px-2.5 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-60"
              >
                {link.locked ? '更新密码' : '设置密码'}
              </button>
            </div>
          </form>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              void run(() => bridge.revoke(slug));
            }}
            className="mt-4 text-small text-functional-error hover:underline disabled:opacity-60"
          >
            停止分享（这个地址立刻失效）
          </button>
        </div>
      )}
    </Modal>
  );
};

export default ShareNoteDialog;
