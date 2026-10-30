import { Annotation } from '@codemirror/state';
import { WidgetType, type EditorView } from '@codemirror/view';
import { toggleCheckboxOnLine, type OrgCheckbox } from '@orgdown/orgdown-core';
import {
  CHECKBOX_BOX_CLASS,
  CHECKBOX_TARGET_CLASS,
} from '@/shared/components/checkbox-geometry';

/**
 * Says a change came from ticking a box, not from typing.
 *
 * A tick is the whole of the edit: there is no cursor left in the text and
 * nothing more to type, so the surface that owns the file can write it at once
 * (`ADR-0289`). Without this, a tick made by a pointer that never entered the
 * editor would sit in the draft until something else blurred it.
 */
export const checkboxToggle = Annotation.define<boolean>();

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
    box.className = CHECKBOX_BOX_CLASS;

    /*
     * The same target the reading surface draws (`checkbox-geometry.ts`): one
     * geometry, so entering this line does not move the box (`ADR-0289`).
     */
    const target = document.createElement('label');
    target.className = CHECKBOX_TARGET_CLASS;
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
      view.dispatch({
        changes: { from: line.from, to: line.to, insert: next },
        annotations: checkboxToggle.of(true),
      });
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
