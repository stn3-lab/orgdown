import { WidgetType } from '@codemirror/view';

/**
 * The name of a folded block, where its opening marker was (`ADR-0048`).
 *
 * `#+BEGIN_SRC python` becomes a small label saying `SRC · python`: the marker
 * is punctuation, but which block this is and what language it holds is
 * information the reader wants while looking at the code. It is the editor's
 * own affordance — the reading surface draws a panel instead, because there the
 * text is not being edited and needs no handle.
 */
export class BlockLabelWidget extends WidgetType {
  private readonly name: string;
  private readonly argument: string;

  /**
   * @param name - The block's name, upper-cased by the reader.
   * @param argument - What followed it, e.g. `python`; empty when nothing did.
   */
  constructor(name: string, argument: string) {
    super();
    this.name = name;
    this.argument = argument;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two say the same thing.
   */
  override eq(other: BlockLabelWidget): boolean {
    return other.name === this.name && other.argument === this.argument;
  }

  /**
   * @returns The label.
   */
  override toDOM(): HTMLElement {
    const label = document.createElement('span');
    /*
     * The name is upper-cased by the reader (`SRC`), the argument is not: a
     * language is written the way its author writes it, `python` and `Python`
     * being two different things to the people who care.
     */
    label.className =
      'inline-block rounded-[3px] bg-bg-ui px-1.5 py-0.5 text-label tracking-wide text-text-secondary';
    label.textContent = this.argument === '' ? this.name : `${this.name} · ${this.argument}`;
    return label;
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * @returns `false`: a click on the label is a click in the text, so the caret
   *   lands in the block and its markers come back.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
