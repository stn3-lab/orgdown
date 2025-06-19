import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  root: 'docs/uiux/app',
  plugins: [react()],
  build: {
    outDir: '../../dist/uiux',
  },
  server: {
    port: 5174, // 避免与主应用端口冲突，可根据需要调整
  },
});
