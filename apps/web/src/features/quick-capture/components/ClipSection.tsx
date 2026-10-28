import { useCallback, useEffect, useState } from 'react';
import { Bookmark, RefreshCw } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import CopyButton from '@/shared/components/CopyButton';
import {
  PAGE_NOTICE_CLASS,
  PAGE_SETTINGS_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';
import { CLIP_TOKEN_FILE, clipBookmarklet, newClipToken } from '../model/clip-bookmarklet';

/**
 * Clipping a page from a browser (`F-CI-002` US-CI-002.3, `ADR-0249`).
 *
 * The bridge has answered `POST /clip` for a **page** since `ADR-0249`, and what
 * it needs is a token in the workspace (`.orgdown/clip-token`). This section is
 * where that token comes from and where the bookmarklet is written out — because
 * a feature whose setup is "write a 32-character secret by hand" is a feature
 * nobody uses.
 *
 * Deleting the file closes the door, so the section can also replace the token:
 * a bookmarklet that was shared by accident stops working the moment the token
 * changes, and the old address is then just a bookmark that says so.
 *
 * @returns The section, for the settings dialog.
 */
const ClipSection = () => {
  const { storage } = useWorkspace();
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<'reading' | 'ready' | 'unavailable'>('reading');

  useEffect(() => {
    let live = true;
    void storage
      .readText(CLIP_TOKEN_FILE)
      .then((text) => {
        if (!live) {
          return;
        }
        const found = (text ?? '').trim();
        setToken(found === '' ? null : found);
        setStatus('ready');
      })
      .catch(() => {
        if (live) {
          setStatus('unavailable');
        }
      });
    return () => {
      live = false;
    };
  }, [storage]);

  /** Writes a fresh token, which is also what closes the old door. */
  const generate = useCallback(async (): Promise<void> => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const created = newClipToken(bytes);
    await storage.writeText(CLIP_TOKEN_FILE, `${created}\n`);
    setToken(created);
    setStatus('ready');
  }, [storage]);

  const bookmarklet = token === null ? null : clipBookmarklet(window.location.origin, token);

  return (
    <section
      aria-label="剪藏"
      data-settings-surface="clip"
      className={PAGE_SETTINGS_SECTION_CLASS}
    >
      <h3 className="flex items-center gap-1.5 px-1 text-label font-medium text-text-secondary">
        <Bookmark size={14} />
        剪藏
      </h3>
      <p className="mt-1 px-1 text-label text-text-disabled">
        在浏览器里把正在看的页面（或选中的一段）剪进随记。做法是一个书签：把它拖到书签栏，
        在任何一个页面按一下，这一页的地址、标题和选中的文字就落到今天的随记里。
        应用要开着——书签是给这台机器上的应用发消息，不出门。
      </p>

      {status === 'unavailable' && (
        <p className="mt-2 px-1 text-label text-functional-error">
          这个工作区读不了剪藏令牌（换成文件夹的工作区再试）。
        </p>
      )}

      {status === 'ready' && bookmarklet === null && (
        <div className={`${PAGE_NOTICE_CLASS} mt-3`}>
          <p className="text-small text-text-secondary">还没有剪藏书签。</p>
          <button
            type="button"
            onClick={() => {
              void generate();
            }}
            className="mt-2 rounded-control bg-brand-primary px-3 py-1 text-label font-medium text-white"
          >
            生成剪藏书签
          </button>
        </div>
      )}

      {bookmarklet !== null && (
        <div className="mt-3 border-y border-border-subtle py-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-small text-text-primary">把这段拖到书签栏</span>
            <span className="flex shrink-0 items-center gap-1">
              <CopyButton text={bookmarklet} noun="这个书签" />
              <button
                type="button"
                onClick={() => {
                  void generate();
                }}
                title="换一个令牌：旧书签立刻失效（它的地址没有用了）"
                className="flex items-center gap-1 rounded-control px-2 py-1 text-label text-text-disabled transition-colors hover:bg-bg-subtle hover:text-text-primary"
              >
                <RefreshCw size={13} />
                换一个
              </button>
            </span>
          </div>
          {/*
            Shown as text, never as a link: a `javascript:` address clicked
            *inside this application* would run against this application's own
            page, which is not what it is for.
          */}
          <textarea
            readOnly
            aria-label="剪藏书签"
            value={bookmarklet}
            rows={3}
            className="mt-2 w-full resize-none rounded-control border border-border-default bg-bg-subtle px-2 py-1 font-mono text-label text-text-secondary"
          />
          <p className="mt-1 text-label text-text-disabled">
            拖不动的话：新建一个书签，把上面这一整段粘到「网址」里，名字随便取。
            「换一个」会让旧书签立刻失效。
          </p>
        </div>
      )}
    </section>
  );
};

export default ClipSection;
