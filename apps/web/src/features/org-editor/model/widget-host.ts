import type { ColumnAlignment } from '@orgdown/orgdown-core';
import type { IncludeDirective } from '@orgdown/orgdown-core';
import type { VideoEmbed } from '@orgdown/orgdown-core';
import type { PropertyRow } from '@/shared/components/PropertyList';

/** What a widget asks the editor to draw for it. */
export type WidgetRequest =
  /** A video address, drawn by the application's own card (`F-OE-006`). */
  | {
      readonly kind: 'embed';
      readonly embed: VideoEmbed;
    }
  | {
      readonly kind: 'media';
      /** Workspace-relative path, as it appears in the `file:` link. */
      readonly path: string;
      /** The written description, when the link carried one. */
      readonly label: string | null;
    }
  | {
      readonly kind: 'table';
      /** Rows, without the rule, from `tableContent` in core. */
      readonly rows: readonly (readonly string[])[];
      /** How many leading rows are the header. */
      readonly headCount: number;
      /** The alignments the rule declared, when it declared any. */
      readonly alignments: readonly ColumnAlignment[] | null;
    }
  /**
   * An `#+INCLUDE:` line, drawn as the passage it names (`F-OE-006` US5).
   *
   * The directive travels rather than the resolved text: the component that
   * draws it is inside the application, so it can read the file itself — and a
   * widget that carried the text would have to be rebuilt every time the source
   * changed.
   */
  | {
      readonly kind: 'include';
      readonly directive: IncludeDirective;
      /** The line as written, for the case where nothing can be expanded. */
      readonly written: string;
      /** The level the passage comes in at (`ADR-0190`). */
      readonly inducedLevel: number;
    }
  /**
   * A property drawer, drawn as metadata (`ADR-0257`).
   *
   * The pairs travel rather than the lines: the component that draws them is
   * `PropertyList`, which the reading surface draws too, and it takes rows.
   */
  | {
      readonly kind: 'properties';
      readonly rows: readonly PropertyRow[];
    }
  /**
   * A metadata locator. The information margin owns the content; the editor
   * only keeps a way back to it.
   */
  | {
      readonly kind: 'metadata';
      readonly label: string;
      readonly closed: boolean;
      readonly startLine: number;
      readonly endLine: number;
    };

/** A request, in the element the widget left for it. */
export type WidgetDrawing = WidgetRequest & {
  /** Stable identity, so React can keep the same portal across renders. */
  readonly id: number;
  /** The element the drawing goes into, owned by the editor. */
  readonly node: HTMLElement;
};

/**
 * The bridge between a CodeMirror widget and the React tree (`ADR-0044`,
 * `ADR-0047`).
 *
 * An attachment is drawn by `AttachmentMedia`, and that component reads the
 * workspace — which means it has to be rendered *inside* the application, with
 * the providers it depends on. A widget, on the other hand, is a bare DOM node
 * created by CodeMirror outside React's tree. This object is where the two
 * meet: the widget offers its node, the editor portals the component into it,
 * and the component keeps every context it had. A table goes through the same
 * door for the same reason: the component that draws one is React.
 *
 * It is deliberately not a general-purpose bus. It holds the nodes that are on
 * screen right now and nothing else, so a widget that has been scrolled away or
 * re-rendered is dropped the moment CodeMirror says it is gone.
 */
/**
 * Attaches the identity the host adds to what a widget asked for.
 *
 * A switch rather than a spread: a spread loses which kind of request this was,
 * and a host that guessed would be the place a table became an attachment.
 *
 * @param id - Identity for React's portal.
 * @param node - The widget's element.
 * @param request - What to draw.
 * @returns The request, with the element it belongs to.
 */
const drawingOf = (id: number, node: HTMLElement, request: WidgetRequest): WidgetDrawing => {
  switch (request.kind) {
    case 'embed':
      return { kind: 'embed', id, node, embed: request.embed };
    case 'media':
      return { kind: 'media', id, node, path: request.path, label: request.label };
    case 'table':
      return {
        kind: 'table',
        id,
        node,
        rows: request.rows,
        headCount: request.headCount,
        alignments: request.alignments,
      };
    case 'include':
      return {
        kind: 'include',
        id,
        node,
        directive: request.directive,
        written: request.written,
        inducedLevel: request.inducedLevel,
      };
    case 'properties':
      return { kind: 'properties', id, node, rows: request.rows };
    case 'metadata':
      return {
        kind: 'metadata',
        id,
        node,
        label: request.label,
        closed: request.closed,
        startLine: request.startLine,
        endLine: request.endLine,
      };
  }
};

export class WidgetHost {
  private readonly requests = new Map<HTMLElement, { id: number; request: WidgetRequest }>();
  private nextId = 0;
  private readonly listeners = new Set<() => void>();
  /** Cached so a subscriber reading twice gets the same array. */
  private cache: readonly WidgetDrawing[] = [];

  /**
   * Offers a node to be drawn into.
   * @param node - Element the widget created.
   * @param request - What to draw in it.
   */
  attach(node: HTMLElement, request: WidgetRequest): void {
    const existing = this.requests.get(node);
    this.requests.set(node, { id: existing?.id ?? (this.nextId += 1), request });
    this.publish();
  }

  /**
   * Withdraws a node, because the widget is gone.
   * @param node - Element the widget created.
   */
  detach(node: HTMLElement): void {
    if (this.requests.delete(node)) {
      this.publish();
    }
  }

  /**
   * Subscribes to changes, for `useSyncExternalStore`.
   * @param listener - Called when the set of requests changes.
   * @returns A function that stops listening.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * The requests as they stand.
   * @returns The nodes waiting to be drawn into.
   */
  snapshot(): readonly WidgetDrawing[] {
    return this.cache;
  }

  private publish(): void {
    this.cache = [...this.requests].map(([node, { id, request }]) =>
      drawingOf(id, node, request),
    );
    for (const listener of this.listeners) {
      listener();
    }
  }
}
