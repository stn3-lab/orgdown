/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Resolve against this config file so the alias works regardless of the
      // directory the command is invoked from.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    /*
     * The agent bridge runs on its own port and holds no credentials, so
     * proxying to it keeps the browser talking to one origin and avoids
     * needing permissive CORS on a service that spawns processes.
     */
    proxy: {
      '/agents': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      /*
       * Plugins, for the same reason as agents: the list, the switch and one run
       * are the service's routes (`ADR-0003`, `ADR-0065`), and the application
       * asks for them on its own origin.
       */
      '/plugins': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      /*
       * The whole calendar connector, in one rule.
       *
       * Written as a regular expression on purpose: `/calendar` is also a *route
       * of this application*, and a plain prefix key would send the page itself
       * to the API. Every connector path has something after the slash — the
       * subscriber's read, the published addresses, the switch — and the page
       * does not, which is exactly what this matches. Listing the three paths
       * instead is what left `/calendar/publish` unproxied the first time the
       * switch was added.
       */
      '^/calendar/': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      /*
       * Published notes, same shape and same reason: `/share/…` is the service's
       * route (`F-OI-004`), and the application has no page under that prefix.
       * The addresses themselves are opened by whoever the link was sent to —
       * they point at the service, not at this dev server.
       */
      '^/share/': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      /*
       * Reading a link's title (`F-OE-006` AC3, `ADR-0217`). A page of this
       * application cannot fetch another origin, so the address the reader
       * pressed on goes to the service; the packaged application reaches it
       * same-origin, and this rule is the development server's half of that.
       */
      '^/links/': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      /*
       * A clip from a bookmarklet (`ADR-0249`). In the packaged application the
       * page *is* the service's origin, so a bookmarklet made there points at
       * the service directly; in development the page is this dev server, and
       * the token in the bookmarklet goes with the request — so the route has to
       * be reachable through here as well, or clipping would only work in the
       * installed application.
       */
      '/clip': {
        target: process.env.ORGDOWN_BRIDGE_URL ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    /*
     * Vitest's five seconds assume an idle machine. This suite is jsdom with
     * nearly a hundred files, several of which boot the whole app or reset the
     * module registry, and a loaded machine pushes the slowest of them past
     * that wall clock while still making progress — the failure that produces
     * is a timeout in an unrelated file, which reads as a broken build. The
     * number is a ceiling for slow hardware, not a budget for slow tests.
     */
    testTimeout: 20_000,
    setupFiles: './.storybook/vitest.setup.ts', // 我们仍然可以使用这个文件进行全局设置
    include: [
      'src/**/*.test.tsx',
      'src/**/*.test.ts'
    ],
    exclude: [
      'node_modules',
      'dist',
      '.idea',
      '.git',
      '.cache',
      'src/**/*.stories.tsx', // 从常规测试运行中排除 Storybook 文件
      'src/**/*.stories.ts',
      'src/**/*.stories.mdx',
      '.storybook/**', // 排除 .storybook 目录中的所有内容，除了 setupFiles
      'storybook-static',
    ],
    // browser: { // 浏览器模式在此配置中不需要
    //   enabled: false,
    // },
  },
  // optimizeDeps 和 projects 导出已移除
});
