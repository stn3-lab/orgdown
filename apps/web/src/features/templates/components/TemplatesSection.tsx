import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { TEMPLATE_DIRECTORY } from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';
import OrgEditor from '@/features/org-editor/ui/OrgEditor';
import { DEFAULT_EDITOR_MODE } from '@/shared/lib/settings/editor-mode';
import {
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_NOTICE_CLASS,
} from '@/shared/components/layouts/PageFrame';
import SubSectionHead from '@/shared/components/settings/SubSectionHead';
import { useTemplates } from '../hooks/use-templates';
import {
  deleteTemplate,
  renameTemplate,
  saveTemplate,
  type TemplateSummary,
} from '../model/templates';
import { isImeComposing } from '@/shared/lib/dom/ime';

/**
 * The templates a workspace holds, and the two things you can do to one
 * (`F-OE-011` US-OE-011.2).
 *
 * Until this section existed, the answer to "where do I manage my templates" was
 * "open `.orgdown/templates/` in a file manager" — true, and not a product: the
 * files are ordinary Org files (`ADR-0019`) and a person using this application
 * from a phone or a browser has no such folder to open. What is manageable
 * **here** is what the files are: their names (a name *is* the file name) and
 * the fact that they exist.
 *
 * What is deliberately not here is a way to write a new one from scratch: a
 * template in this product begins as something you wrote and kept, and the
 * 「存为模板」 action is where that happens — next to the text, which is the only
 * place the text is.
 *
 * @returns The rendered section.
 */
const TemplatesSection = () => {
  const { storage, settings } = useWorkspace();
  const { templates, refresh } = useTemplates();
  /** The template being renamed, by path. */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  /** The template a delete has been asked for but not confirmed. */
  const [removing, setRemoving] = useState<string | null>(null);
  /**
   * The template being edited, by path, and the text as the editor holds it.
   *
   * The editor is the application's own (`ADR-0044`: live preview, folds, the
   * same keys), opened **in the row** rather than in a dialog on top of this one:
   * this screen is already a dialog, and a second one would have to decide what
   * `Escape` means while both are listening.
   */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  /**
   * Where the caret goes when a rename starts.
   *
   * Focus is moved with a ref rather than `autoFocus`: taking focus is a
   * deliberate response to a click here, and the attribute would also fire for
   * anybody whose screen reader is moving through the dialog (`jsx-a11y`).
   */
  const renameField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renaming !== null) {
      renameField.current?.focus();
      renameField.current?.select();
    }
  }, [renaming]);

  const save = (template: TemplateSummary): void => {
    void renameTemplate(storage, template.path, typed).then((result) => {
      if (!result.ok) {
        setNotice(result.reason);
        return;
      }
      setRenaming(null);
      setNotice(`已改名为「${typed.trim()}」；用它的时候菜单里就是这个名字。`);
      refresh();
    });
  };

  const drop = (template: TemplateSummary): void => {
    void deleteTemplate(storage, template.path).then((result) => {
      if (!result.ok) {
        setNotice(result.reason);
        return;
      }
      setRemoving(null);
      setNotice(`已删除「${template.name}」。已经用它写过的东西不受影响。`);
      refresh();
    });
  };

  /** Writes what the editor holds back into the template's file. */
  const keep = (template: TemplateSummary, text: string): void => {
    void saveTemplate(storage, template.name, text).then(() => {
      setEditing(null);
      setNotice(`已保存「${template.name}」——下次用它的时候就是这个样子。`);
      refresh();
    });
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>, template: TemplateSummary): void => {
    if (isImeComposing(event)) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      save(template);
    }
    if (event.key === 'Escape') {
      setRenaming(null);
    }
  };

  return (
    <section
      aria-label="模板"
      data-settings-surface="templates"
      className="mt-7 border-t border-border-toolbar pt-5"
    >
      <SubSectionHead
        title="模板"
        note={
          <>
            它们就是 <code className="font-mono">{TEMPLATE_DIRECTORY}/</code>
            里的普通 Org 文件，随时可以用别的程序改；这里列的是菜单会给出的那些。
          </>
        }
      />

      {templates !== undefined && templates.length === 0 && (
        <p className="mt-3 text-small text-text-secondary">
          还没有模板。写下要重复用的那一段，再从它的「更多操作」里选「存为模板」。
        </p>
      )}

      <ul className={`mt-3 ${PAGE_LEDGER_CLASS}`}>
        {(templates ?? []).map((template) => (
          <li key={template.path} className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {editing === template.path ? (
                  <span className="block truncate text-small text-text-primary">
                    正在编辑「{template.name}」
                  </span>
                ) : renaming === template.path ? (
                  <input
                    ref={renameField}
                    value={typed}
                    aria-label="模板新名字"
                    onChange={(event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value)}
                    onKeyDown={(event) => keyDown(event, template)}
                    className="w-full rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary outline-none focus:border-brand-primary"
                  />
                ) : (
                  <span className="block truncate text-small text-text-primary">{template.name}</span>
                )}
                <span className="mt-0.5 block truncate text-label text-text-disabled">
                  {template.title ?? '（空白模板）'}
                </span>
              </div>
              <span className="flex shrink-0 gap-1">
                {editing === template.path ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      setNotice('');
                    }}
                    className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                  >
                    取消
                  </button>
                ) : renaming === template.path ? (
                  <>
                    <button
                      type="button"
                      onClick={() => save(template)}
                      aria-label={`保存「${template.name}」的新名字`}
                      className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenaming(null)}
                      className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setNotice('');
                        setRemoving(null);
                        setEditing(template.path);
                        setDraft(template.text);
                      }}
                      aria-label={`编辑模板「${template.name}」`}
                      className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotice('');
                        setRemoving(null);
                        setRenaming(template.path);
                        setTyped(template.name);
                      }}
                      aria-label={`重命名模板「${template.name}」`}
                      className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      重命名
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotice('');
                        setRemoving(template.path);
                      }}
                      aria-label={`删除模板「${template.name}」`}
                      className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                    >
                      删除
                    </button>
                  </>
                )}
              </span>
            </div>

            {editing === template.path && (
              <div className="mt-2">
                <OrgEditor
                  value={draft}
                  mode={settings.editorMode ?? DEFAULT_EDITOR_MODE}
                  renderValues={settings.renderValues === true}
                  ariaLabel={`模板「${template.name}」的正文`}
                  onChange={setDraft}
                  onSave={(text) => {
                    keep(template, text);
                  }}
                  onCancel={() => {
                    setEditing(null);
                  }}
                />
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      keep(template, draft);
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-control bg-brand-primary px-4 text-ui font-medium text-white"
                  >
                    保存模板
                  </button>
                  <span className="text-label text-text-disabled">
                    {'普通 Org 文本：%^{问题} 会问，%<%Y-%m-%d> 到用的时候才变成日期。'}
                  </span>
                </div>
              </div>
            )}

            {removing === template.path && (
              <div className={`${PAGE_NOTICE_CLASS} mt-2`}>
                <p className="text-label text-functional-error">
                  删除会把 <code className="font-mono">{template.path}</code> 从工作区移除；已经用它写过的
                  东西不受影响，因为它用的时候就已经展开成文字了。
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => drop(template)}
                    className="rounded-full bg-functional-error px-3 py-1 text-label font-semibold text-white"
                  >
                    确认删除
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoving(null)}
                    className="rounded-full border border-border-default px-3 py-1 text-label font-semibold text-text-primary"
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {notice !== '' && (
        <p role="status" className="mt-2 text-small text-text-secondary">
          {notice}
        </p>
      )}
    </section>
  );
};

export default TemplatesSection;
