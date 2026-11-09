import { WidgetType } from '@codemirror/view';
import type { IncludeDirective } from '@orgdown/orgdown-core';
import type { WidgetHost } from '../model/widget-host';

/**
 * An `#+INCLUDE:` line, with the passage it names drawn under it (`F-OE-006` US5).
 *
 * A **block widget placed after the line** rather than a replacement of it,
 * which is the difference between this and the video card: the directive is the
 * user's own text and the first thing a reader wants to know is where the
 * passage came from, so it stays on screen and the frame is drawn below it. Put
 * the caret anywhere and nothing changes — there is nothing hidden.
 *
 * Like every other widget here it draws nothing itself: the editor portals
 * `IncludedText` into the element, so the reading happens inside the
 * application's providers (`ADR-0047`).
 */
export class IncludeWidget extends WidgetType {
  private readonly directive: IncludeDirective;
  private readonly written: string;
  private readonly inducedLevel: number;
  private readonly host: WidgetHost;

  /**
   * @param directive - What the line asked for.
   * @param written - The line as it was written.
   * @param inducedLevel - The level the passage comes in at (`ADR-0190`).
   * @param host - Where the editor picks the element up.
   */
  constructor(
    directive: IncludeDirective,
    written: string,
    inducedLevel: number,
    host: WidgetHost,
  ) {
    super();
    this.directive = directive;
    this.written = written;
    this.inducedLevel = inducedLevel;
    this.host = host;
  }

  /**
   * The frame is unknown until its file is read, so reserve its empty card.
   *
   * A measured height replaces this estimate after the include resolves. The
   * point of the estimate is to keep the surrounding document from moving by a
   * whole card when the viewport reaches the directive.
   *
   * @returns A conservative collapsed-frame height.
   */
  override get estimatedHeight(): number {
    return 72;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two stand for the same line.
   */
  override eq(other: IncludeWidget): boolean {
    return other.written === this.written;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('div');
    node.className = 'cm-org-portal-block max-w-full';
    this.host.attach(node, {
      kind: 'include',
      directive: this.directive,
      written: this.written,
      inducedLevel: this.inducedLevel,
    });
    return node;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.host.detach(node);
  }
}
