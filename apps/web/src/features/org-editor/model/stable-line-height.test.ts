import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import {
  bodyLineHeightFromStyle,
  stableLineHeight,
} from './stable-line-height';

interface TestHeightOracle {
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
    readonly heightOracle: TestHeightOracle;
  };
}

const views: EditorView[] = [];

afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy();
  }
  vi.restoreAllMocks();
});

describe('body line height', () => {
  it('includes the line padding in the body rhythm', () => {
    expect(
      bodyLineHeightFromStyle({
        fontSize: '17px',
        lineHeight: '30.6px',
      } as CSSStyleDeclaration),
    ).toBeCloseTo(33.32);
  });

  it('declines to guess when computed line height is not numeric', () => {
    expect(
      bodyLineHeightFromStyle({
        fontSize: '17px',
        lineHeight: 'normal',
      } as CSSStyleDeclaration),
    ).toBeNull();
  });

  it('keeps the oracle on body text when a heading is sampled', () => {
    const view = new EditorView({
      doc: '# Heading\n\nBody',
      extensions: [stableLineHeight],
    });
    views.push(view);
    const oracle = (view as unknown as ViewWithHeightOracle).viewState.heightOracle;
    const original = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      element === view.contentDOM
        ? ({
            fontSize: '17px',
            lineHeight: '30.6px',
          } as CSSStyleDeclaration)
        : original(element),
    );

    expect(oracle.refresh('break-spaces', 131.71, 8.16, 24, 92, [])).toBe(true);
    expect(oracle.lineHeight).toBeCloseTo(33.32);
    expect(oracle.refresh('break-spaces', 35.39, 8.16, 24, 92, [])).toBe(false);
    expect(oracle.lineHeight).toBeCloseTo(33.32);
  });

  it('accepts a new body rhythm when the configured font size changes', () => {
    const view = new EditorView({
      doc: 'Body',
      extensions: [stableLineHeight],
    });
    views.push(view);
    const oracle = (view as unknown as ViewWithHeightOracle).viewState.heightOracle;
    const original = window.getComputedStyle.bind(window);
    let large = false;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      element === view.contentDOM
        ? ({
            fontSize: large ? '19px' : '17px',
            lineHeight: large ? '29px' : '30.6px',
          } as CSSStyleDeclaration)
        : original(element),
    );

    oracle.refresh('break-spaces', 35.39, 8.16, 24, 92, []);
    large = true;

    expect(oracle.refresh('break-spaces', 35.39, 8.16, 24, 92, [])).toBe(true);
    expect(oracle.lineHeight).toBeCloseTo(32.04);
  });
});
