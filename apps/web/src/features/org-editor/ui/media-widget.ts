import { WidgetType } from '@codemirror/view';
import type { WidgetHost } from '../model/widget-host';

/**
 * A link to an attachment, drawn as the attachment (`F-CI-002`).
 *
 * The widget itself draws nothing: it hands its element to the editor, which
 * portals the application's own media component into it. That is what keeps a
 * screenshot a screenshot in the editor and in the reading surface, rather than
 * two renderers that drift.
 */
export class MediaWidget extends WidgetType {
  private readonly path: string;
  private readonly label: string | null;
  private readonly host: WidgetHost;

  /**
   * @param path - Workspace-relative attachment path.
   * @param label - Written description, or `null`.
   * @param host - Where the editor picks the element up.
   */
  constructor(path: string, label: string | null, host: WidgetHost) {
    super();
    this.path = path;
    this.label = label;
    this.host = host;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two stand for the same attachment.
   */
  override eq(other: MediaWidget): boolean {
    return other.path === this.path && other.label === this.label;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const wrapper = document.createElement('span');
    wrapper.className = 'relative inline-block max-w-full align-middle';
    const content = document.createElement('span');
    content.className = 'inline-block max-w-full';
    content.dataset.mediaWidgetContent = 'true';
    this.host.attach(content, { kind: 'media', path: this.path, label: this.label });
    wrapper.append(content);
    return wrapper;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    const content = node.querySelector<HTMLElement>('[data-media-widget-content]');
    if (content !== null) {
      this.host.detach(content);
    }
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * A picture belongs to the text and should place the caret where the link is.
   * The controls rendered inside it do not: a media player or a transcribed
   * action must receive its own pointer event instead of being treated as a
   * document gesture.
   *
   * @param event - Pointer event targeting the widget.
   * @returns `true` for native widget controls, `false` for the media surface.
   */
  override ignoreEvent(event: Event): boolean {
    const target = event.target;
    return (
      target instanceof Element &&
      target.closest('button, a, audio, video, input, select, textarea') !== null
    );
  }
}
