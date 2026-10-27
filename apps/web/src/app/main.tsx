import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css'; // Corrected path to global styles
import App from './App'; // Removed .tsx extension as per typical module resolution
import { assertNoSecretsInClientEnv } from '@/shared/config/env';
import { applyHostEnvironment } from './host-environment';

// Defence-in-depth: refuse to boot if a secret-shaped `VITE_*` variable is set.
assertNoSecretsInClientEnv();

/*
 * The application fills the surface that owns it. A browser owns the whole
 * viewport; Electron owns a native window with its own traffic lights. Marking
 * the host before React paints keeps CSS from simulating a desktop window in a
 * browser or drawing a second title bar inside Electron.
 */
const host = (
  globalThis as {
    readonly orgdownHost?: {
      readonly kind?: unknown;
      readonly platform?: unknown;
    };
  }
).orgdownHost;
applyHostEnvironment(document.documentElement, host);

/**
 * Main application entry point.
 * Initializes the React application and renders the root App component.
 */
const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error("Could not find root element to mount the application. Ensure an element with id 'root' exists in your HTML.");
}

const root = createRoot(rootElement);

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);
