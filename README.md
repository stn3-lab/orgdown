# OrgDown Legacy (archived)

> **This repository is archived.** The free, standalone Org editor now lives at
> [`orgdown`](../orgdown); it was extracted from this tree and this tree is no
> longer developed. The history below is kept for provenance. The packaged app
> here is installed as **OrgDown Legacy** (`com.stn3.orgdown-legacy`), so it can
> run beside the new editor.

OrgDown is a local-first "second brain": it captures what you read, hear and
see, organises it intelligently, and lets you export the result as plain text —
with first-class Org Mode compatibility. See `docs/product/zh-cn/PRD.md` for the
product definition and `docs/architecture/system-overview.md` for the system
design.

What works today — capture, editing, search, tasks, export and the opt-in
assistant — is described in `docs/product/mvp-inbox-loop.md`.

This repository is a **pnpm monorepo**.

## Features

* **Framework**: [`React 19+`](https://react.dev/)
* **Build Tool**: [`Vite`](https://vitejs.dev/)
* **Language**: [`TypeScript`](https://www.typescriptlang.org/) (strict)
* **Styling**: [`TailwindCSS 4+`](https://tailwindcss.com/)
* **Routing**: [`React Router v6+`](https://reactrouter.com/)
* **State Management**: `React Context API` and custom hooks. [`ahooks`](https://ahooks.js.org/) is available for utility hooks.
* **Testing**:
  * [`Vitest`](https://vitest.dev/) for unit/integration tests.
  * [`React Testing Library`](https://testing-library.com/docs/react-testing-library/intro/) for component testing.
* **Component Development & Documentation**: [`Storybook`](https://storybook.js.org/)
* **Linting**: [`ESLint`](https://eslint.org/)
* **Path Aliases**: `@/*` configured for `@orgdown/web`'s `src/*`
* **Design Tokens**: shared through `@orgdown/design-tokens`
* **Environment Variables**: split into client-safe (`VITE_*`) and server-side — see [`docs/guides/secrets-management.md`](docs/guides/secrets-management.md)

## Getting Started

### Prerequisites

* [`Node.js`](https://nodejs.org/) (LTS version recommended, e.g., `v20`, `v22+`)
* [`pnpm`](https://pnpm.io/) (`v9+`; the pinned version is declared in `package.json`)

### Installation & Setup

1. **Install dependencies** from the repository root — pnpm installs and links
   every workspace package in one pass:

   ```bash
   pnpm install
   ```

2. **Configure environment variables** (optional for a first run, required
   before the app talks to any external service):

   ```bash
   cp .env.example .env.local          # server-side credentials
   cp apps/web/.env.example apps/web/.env.local   # client-safe settings
   ```

   Read `docs/guides/secrets-management.md` before adding a credential.

3. **Start the development server**:

   ```bash
   pnpm dev
   ```

   The app is served at `http://localhost:5173`.

## Available Scripts

In the project directory, you can run the following commands:

All scripts are run from the repository root.

* `pnpm dev`: Runs `@orgdown/web` in development mode with HMR.
  `pnpm dev:demo` starts it against a committed demo workspace instead of your
  own — see [`docs/guides/dev-datasets.md`](docs/guides/dev-datasets.md).
* `pnpm --filter @orgdown/api dev`: Runs the local agent bridge, which AI
  features need. See `apps/api/README.md`.
* `pnpm --filter @orgdown/desktop dev`: Opens the Electron shell (build `@orgdown/web` first).
  The shell also owns the global capture chords (`Cmd/Ctrl+Shift+I` for a blank
  capture, `Cmd/Ctrl+Shift+S` for one that records the application in front) and
  the tray item that keeps them alive. See `apps/desktop/README.md`.
* `pnpm build`: Builds every workspace package. `@orgdown/web` runs `tsc -b` for type checking first.
* `pnpm lint`: Lints the whole monorepo using `ESLint`.
* `pnpm type-check`: Runs `tsc --noEmit` in every package that declares the script
  (`@orgdown/api`, which Node runs directly and therefore never compiles).
* `pnpm test`: Runs tests across the workspace using `Vitest`.
* `pnpm preview`: Serves the built web app locally.
* `pnpm storybook`: Starts `Storybook` for component development and viewing.
* `pnpm build-storybook`: Builds `Storybook` as a static web application.
* `pnpm check:secrets`: Scans every committable file for credentials and tracked `.env` files.
* `pnpm package:desktop`: Builds the packaged desktop client for this platform
  (`apps/desktop/dist/…`, unsigned) — see `apps/desktop/README.md`.
* `pnpm check:desktop`: Reads the packaged client and checks that the renderer
  inside it is the build this run produced, that the shell and the service are
  where `ADR-0076` says, and that the version it reports is this workspace's.
* `pnpm verify`: Runs `check:secrets`, `check:docs`, `lint`, `type-check`, `test`,
  `build`, `package:desktop` and `check:desktop` in order — use this before
  opening a pull request. `check:docs` (`ADR-0175`) fails when a document has a
  block of text repeated immediately after itself, which is how the registers
  under `docs/` grew a paragraph five times over; `check:desktop` (`ADR-0187`)
  fails when the packaged application would ship an older interface than the one
  just built.

## Project Structure

The project follows a feature-sliced and domain-driven approach. Workspace
packages are grouped by role: `apps/*` are runnable applications, `packages/*`
are libraries shared between them.

```text
.
├── apps/
│   ├── web/                # @orgdown/web — the OrgDown application
│   │   ├── src/
│   │   │   ├── app/        # Application core: config, providers, router, global styles
│   │   │   ├── pages/      # Page-level components (one per route)
│   │   │   ├── widgets/    # Complex, self-contained UI blocks
│   │   │   ├── features/   # Self-contained business feature modules
│   │   │   ├── entities/   # Business entities (models, UI, API)
│   │   │   └── shared/     # Reusable components, hooks, lib, config, types
│   │   └── .storybook/     # Storybook configuration and theme
│   ├── api/                # @orgdown/api — local agent bridge (holds no credentials)
│   ├── desktop/            # @orgdown/desktop — Electron shell that loads the app (ADR-0011)
├── packages/
│   └── design-tokens/      # @orgdown/design-tokens — Tailwind v4 @theme tokens
├── docs/                   # Product, design, UI/UX and architecture documentation
├── scripts/                # Repository maintenance scripts
└── tsconfig.base.json      # Shared strict TypeScript baseline
```

See `AGENTS.md` for the detailed conventions that apply inside `apps/web`, and
`docs/design-system.md` for the rules the interface follows.

## Key Configurations

* **`pnpm` workspaces**: Declared in `pnpm-workspace.yaml`; packages are linked with the `workspace:*` protocol.
* **`Vite`**: `apps/web/vite.config.ts`.
* **`TypeScript`**: `tsconfig.base.json` holds the shared strict options; each app extends it from its own `tsconfig.json`.
* **`TailwindCSS`**: Design tokens live in `packages/design-tokens/src/tokens.css` and are imported by the app's global stylesheet; `docs/design-system.md` states the rules they encode.
* **`Vitest`**: Configured in `apps/web/vite.config.ts` under the `test` property. Global setup is in `apps/web/.storybook/vitest.setup.ts`.
* **`Storybook`**: Configuration is in `apps/web/.storybook`.
* **`ESLint`**: Configuration is in `eslint.config.js` and covers the whole monorepo.
* **`VS Code` Settings**: Recommended settings are in `.vscode/settings.json`; tasks are in `.vscode/tasks.json`.

## Environment Variables

Environment variables are split by trust boundary:

* **Server-side credentials** live in the repository-root `.env.local` and never
  reach the browser. Start from `.env.example`.
* **Client-safe settings** live in `apps/web/.env.local` and use the `VITE_`
  prefix. Start from `apps/web/.env.example`. They are typed in
  `apps/web/src/vite-env.d.ts` and validated in
  `apps/web/src/shared/config/env.ts`.

`pnpm check:secrets` fails the build if a credential-shaped value would be
shipped to the client or committed. See
`docs/guides/secrets-management.md` for the policy and the rotation procedure.

**AI has no credential at all.** OrgDown does not call model APIs: it drives the
agents you already installed and signed in to (Codex CLI, Claude Code, …)
through the local agent bridge. Which agents exist is answered by the bridge;
which one a workspace uses is stored beside its notes in `.orgdown/config.json`
and chosen under **设置 → 智能**. Grant the agent access to your notes with
`ORGDOWN_WORKSPACE=… pnpm --filter @orgdown/api dev`. See
`docs/architecture/ADRs/0008-local-agents-for-intelligence.md`. Conversations
about a block are kept in `.orgdown/ai/`, never in the notes themselves
([ADR-0009](docs/architecture/ADRs/0009-ai-conversation-storage.md)).

## License

This project is licensed under the [`MIT License`](LICENSE).
