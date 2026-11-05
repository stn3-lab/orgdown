import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, CornerDownRight, Plus } from 'lucide-react';
import type {
  DocumentMetadata,
  DocumentMetadataEntry,
  DocumentMetadataScope,
} from '@orgdown/orgdown-core';
import type { MetadataDisplay } from '@/shared/lib/settings/metadata-display';

type MetadataEntry = DocumentMetadataEntry;

interface DocumentMetadataPanelProps {
  /** The document's metadata, in source order. */
  readonly metadata: DocumentMetadata;
  /** The workspace's default reading of the information. */
  readonly display: MetadataDisplay;
  /** Source line to bring into view, when the writing surface asked for it. */
  readonly focusLine?: number | null;
  /** Brings a source line back to the writing surface. */
  readonly onReveal?: ((line: number) => void) | undefined;
  /** Writes one known keyword or drawer property by its source line. */
  readonly onChange?:
    | ((line: number, value: string) => Promise<boolean> | boolean | void)
    | undefined;
  /** Inserts one field at the owner's canonical Org location. */
  readonly onAdd?:
    | ((
        scope: DocumentMetadataScope,
        key: string,
        value: string,
      ) => Promise<number | null> | number | null | void)
    | undefined;
}

interface MetadataField {
  readonly kind: 'field';
  readonly key: string;
  readonly value: string;
  readonly line: number;
  readonly sourceKind: 'keyword' | 'property';
  /** The drawer that owns a property, so the row can explain its source form. */
  readonly drawer?: string;
}

interface SourceItem {
  readonly kind: 'source';
  readonly entry: MetadataEntry;
}

type ScopeItem = MetadataField | SourceItem;

interface ScopeGroup {
  readonly scope: DocumentMetadataScope;
  readonly key: string;
  readonly entries: readonly MetadataEntry[];
}

/**
 * Stable identity for one scope.
 *
 * @param scope - Scope from the metadata reader.
 * @returns A string that does not depend on object identity.
 */
const scopeKey = (scope: DocumentMetadataScope): string =>
  scope.kind === 'document'
    ? 'document'
    : `heading:${String(scope.headingLine)}`;

/**
 * The line an entry starts on.
 *
 * @param entry - Keyword, drawer or comment.
 * @returns Zero-based source line.
 */
const startLineOf = (entry: MetadataEntry): number =>
  entry.kind === 'drawer' ? entry.startLine : entry.line;

/**
 * Whether a property drawer contains lines that are not property pairs.
 *
 * Those lines stay available as source instead of disappearing behind the
 * structured rows.
 *
 * @param entry - A known or unknown drawer.
 * @returns Whether the drawer needs a source fallback in structured mode.
 */
const hasUnstructuredDrawerLines = (entry: MetadataEntry): boolean => {
  if (entry.kind !== 'drawer') {
    return false;
  }
  const innerLineCount =
    entry.endLine === null
      ? Math.max(0, entry.lastLine - entry.startLine)
      : Math.max(0, entry.lastLine - entry.startLine - 1);
  return entry.name.toUpperCase() !== 'PROPERTIES' || innerLineCount !== entry.properties.length;
};

/**
 * Flattens known metadata into direct key/value rows without losing source.
 *
 * The only ordering is the file's own. Repeated keys are repeated rows, and a
 * properties drawer contributes one row per property.
 *
 * @param entries - Metadata in source order.
 * @returns Rows and source-only records in the same order.
 */
const itemsOf = (entries: readonly MetadataEntry[]): readonly ScopeItem[] => {
  const items: ScopeItem[] = [];

  for (const entry of entries) {
    if (entry.kind === 'keyword') {
      items.push({
        kind: 'field',
        key: entry.key,
        value: entry.value,
        line: entry.line,
        sourceKind: 'keyword',
      });
      continue;
    }

    if (entry.kind === 'drawer' && entry.name.toUpperCase() === 'PROPERTIES') {
      for (const property of entry.properties) {
        items.push({
          kind: 'field',
          key: property.key,
          value: property.value,
          line: property.lineIndex,
          sourceKind: 'property',
          drawer: entry.name,
        });
      }
      if (!hasUnstructuredDrawerLines(entry)) {
        continue;
      }
    }

    items.push({ kind: 'source', entry });
  }

  return items;
};

/**
 * One editable value, paired directly with the syntax the file uses.
 */
const FieldRow = ({
  field,
  onChange,
  onReveal,
}: {
  readonly field: MetadataField;
  readonly onChange?: DocumentMetadataPanelProps['onChange'];
  readonly onReveal?: ((line: number) => void) | undefined;
}) => {
  const [draft, setDraft] = useState(field.value);
  const [isEditing, setIsEditing] = useState(false);
  const skipCommit = useRef(false);
  const sourceLabel =
    field.sourceKind === 'keyword' ? `#+${field.key}:` : `:${field.key}:`;

  useEffect(() => {
    if (!isEditing) {
      setDraft(field.value);
    }
  }, [field.value, isEditing]);

  const commit = () => {
    if (skipCommit.current) {
      skipCommit.current = false;
      return;
    }
    setIsEditing(false);
    const next = draft.trim();
    if (next !== field.value) {
      void onChange?.(field.line, next);
    }
  };

  return (
    <div
      data-metadata-line={field.line}
      className="group/field grid min-w-0 grid-cols-[minmax(6.5rem,0.9fr)_minmax(4rem,1.1fr)_auto] items-start gap-2 rounded-[6px] px-2 py-1 hover:bg-bg-ui/70"
    >
      <span
        className="truncate pt-0.5 font-mono text-label text-text-secondary"
        title={
          field.drawer === undefined
            ? `${sourceLabel} 第 ${String(field.line + 1)} 行`
            : `${field.drawer} / ${sourceLabel} 第 ${String(field.line + 1)} 行`
        }
      >
        {sourceLabel}
      </span>
      <div className="min-w-0">
        {onChange === undefined ? (
          <span className="block break-words pt-0.5 text-small text-text-secondary">
            {field.value === '' ? '—' : field.value}
          </span>
        ) : (
          <input
            aria-label={`编辑 ${field.key}`}
            value={isEditing ? draft : field.value}
            placeholder="—"
            spellCheck={false}
            onFocus={() => {
              setDraft(field.value);
              setIsEditing(true);
            }}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                skipCommit.current = true;
                setDraft(field.value);
                setIsEditing(false);
                event.currentTarget.blur();
              }
            }}
            className="w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-small leading-relaxed text-text-secondary outline-none placeholder:text-text-disabled focus:bg-transparent focus:outline-none"
          />
        )}
      </div>
      {onReveal !== undefined && (
        <button
          type="button"
          aria-label={`定位 ${field.key}，第 ${String(field.line + 1)} 行`}
          onClick={() => onReveal(field.line)}
          className="flex h-5 items-center gap-0.5 rounded-[4px] px-0.5 font-mono text-label text-text-disabled opacity-60 transition-opacity hover:text-text-primary focus:opacity-100 group-hover/field:opacity-100"
        >
          L{field.line + 1}
          <CornerDownRight size={10} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

/**
 * Source lines with their real file line numbers.
 */
const SourceRecord = ({
  entry,
  isFocused,
  onReveal,
}: {
  readonly entry: MetadataEntry;
  readonly isFocused: boolean;
  readonly onReveal?: ((line: number) => void) | undefined;
}) => {
  const start = startLineOf(entry);
  const lines = entry.raw.split('\n');
  const isDrawer = entry.kind === 'drawer';
  const title = isDrawer ? `:${entry.name}:` : `源码第 ${String(start + 1)} 行`;

  if (!isDrawer) {
    return (
      <div
        data-metadata-line={start}
        className="group/source grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-1 rounded-[6px] px-2 py-1 hover:bg-bg-ui/70"
      >
        <span className="pt-0.5 text-right font-mono text-label text-text-disabled">
          L{start + 1}
        </span>
        <code className="min-w-0 whitespace-pre-wrap break-words font-mono text-label leading-relaxed text-text-secondary">
          {entry.raw}
        </code>
        {onReveal !== undefined && (
          <button
            type="button"
            aria-label={`定位第 ${String(start + 1)} 行`}
            onClick={() => onReveal(start)}
            className="rounded-[4px] p-0.5 text-text-disabled opacity-0 hover:text-text-primary focus:opacity-100 group-hover/source:opacity-100"
          >
            <CornerDownRight size={11} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <details
      open={isFocused ? true : undefined}
      data-metadata-line={start}
      className="group/source min-w-0 rounded-[6px] px-2 py-1 hover:bg-bg-ui/70"
    >
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-mono text-label text-text-secondary [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={10}
          strokeWidth={1.6}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open/source:rotate-90"
        />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span className="shrink-0 font-sans text-label text-text-disabled">
          {entry.closed ? `${String(lines.length)} 行` : '未闭合'}
        </span>
        <span className="shrink-0 text-label text-text-disabled">L{start + 1}</span>
        {onReveal !== undefined && (
          <button
            type="button"
            aria-label={`定位第 ${String(start + 1)} 行`}
            onClick={(event) => {
              event.preventDefault();
              onReveal(start);
            }}
            className="rounded-[4px] p-0.5 text-text-disabled hover:text-text-primary"
          >
            <CornerDownRight size={11} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )}
      </summary>
      <div className="mt-1 overflow-x-auto rounded-[5px] bg-bg-subtle/60 py-1">
        {lines.map((lineText, index) => (
          <div
            key={`${String(index)}:${lineText}`}
            data-metadata-line={start + index}
            className="grid grid-cols-[2.25rem_minmax(max-content,1fr)] gap-1 px-1"
          >
            <span className="text-right font-mono text-label text-text-disabled">
              L{start + index + 1}
            </span>
            <code className="whitespace-pre font-mono text-label leading-relaxed text-text-secondary">
              {lineText}
            </code>
          </div>
        ))}
      </div>
    </details>
  );
};

/**
 * One inline add form. It names the exact source form and owner before writing.
 */
const AddField = ({
  scope,
  onAdd,
}: {
  readonly scope: DocumentMetadataScope;
  readonly onAdd: NonNullable<DocumentMetadataPanelProps['onAdd']>;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [failure, setFailure] = useState(false);
  const keyRef = useRef<HTMLInputElement>(null);
  const isDocument = scope.kind === 'document';

  useEffect(() => {
    if (isOpen) {
      keyRef.current?.focus();
    }
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    setKey('');
    setValue('');
    setFailure(false);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="mx-2 mt-1 flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-label text-text-disabled hover:bg-bg-ui hover:text-text-secondary"
      >
        <Plus size={11} strokeWidth={1.7} aria-hidden="true" />
        添加字段
      </button>
    );
  }

  return (
    <form
      aria-label={isDocument ? '添加文稿信息' : `添加章节信息：${scope.title}`}
      className="mx-2 mt-1 rounded-[6px] bg-bg-subtle/70 px-2 py-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const normalizedKey = key.trim();
        if (!/^[A-Za-z0-9_-]+$/u.test(normalizedKey)) {
          setFailure(true);
          return;
        }
        setFailure(false);
        const write = async () => {
          const line = await onAdd(scope, normalizedKey, value);
          if (line === null) {
            setFailure(true);
            return;
          }
          close();
        };
        void write();
      }}
    >
      <div className="flex items-center gap-1.5">
        {!isDocument && <span className="font-mono text-label text-text-disabled">:</span>}
        {isDocument && <span className="font-mono text-label text-text-disabled">#+</span>}
        <input
          ref={keyRef}
          aria-label="字段名"
          value={key}
          placeholder="KEY"
          spellCheck={false}
          onChange={(event) => setKey(event.target.value)}
          className="min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 font-mono text-label uppercase text-text-secondary outline-none placeholder:normal-case placeholder:text-text-disabled focus:outline-none"
        />
        <span className="font-mono text-label text-text-disabled">:</span>
        <input
          aria-label="字段值"
          value={value}
          placeholder="值"
          spellCheck={false}
          onChange={(event) => setValue(event.target.value)}
          className="min-w-0 flex-[1.5] appearance-none border-0 bg-transparent p-0 text-label text-text-secondary outline-none placeholder:text-text-disabled focus:outline-none"
        />
      </div>
      <div className="mt-1 flex items-center gap-1">
        <span className="min-w-0 flex-1 truncate text-label text-text-disabled">
          {isDocument ? '写入文件头' : `写入「${scope.title}」属性`}
        </span>
        {failure && <span className="text-label text-functional-error">写不进去</span>}
        <button
          type="button"
          onClick={close}
          className="h-6 rounded-[5px] px-1.5 text-label text-text-disabled hover:bg-bg-ui hover:text-text-secondary"
        >
          取消
        </button>
        <button
          type="submit"
          className="h-6 rounded-[5px] bg-panel-surface px-2 text-label text-text-primary shadow-sm hover:bg-bg-ui"
        >
          添加
        </button>
      </div>
    </form>
  );
};

/**
 * One document or heading scope, with no semantic grouping inside it.
 */
const ScopeSection = ({
  group,
  view,
  focusLine,
  onReveal,
  onChange,
  onAdd,
}: {
  readonly group: ScopeGroup;
  readonly view: MetadataDisplay;
  readonly focusLine: number | null;
  readonly onReveal?: ((line: number) => void) | undefined;
  readonly onChange?: DocumentMetadataPanelProps['onChange'];
  readonly onAdd?: DocumentMetadataPanelProps['onAdd'];
}) => {
  const items = useMemo(() => itemsOf(group.entries), [group.entries]);
  const firstLine = Math.min(...group.entries.map(startLineOf));
  const lastLine = Math.max(
    ...group.entries.map((entry) => (entry.kind === 'drawer' ? entry.lastLine : entry.line)),
  );
  const fieldCount = items.filter((item) => item.kind === 'field').length;

  return (
    <section
      key={group.key}
      aria-label={
        group.scope.kind === 'document'
          ? '文稿信息'
          : `章节信息：${group.scope.title}`
      }
      className="min-w-0"
    >
      <h3 className="mb-1 flex items-baseline gap-2 px-2">
        <span className="min-w-0 flex-1 truncate text-label font-medium text-text-secondary">
          {group.scope.kind === 'document' ? '文稿' : group.scope.title}
        </span>
        <span className="shrink-0 font-mono text-label text-text-disabled">
          L{firstLine + 1}–{lastLine + 1}
        </span>
        <span className="shrink-0 tabular-nums text-label text-text-disabled">
          {fieldCount}
        </span>
      </h3>
      {view === 'source' ? (
        <div className="flex flex-col">
          {group.entries.map((entry) => (
            <SourceRecord
              key={`${entry.kind}:${String(startLineOf(entry))}`}
              entry={entry}
              isFocused={
                focusLine !== null &&
                focusLine >= startLineOf(entry) &&
                focusLine <= (entry.kind === 'drawer' ? entry.lastLine : entry.line)
              }
              onReveal={onReveal}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col">
          {items.map((item, index) =>
            item.kind === 'field' ? (
              <FieldRow
                key={`${item.sourceKind}:${String(item.line)}:${item.key}:${String(index)}`}
                field={item}
                onChange={onChange}
                onReveal={onReveal}
              />
            ) : (
              <SourceRecord
                key={`${item.entry.kind}:${String(startLineOf(item.entry))}`}
                entry={item.entry}
                isFocused={
                  focusLine !== null &&
                  focusLine >= startLineOf(item.entry) &&
                  focusLine <=
                    (item.entry.kind === 'drawer' ? item.entry.lastLine : item.entry.line)
                }
                onReveal={onReveal}
              />
            ),
          )}
        </div>
      )}
      {onAdd !== undefined && <AddField scope={group.scope} onAdd={onAdd} />}
    </section>
  );
};

/**
 * The document information margin.
 *
 * It reads as one direct key/value list. Document and heading scope remain
 * visible because they decide where an edit lands, while source syntax and line
 * numbers make every row traceable to the Org file.
 *
 * @param props - Component props.
 * @returns The flat metadata list.
 */
const DocumentMetadataPanel = ({
  metadata,
  display,
  focusLine = null,
  onReveal,
  onChange,
  onAdd,
}: DocumentMetadataPanelProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<MetadataDisplay>(display);
  const groups = useMemo(
    () =>
      metadata.scopes.flatMap((scope): ScopeGroup[] => {
        const key = scopeKey(scope);
        const entries = metadata.entries.filter((entry) => scopeKey(entry.scope) === key);
        return entries.length === 0 ? [] : [{ scope, key, entries }];
      }),
    [metadata.entries, metadata.scopes],
  );
  const fieldCount = useMemo(
    () => groups.reduce((total, group) => total + itemsOf(group.entries).length, 0),
    [groups],
  );

  useEffect(() => {
    setView(display);
  }, [display]);

  useEffect(() => {
    if (focusLine === null) {
      return;
    }
    const target = rootRef.current?.querySelector<HTMLElement>(
      `[data-metadata-line="${String(focusLine)}"]`,
    );
    const source = target?.closest<HTMLDetailsElement>('details');
    if (source !== null && source !== undefined) {
      source.open = true;
    }
    if (typeof target?.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center' });
    }
  }, [focusLine, groups, view]);

  if (groups.length === 0) {
    return <p className="px-2 py-1.5 text-small text-text-disabled">还没有文档信息</p>;
  }

  return (
    <div ref={rootRef} data-document-metadata className="flex flex-col gap-4 py-1">
      <div className="flex items-center gap-2 px-2">
        <span className="min-w-0 flex-1 text-label text-text-disabled">{fieldCount} 项</span>
        <div
          role="group"
          aria-label="信息显示方式"
          className="flex h-6 items-center rounded-[6px] bg-quiet-surface p-0.5"
        >
          <button
            type="button"
            aria-pressed={view === 'structured'}
            onClick={() => setView('structured')}
            className={`h-5 rounded-[4px] px-1.5 text-label ${
              view === 'structured'
                ? 'bg-panel-surface text-text-primary shadow-sm'
                : 'text-text-disabled hover:text-text-secondary'
            }`}
          >
            字段
          </button>
          <button
            type="button"
            aria-pressed={view === 'source'}
            onClick={() => setView('source')}
            className={`h-5 rounded-[4px] px-1.5 text-label ${
              view === 'source'
                ? 'bg-panel-surface text-text-primary shadow-sm'
                : 'text-text-disabled hover:text-text-secondary'
            }`}
          >
            源码
          </button>
        </div>
      </div>
      {groups.map((group) => (
        <ScopeSection
          key={group.key}
          group={group}
          view={view}
          focusLine={focusLine}
          onReveal={onReveal}
          onChange={onChange}
          onAdd={onAdd}
        />
      ))}
    </div>
  );
};

export default DocumentMetadataPanel;
