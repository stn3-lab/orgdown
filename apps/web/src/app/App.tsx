import { BrowserRouter as Router } from 'react-router-dom';
import AppRoutes from './AppRouter';
import { WorkspaceProvider } from './providers/workspace-provider';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import { MyDayProvider } from '@/features/task-views/store/MyDayProvider';
import { OpenDocumentsProvider } from '@/features/open-documents';
import { NoteNameResolver } from './providers/note-name-resolver';
import CaptureWindow from '@/features/quick-capture/components/CaptureWindow';
import { parseCaptureRequest } from '@/features/quick-capture/model/capture-window';

/**
 * The main application component.
 * It sets up workspace storage, the command registry, the React Router, and the
 * application routes.
 * @returns {JSX.Element} The root application component.
 */
function App() {
  /*
   * The capture window (`ADR-0012` §4) is the application wearing one surface
   * rather than a second application: the same workspace, the same writer, the
   * same box. It is decided here rather than in the router because a capture
   * window has no routes — the rail, the pages and the command palette are all
   * absent, and nothing about the box needs them.
   *
   * Read on each render rather than once at import: the answer belongs to the
   * address the window was loaded with, and a test that sets the address has to
   * be able to see it.
   */
  const captureRequest = parseCaptureRequest(window.location.search);
  if (captureRequest !== null) {
    return (
      <WorkspaceProvider>
        <CaptureWindow request={captureRequest} />
      </WorkspaceProvider>
    );
  }

  return (
    <WorkspaceProvider>
      {/*
        My Day is shared state: the rail shows how much of it there is while the
        task rows are what change it. Above the router, because the rail and the
        page have to see the same list (`F-TPM-001`).
      */}
      <MyDayProvider>
        {/*
          Which note a written name points at is the same answer on every page
          (`F-OE-009` AC-OE-009.1, `ADR-0153`), so it sits above them: the
          surfaces that render links are shared components, and a workspace fact
          is not something each of them should have to be handed.
        */}
        <NoteNameResolver>
          <CommandProvider>
            {/*
            Settings are the workspace's, not a page's, so the dialog is owned
            here: the rail carries the way in wherever the rail exists, and a
            page without one keeps a trigger of its own.
          */}
            <SettingsDialogProvider>
              {/*
              The chat sits above the routes for the same reason settings do: it
              belongs to the window, so opening it from the rail keeps it open
              while the user walks to another page (`F-IA-009`).
            */}
              <ChatPanelProvider>
                <Router>
                  {/*
                  Which notes are open belongs to the window (`F-OE-005` US1),
                  so it sits above the routes the way the chat does: walking to
                  another page does not close anything. Inside the router, and
                  above the routes, because the strip is a place in the window
                  while a page is what fills the rest of it.
                */}
                  <OpenDocumentsProvider>
                    <AppRoutes />
                  </OpenDocumentsProvider>
                </Router>
              </ChatPanelProvider>
            </SettingsDialogProvider>
          </CommandProvider>
        </NoteNameResolver>
      </MyDayProvider>
    </WorkspaceProvider>
  );
}

export default App;
