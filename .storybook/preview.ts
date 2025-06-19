import type { Preview } from "@storybook/react-vite";
import "../src/app/styles/index.css"; // Import Tailwind CSS
import { themes } from "storybook/theming";
import { lightTheme, darkTheme } from "./OrgDownTheme";

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: "todo",
    },

    // Add the darkMode configuration here
    darkMode: {
      // Override the default dark theme
      dark: { ...darkTheme, appBg: darkTheme.appContentBg }, // Use a slightly lighter dark bg for the canvas
      // Override the default light theme
      light: { ...lightTheme, appBg: lightTheme.appContentBg },
      darkClass: "dark", // The class name applied to the <html> element
      lightClass: "light", // The class name applied to the <html> element
      stylePreview: true,
    },
  },
};

export default preview;
