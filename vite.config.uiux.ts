import baseConfig from './vite.config';
import { defineConfig, mergeConfig } from 'vite';

export default defineConfig(
  mergeConfig(baseConfig, {
    root: 'docs/uiux/app',
    build: {
      outDir: '../../../dist/uiux',
    },
    server: {
      port: 5174, // 避免与主应用端口冲突，可根据需要调整
    },
  })
);
