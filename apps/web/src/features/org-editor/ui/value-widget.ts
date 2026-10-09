import { WidgetType } from '@codemirror/view';

/**
 * A value drawn as its shape rather than its spelling (`ADR-0257`).
 *
 * The one widget the values share: what a moment is said with, and which class
 * its shape carries, are decided by `previewSpans` (and, through it, by core's
 * `readValueSpans`), so this draws what it is handed and decides nothing. A
 * second widget per value kind would be a second place where "what does a
 * spoken moment look like" is answered.
 *
 * The class is a whole class name rather than a kind, because a chip's border
 * and a moment's tone live in `ORG_TOKEN_CLASSES`, which Tailwind reads by
 * scanning source — a computed class would not be in the stylesheet.
 */
export class ValueWidget extends WidgetType {
  private readonly text: string;
  private readonly className: string;

  /**
   * @param text - What to draw in place of the written form.
   * @param className - The class the drawn text carries.
   */
  constructor(text: string, className: string) {
    super();
    this.text = text;
    this.className = className;
  }

  /**
   * Two widgets are the same when they draw the same thing.
   *
   * CodeMirror compares decorations to decide whether a DOM node can be kept, so
   * a widget that always claimed to be new would rebuild the line on every
   * keystroke.
   *
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same value.
   */
  override eq(other: ValueWidget): boolean {
    return other.text === this.text && other.className === this.className;
  }

  /**
   * @returns The element to draw.
   */
  override toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = this.className;
    span.textContent = this.text;
    return span;
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * `false`, so a click reaches the editor and moves the caret — and a caret
   * inside the element is what brings its source back. Swallowing the click
   * would leave a value that cannot be edited by clicking it.
   *
   * @returns `false`, always.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
