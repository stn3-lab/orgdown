// .storybook/manager.js

import { addons } from 'storybook/manager-api';
import { lightTheme, darkTheme } from './OrgDownTheme';

addons.setConfig({
  theme: lightTheme, // Set the default theme
  // You can uncomment the line below if you want Storybook to use the dark theme
  // based on the user's OS preference by default.
  // theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? darkTheme : lightTheme,
});
