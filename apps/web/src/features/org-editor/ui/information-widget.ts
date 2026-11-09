import { WidgetType, type EditorView } from '@codemirror/view';
import type { WidgetHost } from '../model/widget-host';

interface SourceToggleWidgetOptions {
  /** Bridge used to render the compact React control. */
  readonly host: WidgetHost;
  /** Opening source line used in the accessible name. */
  readonly sourceName: string;
  /** Closes the source range while keeping the opener in place. */
  readonly onToggle: () => void;
  /** Leaves the source range through the native editor. */
  readonly onNavigateOut?: ((direction: -1 | 1) => void) | undefined;
}

interface InformationWidgetOptions {
  /** Bridge used to render the React disclosure header. */
  readonly host: WidgetHost;
  /** Exact source owned by this information block. */
  readonly source: string;
  /** Compact name shown when the source can be folded. */
  readonly label: string;
  /** Whether the source is a keyword, drawer, block, or file preamble. */
  readonly shape: 'preamble' | 'keyword' | 'drawer' | 'block';
  /** Whether a drawer or block starts open. */
  readonly defaultExpanded: boolean;
  /** Whether the real CodeMirror source body is visible. */
  readonly expanded: boolean;
  /** Whether the folded header shares the preceding line. */
  readonly inline: boolean;
  /** Whether the native caret rests on a folded source header. */
  readonly selected: boolean;
  /** Whether the source reached its closing marker. */
  readonly closed: boolean;
  /** Absolute source start. */
  readonly from: number;
  /** Absolute source end. */
  readonly to: number;
  /** Opens or closes the native source body. */
  readonly onToggle?: ((expanded: boolean) => void) | undefined;
  /** Leaves a folded header vertically. */
  readonly onNavigateOut?: ((direction: -1 | 1) => void) | undefined;
}

/**
 * Document information drawn as an editable piece of its own source.
 *
 * The widget does not parse metadata or reproduce it as key/value rows. It
 * portals only the disclosure header into the document; an expanded body stays
 * real CodeMirror text. Keywords remain native one-line source marks; drawers
 * and blocks can fold without leaving the reading flow.
 */
export class InformationWidget extends WidgetType {
  private readonly options: InformationWidgetOptions;

  /**
   * @param options - Source, range, and presentation state.
   */
  constructor(options: InformationWidgetOptions) {
    super();
    this.options = options;
  }

  /**
   * The disclosure header's approximate height for unmeasured documents.
   *
   * Folded drawers share a heading line and carry the section's breathing room
   * below them. Frontmatter and block headers own a compact row. Returning a
   * real estimate keeps CodeMirror's height map from swapping one row for the
   * whole folded source as the viewport moves.
   */
  override get estimatedHeight(): number {
    if (this.options.shape === 'preamble' && this.options.expanded) {
      return 0;
    }
    if (this.options.shape === 'keyword') {
      return 28;
    }
    if (
      this.options.expanded &&
      (this.options.shape === 'drawer' || this.options.shape === 'block')
    ) {
      return 28;
    }
    if (this.options.inline) {
      return this.options.expanded ? 28 : 64;
    }
    return 32;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether both widgets represent the same source the same way.
   */
  override eq(other: WidgetType): boolean {
    if (!(other instanceof InformationWidget)) {
      return false;
    }
    return (
      other.options.source === this.options.source &&
      other.options.label === this.options.label &&
      other.options.shape === this.options.shape &&
      other.options.defaultExpanded === this.options.defaultExpanded &&
      other.options.expanded === this.options.expanded &&
      other.options.inline === this.options.inline &&
      other.options.selected === this.options.selected &&
      other.options.closed === this.options.closed &&
      other.options.from === this.options.from &&
      other.options.to === this.options.to
    );
  }

  /**
   * @param _node - Element created by {@link toDOM}.
   * @param _view - Editor that owns it.
   * @param from - Widget currently represented by the element.
   * @returns Whether CodeMirror can reuse the element.
   */
  override updateDOM(
    _node: HTMLElement,
    _view: EditorView,
    from: WidgetType,
  ): boolean {
    if (!(from instanceof InformationWidget)) {
      return false;
    }
    if (
      from.options.source !== this.options.source ||
      from.options.label !== this.options.label ||
      from.options.shape !== this.options.shape ||
      from.options.defaultExpanded !== this.options.defaultExpanded ||
      from.options.expanded !== this.options.expanded ||
      from.options.inline !== this.options.inline ||
      from.options.selected !== this.options.selected ||
      from.options.closed !== this.options.closed ||
      from.options.from !== this.options.from ||
      from.options.to !== this.options.to
    ) {
      return false;
    }
    return true;
  }

  /**
   * @returns The element React draws the disclosure header into.
   */
  override toDOM(): HTMLElement {
    const { host, shape, ...source } = this.options;
    const preamble = shape === 'preamble';
    const floatingPreamble = preamble && this.options.expanded;
    const foldedSourceHeader =
      !this.options.expanded && (shape === 'drawer' || shape === 'block');
    const inline =
      shape === 'keyword' ||
      floatingPreamble ||
      this.options.inline ||
      foldedSourceHeader ||
      (this.options.expanded && (shape === 'drawer' || shape === 'block'));
    const node = document.createElement(inline ? 'span' : 'div');
    node.dataset.inlineInformationHost = 'true';
    node.dataset.inlineInformationShape = shape;
    node.dataset.inlineInformationExpanded = String(this.options.expanded);
    node.dataset.inlineInformationSelected = String(this.options.selected);
    node.className = preamble
      ? `cm-org-inline-information ${
          floatingPreamble
            ? 'cm-org-inline-information-preamble-handle'
            : 'cm-org-inline-information-preamble-collapsed'
        }`
      : inline
        ? `cm-org-inline-information inline-block align-middle ${
            this.options.expanded ? 'max-w-0 overflow-visible' : 'max-w-full'
          }${foldedSourceHeader ? ' cm-org-collapsed-source-header' : ''}`
        : 'cm-org-inline-information block min-w-0 max-w-full';
    host.attach(node, { kind: 'information', shape, ...source });
    return node;
  }

  /**
   * The editor owns typing, pointer selection, and source selection.
   *
   * @returns `true`.
   */
  override ignoreEvent(): boolean {
    return true;
  }

  /**
   * @param node - Element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.options.host.detach(node);
  }
}

/**
 * The inline disclosure control after an expanded source opener.
 *
 * The widget owns one compact inline box after the native marker. CodeMirror
 * still measures that box in the same line as the marker, so removing the old
 * margin-positioned control does not introduce a second coordinate system.
 */
export class SourceToggleWidget extends WidgetType {
  private readonly options: SourceToggleWidgetOptions;

  /**
   * @param options - Source identity and disclosure callbacks.
   */
  constructor(options: SourceToggleWidgetOptions) {
    super();
    this.options = options;
  }

  /**
   * An inline control must not create height of its own.
   */
  override get estimatedHeight(): number {
    return 0;
  }

  /**
   * @param other - Widget to compare with.
   * @returns Whether both controls name the same source.
   */
  override eq(other: WidgetType): boolean {
    return (
      other instanceof SourceToggleWidget &&
      other.options.sourceName === this.options.sourceName
    );
  }

  /**
   * Callbacks can change without making the HTML element reusable.
   *
   * Reattaching the tiny control is cheaper than leaving a stale closure in
   * the widget host.
   *
   * @returns Always `false`.
   */
  override updateDOM(): boolean {
    return false;
  }

  /**
   * @returns The inline element React draws the control into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('span');
    node.className = 'cm-org-source-toggle-anchor';
    node.dataset.sourceToggleAnchor = 'true';
    this.options.host.attach(node, {
      kind: 'source-toggle',
      sourceName: this.options.sourceName,
      onToggle: this.options.onToggle,
      onNavigateOut: this.options.onNavigateOut,
    });
    return node;
  }

  /**
   * The editor owns text input; the control owns its click and key handling.
   *
   * @returns `true`.
   */
  override ignoreEvent(): boolean {
    return true;
  }

  /**
   * @param node - Element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.options.host.detach(node);
  }
}
