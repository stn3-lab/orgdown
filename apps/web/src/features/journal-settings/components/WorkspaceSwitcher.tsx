import { useEffect, useState } from 'react';
import { FolderTree } from 'lucide-react';
import { shellWorkspace, type ShellWorkspace } from '@/shared/lib/storage';

/**
 * The other folders this installation has worked in (`F-OE-005` US3, `ADR-0252`).
 *
 * A person has more than one workspace — notes and a work vault, two projects —
 * and until now moving between them meant the folder dialog every time, or
 * opening the other one in a second window. The shell has remembered only the
 * **last** folder since `ADR-0039`; this is the list, and switching is one
 * press: the shell stops its service, starts it against the other folder and
 * reloads this window, which is the same path every other way of choosing a
 * folder already takes (`ADR-0149`, one place where the choice is made).
 *
 * Nothing here exists in a browser: a page's folder comes from the File System
 * Access picker and never becomes a path, so there is nothing to list and
 * nothing to switch to.
 *
 * @returns The switcher, or nothing at all outside the desktop shell.
 */
const WorkspaceSwitcher = () => {
  const shell = shellWorkspace();
  const [folders, setFolders] = useState<readonly ShellWorkspace[] | null>(null);
  const [current, setCurrent] = useState<ShellWorkspace | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  useEffect(() => {
    if (shell === null) {
      return;
    }
    let live = true;
    void shell
      .recent()
      .then((answer) => {
        if (live) {
          setFolders(answer.folders);
          setCurrent(answer.current);
        }
      })
      .catch(() => {
        if (live) {
          setFolders([]);
        }
      });
    return () => {
      live = false;
    };
  }, [shell]);

  if (shell === null) {
    return null;
  }

  const switchTo = async (path: string): Promise<void> => {
    setTrouble(null);
    const moved = await shell.switchTo(path);
    /*
     * The shell reloads the window when it moves, so the only answer worth
     * handling here is the one where nothing moved: a folder that is not there
     * any more.
     */
    if (moved === null) {
      setTrouble(`${path} 不在了（文件夹被移走或改名了？）。`);
    }
  };

  return (
    <div className="mt-3 border-t border-border-subtle pt-3">
      <p className="flex items-center gap-1.5 text-label font-medium text-text-secondary">
        <FolderTree size={13} strokeWidth={1.75} aria-hidden="true" />
        这个安装里用过的工作区
      </p>
      {folders === null ? (
        <p className="mt-1 text-label text-text-disabled">正在读取…</p>
      ) : folders.length <= 1 ? (
        <p className="mt-1 text-label text-text-disabled">
          只打开过这一个。用「选择本地文件夹」换一个，两个都会留在这里。
        </p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1">
          {folders.map((folder) => (
            <li key={folder.path} className="flex items-baseline justify-between gap-2">
              <span className="min-w-0">
                <span className="text-small text-text-primary">{folder.name}</span>
                <span className="ml-2 text-label text-text-disabled">{folder.path}</span>
              </span>
              {folder.path === current?.path ? (
                <span className="shrink-0 text-label text-text-disabled">现在这个</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void switchTo(folder.path);
                  }}
                  className="shrink-0 rounded-control px-2 py-1 text-label text-text-secondary transition-colors hover:bg-bg-subtle hover:text-text-primary"
                >
                  切换
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {trouble !== null && (
        <p role="status" className="mt-1 text-label text-functional-error">
          {trouble}
        </p>
      )}
      <p className="mt-1 text-label text-text-disabled">
        切换会把这个窗口和旁边的服务一起换过去；文件夹里的文件一个字都不动。
      </p>
    </div>
  );
};

export default WorkspaceSwitcher;
