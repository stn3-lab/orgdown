# Secrets Management

OrgDown is local-first, but a few capabilities still talk to third-party
services (stock media today; TTS and connectors later). This guide defines where
credentials live and how to keep them out of the browser bundle and out of git.

**AI is not one of them.** OrgDown does not talk to models: it drives the agents
you already installed and signed in to, through the local agent bridge, which
holds no credentials at all. See
[ADR-0008](../architecture/ADRs/0008-local-agents-for-intelligence.md).

The baseline this guide implements is [ADR-0005](../architecture/ADRs/0005-the-machines-boundary-is-the-boundary.md):
the machine is the boundary, no credential reaches the client, and files that hold tokens are `0600`.

## The one rule that matters

**Anything prefixed with `VITE_` is public.** Vite inlines every `VITE_*`
variable into the JavaScript bundle, so any visitor can read it from the
published site or a local build. Never put an API key, token or password behind
that prefix.

Secrets belong to the server, and never to the client. The web app calls the
OrgDown API. The API itself holds no AI credential either: it drives the agents
already installed on the machine (`ADR-0008`), so the only keys in the project
are for the third-party services listed below.

## Where each variable lives

| Location | Scope | Prefix | Committed |
| :--- | :--- | :--- | :--- |
| `.env.example` (repository root) | Server-side template | none | Yes |
| `.env.local` (repository root) | Server-side values | none | **No** |
| `apps/web/.env.example` | Client-safe template | `VITE_` | Yes |
| `apps/web/.env.local` | Client-safe values | `VITE_` | **No** |

`.gitignore` ignores every `.env*` file and re-allows only `.env.example`, so a
new `.env.local` can never be committed by accident.

## Client-safe variables

Only these may use the `VITE_` prefix:

* `VITE_APP_ENV` — `development`, `test` or `production`.
* `VITE_API_BASE_URL` — address of the OrgDown API.
* `VITE_DEBUG` — verbose client logging.

They are typed in `apps/web/src/vite-env.d.ts` and validated in
`apps/web/src/shared/config/env.ts`.

## Server-side variables

These stay at the repository root and are consumed by the API/worker services
introduced alongside the integrations that need them:

* Speech — `ELEVENLABS_API_KEY`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`
* Stock media — `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`, `PIXABAY_API_KEY`
* Infrastructure — `DATABASE_URL`, `REDIS_URL`, `S3_*`

Notably absent: AI provider keys. They were part of an earlier design and are no
longer used by anything, so they have been removed from the template rather than
left as dead configuration.

## The bridge's trust boundary

Holding no credentials is not the same as being harmless: the local bridge can
start an agent, write into the journal and run the transcriber, all with the
user's own access. So it answers only requests that come from this machine's own
windows — a loopback `Host` and, when a browser sends one, a loopback `Origin`.
A page on the web is refused with `403` before its body is read, and nothing is
served to a name the bridge was not asked for. See
[ADR-0023](../architecture/ADRs/0023-the-bridge-answers-only-this-machine.md).

## Automated guardrails

* `apps/web/src/shared/config/env.ts` exposes `assertNoSecretsInClientEnv()`,
  called during bootstrap. It refuses to start the app if a secret-shaped
  `VITE_*` variable is present.
* `scripts/check-secrets.mjs` scans every committable file for credential
  patterns and for tracked `.env` files. Run it with `pnpm run check:secrets`,
  or as part of `pnpm run verify`.

## If a credential leaks

1. **Rotate it immediately** in the provider console. Assuming a key is safe
   because it sat in a git-ignored file is how secrets get abused.
2. Remove it from the working tree and, if it was committed, from git history.
3. If it was ever shipped in a client build, treat it as public: rotate first,
   investigate second.
4. Record the incident and the rotation so the next review can verify it.

## Conventions

* One variable per line, `KEY=value`, no quotes unless the value contains spaces.
* Group variables with a comment header (`# --- Speech services ---`).
* Keep `.env.example` in sync whenever a variable is added or removed.
* Never log environment values; log the variable name only.
