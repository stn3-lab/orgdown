import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from './Layout';

const chatRef = vi.hoisted(() => ({ current: { isOpen: false } }));

vi.mock('@/app/providers/workspace-context', () => ({
  useWorkspace: () => ({ status: 'memory' }),
}));

vi.mock('@/features/universal-chat/store/chat-panel-context', () => ({
  useChatPanel: () => chatRef.current,
}));

vi.mock('./AppChrome', () => ({
  default: () => null,
}));

vi.mock('./CompactBar', () => ({
  default: () => null,
}));

vi.mock('@/features/link-preview/components/LinkPreviewLayer', () => ({
  default: () => null,
}));

vi.mock('@/features/external-change/components/ExternalChangeNotice', () => ({
  default: () => null,
}));

vi.mock('@/features/org-editor/ui/EditorCommands', () => ({
  default: () => null,
}));

vi.mock('@/features/plugins/components/PluginCommands', () => ({
  default: () => null,
}));

vi.mock('@/features/plugins/components/PluginRunNotice', () => ({
  default: () => null,
}));

vi.mock('@/features/plugins/components/PluginScheduler', () => ({
  default: () => null,
}));

vi.mock('@/widgets/app-sidebar/AppSidebar', () => ({
  default: () => <div data-testid="sidebar" />,
}));

vi.mock('@/features/universal-chat/components/ChatPanel', () => ({
  default: () => <div data-testid="chat-panel" />,
}));

beforeEach(() => {
  chatRef.current = { isOpen: false };
});

describe('Layout rail sizing', () => {
  it('can place a navigation route directly on the window stage', () => {
    render(
      <Layout contentSurface="stage">
        <div>Notes</div>
      </Layout>,
    );

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('data-work-surface', 'stage');
    expect(main).toHaveClass('bg-transparent');
    expect(main).not.toHaveClass('rounded-content-card', 'shadow-content');
  });

  it('resizes the rail by dragging and keeps it within its bounds', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    render(
      <Layout>
        <div>Document</div>
      </Layout>,
    );

    const workspace = screen.getByTestId('sidebar').closest('[data-sidebar-slot]')
      ?.parentElement;
    expect(workspace).not.toBeNull();
    const resizeHandle = screen.getByRole('button', { name: /调整侧栏宽度/u });
    Object.defineProperties(resizeHandle, {
      setPointerCapture: { value: vi.fn() },
      hasPointerCapture: { value: () => false },
      releasePointerCapture: { value: vi.fn() },
    });

    fireEvent.pointerDown(resizeHandle, { clientX: 176, pointerId: 1 });
    fireEvent.pointerMove(resizeHandle, { clientX: 276, pointerId: 1 });

    const shell = workspace?.closest('[data-rail-width]');
    expect(shell).toHaveAttribute('data-rail-width', '276');

    fireEvent.pointerMove(resizeHandle, { clientX: 900, pointerId: 1 });
    expect(shell).toHaveAttribute('data-rail-width', '320');

    fireEvent.pointerUp(resizeHandle, { clientX: 900, pointerId: 1 });
    fireEvent.doubleClick(resizeHandle);
    expect(shell).toHaveAttribute('data-rail-width', '176');
    vi.unstubAllGlobals();
  });

  it('resizes the chat from its left edge and keeps it within its bounds', () => {
    chatRef.current = { isOpen: true };
    vi.stubGlobal('PointerEvent', MouseEvent);
    render(
      <Layout>
        <div>Document</div>
      </Layout>,
    );

    const shell = screen.getByTestId('chat-panel').closest('[data-chat-width]');
    expect(shell).toHaveAttribute('data-chat-width', '360');
    const resizeHandle = screen.getByRole('button', { name: /调整对话宽度/u });
    Object.defineProperties(resizeHandle, {
      setPointerCapture: { value: vi.fn() },
      hasPointerCapture: { value: () => false },
      releasePointerCapture: { value: vi.fn() },
    });

    fireEvent.pointerDown(resizeHandle, { clientX: 800, pointerId: 1 });
    fireEvent.pointerMove(resizeHandle, { clientX: 700, pointerId: 1 });
    expect(shell).toHaveAttribute('data-chat-width', '460');

    fireEvent.pointerMove(resizeHandle, { clientX: 0, pointerId: 1 });
    expect(shell).toHaveAttribute('data-chat-width', '560');

    fireEvent.pointerUp(resizeHandle, { clientX: 0, pointerId: 1 });
    fireEvent.doubleClick(resizeHandle);
    expect(shell).toHaveAttribute('data-chat-width', '360');
    vi.unstubAllGlobals();
  });
});
