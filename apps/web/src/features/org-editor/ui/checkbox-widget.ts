import { WidgetType, type EditorView } from '@codemirror/view';
import { toggleCheckboxOnLine, type OrgCheckbox } from '@orgdown/orgdown-core';

/**
 * A checkbox in live preview: something that can be ticked (`F-TPM-001`).
 *
 * The reading surface has drawn a real checkbox for a while, and the editor
 * drew `[ ]` — the one place where the two surfaces disagreed about what a task
 * line is. Ticking this writes Org's own character back into the document
 * through the same helper the reading surface uses, so there is one rule for
 * what "done" means (`ADR-0044`).
 */
export class OrgCheckboxWidget extends WidgetType {
  /** Absolute position of the checkbox marker in the document. */
  private readonly at: number;
  private readonly state: OrgCheckbox;

  /**
   * @param at - Position of the marker, so the line can be found again even
   *   after edits above it moved it.
   * @param state - What the box currently says.
   */
  constructor(at: number, state: OrgCheckbox) {
    super();
    this.at = at;
    this.state = state;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same box in the same place.
   */
  override eq(other: OrgCheckboxWidget): boolean {
    return other.at === this.at && other.state === this.state;
  }

  /**
   * @param view - The editor, so a click can write.
   * @returns The control.
   */
  override toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = this.state === 'done';
    // Half-done is a state Org writes as `[-]`, and the browser has a control
    // for it that is not a second widget.
    box.indeterminate = this.state === 'partial';
    box.setAttribute('aria-label', '切换任务状态');
    box.className = 'h-3.5 w-3.5 cursor-pointer accent-brand-primary';

    /*
     * 14px of box inside a 24px label: the same rule as the reading surface,
     * and the reason is the same — an `<input>` is replaced, so an `::after`
     * ring would never be painted or hit (`ADR-0225`).
     */
    const target = document.createElement('label');
    target.className =
      'relative z-10 mr-1.5 -my-[5px] inline-grid size-6 place-items-center align-middle cursor-pointer';
    target.append(box);

    /*
     * Pressing the box must not take the caret out of the text: a blur would
     * read as "the user left the field" and save the entry out from under them.
     */
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('change', () => {
      /*
       * The line is found from the position rather than remembered, because
       * edits above it move it — and CodeMirror has already mapped this
       * position through those edits for us.
       */
      const line = view.state.doc.lineAt(this.at);
      const next = toggleCheckboxOnLine(line.text, 0);
      if (next === line.text) {
        return;
      }
      view.dispatch({ changes: { from: line.from, to: line.to, insert: next } });
    });

    return target;
  }

  /**
   * Whether CodeMirror should handle events aimed at this element.
   *
   * @returns `true`: the control handles its own clicks, and an editor that
   *   also tried to would fight it for every tick.
   */
  override ignoreEvent(): boolean {
    return true;
  }
}
