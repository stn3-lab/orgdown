// .storybook/OrgDownTheme.js

import { create } from 'storybook/theming/create';

// Helper function to find a color value in the provided neutral scale
// The guidelines use Tailwind names, but Storybook needs hex values.
const getNeutral = (mode, level) => {
  const light = {
    50: '#F8FAFC',  100: '#F1F5F9', 200: '#E2E8F0', 300: '#CBD5E1',
    400: '#94A3B8', 500: '#64748B', 900: '#1E293B'
  };
  const dark = {
    100: '#F1F5F9', 400: '#94A3B8', 600: '#475569', 700: '#334155',
    800: '#1E293B', 900: '#0F172A', 950: '#020617'
  };
  return mode === 'light' ? light[level] : dark[level];
};

const baseConfig = {
  // Brand
  brandTitle: 'OrgDown Design System',
  brandUrl: 'https://storybook.dev.orgdown.com', // Replace with your actual URL
  // You'll need to place your logo in the /public folder of your Storybook setup
  // so it can be accessed via a static path.
  brandImage: '/logo/logo-navbar-48.svg',
  brandTarget: '_self',

  // Typography
  fontBase: '"Figtree", "Alibaba PuHuiTi 2.0", sans-serif',
  fontCode: '"JetBrains Mono", monospace',

  // UI
  appBorderRadius: 12, // from rounded-xl (12px)
  inputBorderRadius: 12, // from rounded-xl (12px)

  // Shadows (directly from guidelines)
  // shadow-md for app layer, shadow-xl for modals/popups
  shadows: {
    app: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    modal: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  },
};

export const lightTheme = create({
  ...baseConfig,
  base: 'light',

  // Colors
  colorPrimary: '#2563EB', // Brand Primary
  colorSecondary: '#8B5CF6', // AI Accent

  // UI
  appBg: getNeutral('light', 50), // bg-base
  appContentBg: getNeutral('light', 100), // bg-subtle
  appBorderColor: getNeutral('light', 300), // border-default

  // Text colors
  textColor: getNeutral('light', 900), // text-primary
  textInverseColor: getNeutral('dark', 100), // text-primary-dark

  // Toolbar default and active colors
  barTextColor: getNeutral('light', 500), // text-secondary
  barSelectedColor: '#2563EB', // Brand Primary
  barBg: getNeutral('light', 100), // bg-subtle

  // Form colors
  inputBg: getNeutral('light', 200), // bg-ui
  inputBorder: getNeutral('light', 300), // border-default
  inputTextColor: getNeutral('light', 900), // text-primary
});


export const darkTheme = create({
  ...baseConfig,
  base: 'dark',

  // Colors
  colorPrimary: '#2563EB', // Brand Primary
  colorSecondary: '#8B5CF6', // AI Accent

  // UI
  appBg: getNeutral('dark', 950), // bg-base-dark
  appContentBg: getNeutral('dark', 900), // bg-subtle-dark
  appBorderColor: getNeutral('dark', 700), // border-default-dark

  // Text colors
  textColor: getNeutral('dark', 100), // text-primary-dark
  textInverseColor: getNeutral('light', 900), // text-primary

  // Toolbar default and active colors
  barTextColor: getNeutral('dark', 400), // text-secondary-dark
  barSelectedColor: '#2563EB', // Brand Primary
  barBg: getNeutral('dark', 900), // bg-subtle-dark

  // Form colors
  inputBg: getNeutral('dark', 800), // bg-ui-dark
  inputBorder: getNeutral('dark', 700), // border-default-dark
  inputTextColor: getNeutral('dark', 100), // text-primary-dark
});
