import { WidgetType } from '@codemirror/view';
import type { VideoEmbed } from '@orgdown/orgdown-core';
import type { WidgetHost } from '../model/widget-host';

/**
 * A video address, drawn as the card the reading surface draws (`F-OE-006`).
 *
 * The widget itself draws nothing: it hands its element to the editor, which
 * portals the same `VideoEmbed` component into it that the reading surface uses.
 * Two renderers for one rule is how a card that plays in one place becomes a
 * link in another; there is one, and both hosts ask it.
 */
export class EmbedWidget extends WidgetType {
  private readonly embed: VideoEmbed;
  private readonly host: WidgetHost;

  /**
   * @param embed - The video the address names.
   * @param host - Where the editor picks the element up.
   */
  constructor(embed: VideoEmbed, host: WidgetHost) {
    super();
    this.embed = embed;
    this.host = host;
  }

  /**
   * The summary card is a fixed, compact shape before it is played.
   *
   * @returns Approximate card and caption height.
   */
  override get estimatedHeight(): number {
    return 112;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two stand for the same video.
   */
  override eq(other: EmbedWidget): boolean {
    return other.embed.url === this.embed.url;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('span');
    node.className = 'cm-org-portal-block max-w-full';
    this.host.attach(node, { kind: 'embed', embed: this.embed });
    return node;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.host.detach(node);
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * @returns `false`: the card's own press is the card's business (`ADR-0095`),
   *   and a press anywhere else in it still lands in the text.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
