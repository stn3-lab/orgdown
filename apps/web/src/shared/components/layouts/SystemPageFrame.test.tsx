import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  SystemPageBody,
  SystemPageFrame,
  SystemPageToolbar,
  type SystemPageArchetype,
} from './SystemPageFrame';

const renderPage = (
  archetype: SystemPageArchetype,
  mode?: 'default' | 'compact' | 'wide',
  margin?: ReactNode,
  marginVisible?: boolean,
) =>
  render(
    <SystemPageFrame
      archetype={archetype}
      {...(mode === undefined ? {} : { mode })}
      title="测试页面"
    >
      <SystemPageToolbar>
        <span>controls</span>
      </SystemPageToolbar>
      <SystemPageBody
        margin={margin}
        {...(marginVisible === undefined ? {} : { marginVisible })}
      >
        body
      </SystemPageBody>
    </SystemPageFrame>,
  );

describe('SystemPageFrame', () => {
  it('keeps the stream on its reading measure with a card toolbar', () => {
    renderPage('stream');

    expect(screen.getByRole('heading', { level: 1, name: '测试页面' })).toHaveClass(
      'sr-only',
    );
    expect(document.querySelector('[data-page-toolbar]')).toHaveClass('bg-bg-content');
    expect(document.querySelector('[data-page-toolbar-content]')).toHaveAttribute(
      'data-page-column',
      'with-margin',
    );
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'with-margin',
    );
  });

  it('lets a named compact mode narrow the stream without changing its material', () => {
    renderPage('stream', 'compact');

    expect(document.querySelector('[data-page-toolbar-content]')).toHaveAttribute(
      'data-page-column',
      'measure',
    );
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'measure',
    );
    expect(document.querySelector('[data-page-toolbar]')).toHaveClass('bg-bg-content');
  });

  it('draws a collection directly on the stage at the wide measure', () => {
    renderPage('collection');

    expect(document.querySelector('[data-page-toolbar]')).toHaveClass('bg-bg-base/55');
    expect(document.querySelector('[data-page-toolbar-content]')).toHaveAttribute(
      'data-page-column',
      'wide',
    );
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'wide',
    );
  });

  it('lets tasks switch between the focused and board widths', () => {
    const { unmount } = renderPage('tasks');
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'measure',
    );
    unmount();

    renderPage('tasks', 'wide');
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'wide',
    );
  });

  it('keeps an overview at the reading measure on the card', () => {
    renderPage('overview');

    expect(document.querySelector('[data-page-toolbar]')).toHaveClass('bg-bg-content');
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'measure',
    );
  });

  it('lets settings take the full width of the card', () => {
    renderPage('settings');

    expect(document.querySelector('[data-page-toolbar]')).toHaveClass('bg-bg-content');
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'full',
    );
  });

  it('keeps a context margin inside the archetype-owned width', () => {
    renderPage('stream', 'default', <aside>margin</aside>);

    const body = document.querySelector('[data-page-body]');
    expect(body).toHaveAttribute('data-page-column', 'with-margin');
    expect(screen.getByText('margin').closest('[data-page-reading-column]')).toBeNull();
    expect(body).toContainElement(screen.getByText('body'));
    expect(body).toContainElement(screen.getByText('margin'));
  });

  it('centres the reading column while an empty margin is kept mounted', () => {
    renderPage('stream', 'default', <></>, false);

    const body = document.querySelector('[data-page-body]');
    expect(body).toHaveAttribute('data-page-column', 'measure');
    expect(body).toHaveClass('justify-center');
  });

  it('rejects a mode the archetype does not own', () => {
    expect(() => renderPage('collection', 'compact')).toThrow(
      'Unsupported collection page mode: compact',
    );
  });
});
