import { LayoutTemplate } from 'lucide-react';
import { TEMPLATE_DIRECTORY } from '@orgdown/orgdown-core';
import type { TemplateSummary } from '../model/templates';

interface TemplateMenuProps {
  /** Templates to offer. */
  readonly templates: readonly TemplateSummary[];
  /** Uses one: expands it and puts it where the caret is. */
  readonly onSelect: (template: TemplateSummary) => void;
}

/**
 * The template picker (`F-OE-011`).
 *
 * Rendered in place rather than as a dialog, for the same reason the slash menu
 * is: the user is writing, and a modal would take the caret away from the field
 * the template is about to land in.
 *
 * An empty list still renders, and says where templates come from — an empty
 * menu with no explanation is how a feature stays undiscovered (`ADR-0019`).
 *
 * @param props - Component props.
 * @returns The rendered menu.
 */
const TemplateMenu = ({ templates, onSelect }: TemplateMenuProps) => (
  <ul
    aria-label="模板"
    className="mt-2 max-h-64 overflow-y-auto rounded-[12px] border border-border-subtle bg-bg-subtle py-1 shadow-overlay"
  >
    {templates.length === 0 ? (
      <li className="px-3 py-2 text-small text-text-disabled">
        还没有模板。在 <code className="font-mono">{TEMPLATE_DIRECTORY}/</code> 里放一个{' '}
        <code className="font-mono">.org</code> 文件，或者用一条记录的「存为模板」。
      </li>
    ) : (
      templates.map((template) => (
        <li key={template.path}>
          <button
            type="button"
            // Keep focus in the field so the caret never jumps.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(template)}
            className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-small text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
          >
            <LayoutTemplate aria-hidden="true" size={14} strokeWidth={1.6} />
            <span className="font-medium text-text-primary">{template.name}</span>
            {template.title !== null && (
              <span className="min-w-0 flex-1 truncate text-text-disabled">{template.title}</span>
            )}
          </button>
        </li>
      ))
    )}
  </ul>
);

export default TemplateMenu;
