import { createElement, useEffect, type ComponentType } from "react";
import type { Preview } from "@storybook/react-vite";
import "../src/app/styles/index.css"; // Import Tailwind CSS

/**
 * Applies the selected appearance to the preview document.
 *
 * The toolbar selects appearance; the story still sees the same `.dark` class
 * that the application uses, so a story cannot render light tokens while
 * claiming to be dark.
 */
const AppearanceDecorator = ({
  appearance,
  story,
}: {
  readonly appearance: unknown;
  readonly story: ComponentType;
}) => {
  const dark = appearance === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, [dark]);

  return createElement(story);
};

const preview: Preview = {
  initialGlobals: {
    appearance: "light",
  },
  globalTypes: {
    appearance: {
      description: "Preview the component in light or dark appearance.",
      defaultValue: "light",
      toolbar: {
        title: "Appearance",
        icon: "circlehollow",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) =>
      createElement(AppearanceDecorator, {
        appearance: context.globals.appearance,
        story: Story,
      }),
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      // Component stories are the living half of the design system, so an
      // accessibility violation is a failed state rather than a suggestion.
      test: "error",
    },

  },
};

export default preview;
