import baseConfig from './vite.config';
import { defineConfig, mergeConfig } from 'vite';

export default defineConfig(
  mergeConfig(baseConfig, {
    root: 'src/app',
    build: {
      outDir: '../../dist/app',
    },
    server: {
      port: 5173, // 主应用默认端口
    },
  })
);
