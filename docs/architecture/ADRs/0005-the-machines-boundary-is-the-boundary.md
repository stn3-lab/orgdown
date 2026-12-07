# ADR-0005: The Machine's Boundary Is the Boundary

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`server.ts`, `agents/`, `capture/`, `transcribe/`, `links/`, `web/`),
  `scripts/check-secrets.mjs`, `docs/guides/secrets-management.md`; `F-DP-001`, `F-OI-004`;
  `ADR-0002`, `ADR-0003`, `ADR-0008`, `ADR-0023`, `ADR-0050`, `ADR-0065`

## Context

OrgDown runs programs that read a user's whole workspace, publishes pages to a network, and hands
text to command-line agents that may talk to somebody's cloud. Each of those was decided in an ADR
of its own as it was built. What was missing is the baseline they share — the sentence a reviewer
can check a new feature against, and the list of things we deliberately do *not* do.

## Decision

### 1. The boundary is the machine, and the routes say so

The local bridge answers only this machine's own windows (`ADR-0023`): loopback binding and a host
check, covered by tests that call every route from an address that is not this machine and expect a
403. There is **no LAN exception left**: publishing notes and the calendar feeds that used to be the
one readable thing on the network were removed (note sharing in Round 1, calendar publishing and
LAN access in the Wave 1A cleanup), so the socket binds `127.0.0.1` and stays there.

### 2. No credential reaches the client, and the client needs none

Nothing secret is behind `VITE_*`: Vite inlines those into the bundle, so a key there is a key
published (`docs/guides/secrets-management.md`). Intelligence runs on the agents the user already
installed and signed in to (`ADR-0008`), and the bridge holds no model credential at all. The rule
is enforced, not just documented: `scripts/check-secrets.mjs` fails the build when a non-template
`.env*` file is tracked or a credential-shaped string is committed, and `pnpm verify` runs it first.

### 3. Files that hold secrets are `0600`

The bookmarklet token (`.orgdown/clip-token`) is written with mode `0600`, because it is the whole
of what a page needs to write into the journal. The workspace's own documents are the user's files
under the user's permissions; the application does not narrow them and does not broaden them.

### 4. A route that reaches the network goes through the bridge

The one outbound request the service makes on a reader's behalf is a page title for a link card
(`ADR-0217`): the reader pressed the affordance in their own note, which is the consent, and the
answer is one `<title>` with a timeout and a size cap. Nothing is written. Publishing a note or a
calendar feed to the network is no longer possible — both were removed.

### 5. Nothing runs a program that the user did not name

Agents are the programs this service starts (`ADR-0008`), and each one runs only when a request
names it from the workspace's own configuration. There is no plugin host: the plugin system — its
manifest, permission vocabulary, child processes and enable switch — was removed in the Wave 1A
cleanup, and `ADR-0003` is kept as superseded history rather than as a description of the product.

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
  token, or run a program without an explicit action? If yes, it needs an ADR. The plugin system
  and both publishing features were removed under exactly that test.
* The honest gaps are named: the clip token is a plaintext secret in a `0600` file, so any process
  running as this user can read it; and an agent may send a note's text to its own vendor.
* `pnpm verify` starts with the secret scan, so the rule about credentials is enforced by the same
  gate as the tests.

## Alternatives considered

* **A hosted sync/backup service with accounts.** It would need authn/z, key management and a
  privacy policy — a company, not a feature (`ADR-0004` answers the sync question without one).
* **Encrypting documents with an application-held key.** The file stops being readable by the
  programs the workspace exists for.
* **Blocking agents from the network.** It is their process and their account; what this project
  controls is which agent is asked and what it is shown.

## Compliance

* `apps/api/src/server.test.ts` — every route called from another machine answers 403.
* `apps/api/src/request-guard.test.ts` — a request addressed to another name, or made by a page
  on the web, is refused before its body is read.
* `scripts/check-secrets.mjs` (run first in `pnpm verify`) — no non-template `.env*` file is
  tracked, and no committed file carries a credential-shaped string.
* `pnpm verify` — the whole gate.
