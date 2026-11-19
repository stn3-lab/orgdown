# ADR-0243: The Installer Is a Command, and It Needs a Session

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the goal names a packaged desktop client as
  a deliverable; `E10` had left the `.dmg` undone for a reason nobody had
  measured)
* **Scope**: `apps/desktop/package.json` (`dist:dmg`), `apps/desktop/README.md`;
  relates to `ADR-0076` (how the shell becomes an application) and `ADR-0187`
  (what the gate packages)

## Context

The gate has built and read `OrgDown.app` + `.zip` on every `pnpm verify` since
`ADR-0187`, and `apps/desktop/electron-builder.cjs` says why the macOS targets
are `dir` and `zip`:

> A `dmg` is one word away and needs a window server — `hdiutil` hangs in a
> session that has none, which is a build that looks broken rather than a build
> that needs a desktop.

That sentence was a caution, not a measurement, and `E10` carried it as the
remaining item: *签名与公证（证书是维护者的）、`dmg`（需要窗口服务器）*. Meanwhile a
`.dmg` is how somebody actually installs an application on a Mac, so "the
deliverable includes a packaged desktop client" was true of a `zip` and not of
an installer.

## Decision

**The installer gets a name, and stays out of the gate.**

`apps/desktop/package.json` gains:

```bash
pnpm --filter @orgdown/desktop dist:dmg
```

which is `pnpm build` plus `electron-builder --mac dmg` against the same config
the gate uses. It is documented in `apps/desktop/README.md` under *The
installer*.

It is **not** added to the macOS target list and therefore not to `pnpm verify`,
for two measured reasons:

* electron-builder **downloads a helper** the first time it builds an image
  (`dmgbuild-bundle-arm64`), so a gate that ran it would fail on a machine that
  is merely offline;
* `hdiutil` needs a session with a window server, so the same gate would fail on
  a machine that is merely headless — the failure `ADR-0187` avoided when it
  chose `dir` + `zip`.

The gate keeps checking the thing that matters and can be checked anywhere: the
application inside the image is the application `check:desktop` already reads
(same config, same `dist/mac-arm64/OrgDown.app`), and its face was verified
through the mount below.

## Consequences

**Measured on this machine**, rather than assumed either way:

| Step | Result |
| :--- | :--- |
| `electron-builder --mac dmg` | **exit 0**; `dist/OrgDown-0.1.0-arm64.dmg`, **109,595,962 bytes** (~105 MB), in about 40 s |
| The script form (`pnpm --filter @orgdown/desktop dist:dmg`) | **exit 0** on a second run |
| `hdiutil attach -nobrowse -readonly` | mounts at `/Volumes/OrgDown 0.1.0-arm64` |
| What is inside | `OrgDown.app` (256 MB) and the usual `Applications` symlink |
| The app inside reports | `CFBundleShortVersionString` **0.1.0**, `CFBundleIdentifier` **app.orgdown.desktop**, `NSHumanReadableCopyright` **© OrgDown contributors · MIT** |
| Its icon | every size in `icon.icns` is `#5856D6` with white letters — the product's mark (`ADR-0242`) |
| `hdiutil detach` | ejected cleanly |

So "it needs a window server" is confirmed **where there is one** and remains
the reason it is not in the gate; the caution was right about the constraint and
wrong to leave the artefact unnamed.

## Named, not hidden

* **Renamed `OrgDown Legacy`.** The tree moved to `orgdown-legacy`, and the
  application it packages is now `OrgDown Legacy` with the bundle identifier
  `com.stn3.orgdown-legacy` (the table above was measured before the rename).
  The free editor took both `orgdown` and `com.stn3.orgdown`, so the two can be
  installed and launched side by side to compare behaviour; each keeps its own
  `userData` directory because the name decides it.
* **Unsigned and un-notarised.** Opening this image on another Mac shows
  Gatekeeper's warning; a certificate is the maintainer's, and `E10` keeps that.
* **Not in the gate**, with the two reasons above; `pnpm verify` therefore does
  not prove the image is buildable, only that the application inside it is
  correct.
* **No custom image layout.** Background, icon positions and a licence panel are
  electron-builder's defaults; designing a window of our own is a decision this
  record does not make.
* **Windows and Linux installers were not built** (`nsis`, `deb`, `AppImage`) —
  the same gap `E11` already carries for their package layouts.
* **There is no CI in this repository** (`.github/` does not exist), so nothing
  runs `dist:dmg` on a schedule; it is a maintainer's command until one exists.

## Alternatives considered

* **Add `dmg` to `mac.target`** so the gate builds it. Rejected: it would make
  `pnpm verify` need the network and a window server, which is what `ADR-0187`
  deliberately avoided; a gate that fails on a headless machine is worse than a
  gate that checks the app.
* **Keep shipping only the `zip`.** Rejected: a `.dmg` is what a Mac user
  expects, and it turned out to cost one command — leaving it out was a
  caution, not a decision.
* **Write the `dmg` off as impossible here.** Rejected: it built, mounted and
  detached on this machine, and the `.app` inside was the one with the product's
  mark — measuring it is what turned the caution into a fact.

## Compliance

* `apps/desktop/package.json` (`dist:dmg`), `apps/desktop/README.md` (*The
  installer*).
* The measurement above was taken with the workspace at `0.1.0`; the image's
  name, the app's version and the gate's version all come from that one number
  (`ADR-0143`).
* `pnpm verify` is unchanged and still ends with `package:desktop` +
  `check:desktop`.
