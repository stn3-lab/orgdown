import { WidgetType } from '@codemirror/view';

/**
 * A list item's marker, drawn as a bullet (`ADR-0053`).
 *
 * The reading surface draws `•` for `-`, `+` and `1)`-shaped items, so the
 * editor drawing the marker characters was the last place the two surfaces
 * disagreed about the same line. An ordered marker is not replaced: `3.` is a
 * number somebody chose, and the reading surface keeps it too.
 */
export class BulletWidget extends WidgetType {
  /**
   * @returns Whether the two bullets are the same thing, which they always are:
   *   this widget holds nothing.
   */
  override eq(): boolean {
    return true;
  }

  /**
   * @returns The bullet.
   */
  override toDOM(): HTMLElement {
    const bullet = document.createElement('span');
    // Quiet, like the reading surface's bullet: punctuation, not content.
    bullet.className = 'select-none text-text-disabled';
    bullet.textContent = '•';
    // Decoration for the eye: a screen reader reads the item, not its marker.
    bullet.setAttribute('aria-hidden', 'true');
    return bullet;
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * @returns `false`: a click on the bullet is a click in the text, so the caret
   *   lands on the item and its `-` comes back.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
