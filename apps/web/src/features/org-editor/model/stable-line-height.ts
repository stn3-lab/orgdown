import { EditorView, ViewPlugin } from '@codemirror/view';
import {
  BODY_LINE_PADDING_EM,
  bodyLineHeightFromStyle,
} from '@/shared/lib/style/body-line-height';

export { BODY_LINE_PADDING_EM, bodyLineHeightFromStyle };

/**
 * The subset of CodeMirror's height oracle this module deliberately stabilises.
 *
 * CodeMirror does not expose the oracle publicly. Keeping the shape here makes
 * the dependency explicit and lets the plugin fail inertly if a future version
 * changes it.
 */
interface HeightOracle {
  lineHeight: number;
  refresh(
    whiteSpace: string,
    lineHeight: number,
    charWidth: number,
    textHeight: number,
    lineLength: number,
    knownHeights: number[],
  ): boolean;
}

interface ViewWithHeightOracle {
  readonly viewState: {
    readonly heightOracle: HeightOracle;
  };
}

/**
 * Keeps CodeMirror's whole-document height estimate anchored to body text.
 *
 * CodeMirror samples a visible ASCII line when it refreshes its height oracle.
 * In this editor that sample can be a heading or a code line, changing the
 * assumed height of every unseen line. A refresh then adds tens of thousands
 * of pixels to the height map and corrects the outer scroll position while the
 * reader is still moving. Individual lines still contribute their measured
 * heights; only the document-wide fallback stays on the body rhythm
 * (`ADR-0332`).
 */
export const stableLineHeight = ViewPlugin.fromClass(
  class {
    private readonly oracle: HeightOracle | null;
    private readonly originalRefresh: HeightOracle['refresh'] | null;

    /**
     * @param view - Editor whose height oracle becomes stable.
     */
    constructor(view: EditorView) {
      const oracle = (view as unknown as Partial<ViewWithHeightOracle>).viewState
        ?.heightOracle;
      if (oracle === undefined || typeof oracle.refresh !== 'function') {
        this.oracle = null;
        this.originalRefresh = null;
        return;
      }

      this.oracle = oracle;
      this.originalRefresh = oracle.refresh.bind(oracle);
      oracle.refresh = (
        whiteSpace,
        lineHeight,
        charWidth,
        textHeight,
        lineLength,
        knownHeights,
      ) => {
        const ownerWindow = view.contentDOM.ownerDocument.defaultView;
        const bodyLineHeight =
          ownerWindow === null
            ? null
            : bodyLineHeightFromStyle(ownerWindow.getComputedStyle(view.contentDOM));
        return this.originalRefresh?.(
          whiteSpace,
          bodyLineHeight ?? lineHeight,
          charWidth,
          textHeight,
          lineLength,
          knownHeights,
        ) ?? false;
      };
    }

    /**
     * Restores the oracle method when a view is torn down.
     */
    destroy(): void {
      if (this.oracle !== null && this.originalRefresh !== null) {
        this.oracle.refresh = this.originalRefresh;
      }
    }
  },
  {},
);
