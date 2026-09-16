# ADR-0005: The Machine's Boundary Is the Boundary

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`server.ts`, `share/`, `calendar/`, `network.ts`, `plugins/`, `agents/`),
  `scripts/check-secrets.mjs`, `docs/guides/secrets-management.md`; `F-DP-001`, `F-OI-004`,
  `F-DP-003`; `ADR-0002`, `ADR-0003`, `ADR-0008`, `ADR-0023`, `ADR-0050`, `ADR-0065`

## Context

OrgDown runs programs that read a user's whole workspace, publishes pages to a network, and hands
text to command-line agents that may talk to somebody's cloud. Each of those was decided in an ADR
of its own as it was built. What was missing is the baseline they share — the sentence a reviewer
can check a new feature against, and the list of things we deliberately do *not* do.

## Decision

### 1. The boundary is the machine, and the routes say so

The local bridge answers only this machine's own windows (`ADR-0023`): loopback binding and a host
check, covered by tests that call every route from an address that is not this machine and expect a
403. One exception exists and it is a **pattern rather than a switch**: published read-only pages —
a shared note, its assets, a calendar feed — when the workspace says the LAN may read them
(`ADR-0050`). Every route that can *write*, run a program or hand out a token stays loopback-only,
including the LAN-exposed ones' own controls.

### 2. No credential reaches the client, and the client needs none

Nothing secret is behind `VITE_*`: Vite inlines those into the bundle, so a key there is a key
published (`docs/guides/secrets-management.md`). Intelligence runs on the agents the user already
installed and signed in to (`ADR-0008`), and the bridge holds no model credential at all. The rule
is enforced, not just documented: `scripts/check-secrets.mjs` fails the build when a non-template
`.env*` file is tracked or a credential-shaped string is committed, and `pnpm verify` runs it first.

### 3. Files that hold secrets are `0600`

The share registry (`.orgdown/shares.json`) and the published calendar addresses are written with
mode `0600`, because they hold tokens that are the whole of an address's secret. The workspace's
own documents are the user's files under the user's permissions; the application does not narrow
them and does not broaden them.

### 4. A published page is a token, and it says so to crawlers

Publishing mints an opaque per-note token; the page is served only through it, carries
`X-Robots-Tag: noindex, nofollow` **unless the publisher asked to be found** (the switch exists now:
`ADR-0066`) and `Cache-Control: no-store` either way, and can read only that note and the
attachments under it. A password is optional and never stored: the file keeps a scrypt salt and
digest, and the session cookie is an HMAC of the token keyed by the password. Revoking deletes the
token, which is the only copy of the answer.

### 5. A plugin is not sandboxed, and we say so

`ADR-0003` (and its surface, `ADR-0065`) treats a plugin as the user's own program: permissions are
a closed vocabulary, only the declared ones are granted, nothing runs without being asked, and the
bridge never claims to contain a process it started. A host that *could* contain one — a container,
WASM — would be a new ADR, and the vocabulary has a name ready for it.

### 6. We do not encrypt the workspace, and that is a decision

There is no OrgDown encryption at rest. The documents are plain text so that Emacs, `git` and a
stranger's tooling can read them (`ADR-0002`); encrypting them with a key only this application
holds would end that, and encrypting them with one the user holds is a file-system feature that
already exists (FileVault, LUKS, an encrypted volume). Credentials are a different case and are not
written into the workspace at all.

### 7. Nothing leaves the machine that the user did not ask for

No telemetry, no account, no call to a service of ours. Two things do leave, and both are the
user's own act: a **published page**, read by whoever has its address, and a **request to an agent**,
which is a program the user chose and whose own network use is under the user's account — a boundary
this project does not cross and does not pretend to police (`ADR-0008`).

## Consequences

* A reviewer has one paragraph to check a feature against: does it widen the boundary, hand out a
  token, or run a program without an explicit action? If yes, it needs an ADR.
* The honest gaps are named: a share token is a plaintext secret in a `0600` file, so any process
  running as this user can read it; an agent may send a note's text to its own vendor; and a plugin
  can do anything the user can.
* `pnpm verify` starts with the secret scan, so the rule about credentials is enforced by the same
  gate as the tests.

## Alternatives considered

* **A hosted sync/backup service with accounts.** It would need authn/z, key management and a
  privacy policy — a company, not a feature (`ADR-0004` answers the sync question without one).
* **Encrypting documents with an application-held key.** The file stops being readable by the
  programs the workspace exists for.
* **Sandboxing plugins by default.** We could not do it honestly for a child process
  (`ADR-0003`), and a sandbox we cannot enforce is worse than a boundary we state.
* **A permission prompt per run rather than an enable switch.** The switch is about trust and lives
  with the workspace; a prompt per run trains people to dismiss prompts (`ADR-0065`).
* **Blocking agents from the network.** It is their process and their account; what this project
  controls is which agent is asked and what it is shown.

## Compliance

* `apps/api/src/server.test.ts` — every route called from another machine answers 403, including
  `/plugins/run`, `/plugins/enable`, `/share/publish` and the state routes; the LAN exception
  matches the published-page pattern only.
* `apps/api/src/share/shares.test.ts` — the registry file is written `0600`.
* `apps/api/src/share/password.test.ts` — scrypt with a per-share salt, and an unlock that survives
  a restart without storing anything.
* `scripts/check-secrets.mjs` (run first in `pnpm verify`) — no non-template `.env*` file is
  tracked, and no committed file carries a credential-shaped string.
* `apps/api/src/plugins/handler.test.ts` and `run.test.ts` — a plugin that did not declare a
  permission is refused before any process exists.
* `pnpm verify` — the whole gate.
