# Design Documentation

This directory holds the design record: the reasoning, the interactive rehearsal,
and the brand kit. Product rules are not here — they live in
`docs/design-system.md`, their values in `packages/design-tokens/src/tokens.css`,
and their states in Storybook.

## Contents

* **`prototype/`** — the interactive design rehearsal: static `HTML`/`CSS`/`JS`,
  no build, opens offline. It is a reference, not shipped code; its `README.md`
  explains how to open it and how to reproduce its checks. Its screenshots and
  reports are written to `prototype/.generated/` and are not committed.
* **`logo/`** — the approved brand kit: SVG masters, construction drawing, Icon
  Composer source and the Xcode asset catalog. Start with `logo/README.md`.
  Generated PNG matrices and preview boards go to `logo/.generated/`.
* **`*.md`** — design research and decisions: `action-led-redesign.md`,
  `da-vinci-shell.md`, `obsidian-alignment.md`, `org-markup-rendering.md`,
  `typography.md`, `universal-chat.md`, `values-as-shapes.md`.
* **Typography** — `typography.md` defines readable type sizes, measures,
  contrast and zoom requirements for interface and prototype work.

## Generated artifacts

Anything a command can rebuild lives in a dot-directory named `.generated/`
inside the artifact that owns it, and is never committed:

```text
docs/design/prototype/.generated/
  screens/     # what a person inspects
  reports/     # what a check reads
docs/design/logo/.generated/
  png/         # the exact-size matrix
  previews/    # preview boards
```

`**/.generated/` is in `.gitignore`. Delete the directory at any time and rebuild
it with the command named in the owning README. When a reviewer needs to see a
screenshot, attach it to the pull request rather than the tree.

A binary is committed only when a build or tool requires it (the three AppIcon
PNGs in the asset catalog) or when it cannot be regenerated.

## File formats

* **Markdown (`.md`)**: preferred for reasoning, decisions and low-fidelity
  flows.
* **HTML/CSS/JS**: for a rehearsal that has to be clicked.
* **SVG**: for drawings, diagrams and brand masters.
* **PNG/JPG**: only under the rule above; otherwise it belongs in `.generated/`.

Remember to keep this documentation synchronized with the design it records.
