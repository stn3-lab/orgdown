# Project Documentation

Welcome to the documentation for your project! This directory is intended to house all important project-related documents.

## Overview

This `docs/` directory serves as a central hub for:

* **Product Requirements**: What the project aims to achieve, user stories, and feature specifications.
* **Design Specifications**: `UI/UX` prototypes, mockups, user flow diagrams, and visual design guidelines.
* **Architecture Decisions**: High-level system design and Architecture Decision Records (`ADRs`).
* **Development Guides**: Practical how-to guides for developers, setup instructions, and troubleshooting.
* **Contribution Guidelines**: Information on how to contribute to the project.

## Navigating These Docs

This documentation is typically organized into several key sections. Below is a suggested structure, which you can adapt to your project's needs:

* `CONTRIBUTING.md`: Essential guidelines for anyone wishing to contribute to the project. Covers setup, coding standards, branch strategy, and the Pull Request process.
* `product/`: Contains Product Requirement Documents (`PRDs`), detailing user stories, feature specifications, business rules, and acceptance criteria.
  * `product/zh-cn/PRD.md` is the product definition and `product/zh-cn/features/`
    the feature documents, one per requirement.
  * The product's own model — the timeline, outputs, the agenda and the chat — is
    written up in `product/zh-cn/product-model.md`; the feature documents stay
    the source of truth for individual requirements.
  * Everything discussed but **not built yet** is collected in
    `product/zh-cn/backlog.md`: one row per idea, with the decision it rests on,
    what done looks like, and the order it is worth doing in. It is a register,
    not a second source of truth — every row points at the document that decides.
* `design/`: Houses the design record: research and decisions, the interactive
  rehearsal under `design/prototype/`, and the brand kit under `design/logo/`.
  Screenshots and reports these tools generate go to a `.generated/` directory
  and are never committed.
  * See `design/README.md` for the directory rules.
* `design-system.md`: The rules the interface follows — materials, colour, type,
  spacing, interaction and accessibility — with the values themselves living in
  `packages/design-tokens/src/tokens.css` and the states in Storybook.
* `architecture/`: (Recommended) Describes the system architecture, including high-level diagrams and Architecture Decision Records (`ADRs`).
  * Create an `architecture/README.md` and an `architecture/ADRs/` subdirectory if needed.
* `guides/`: (Recommended) Offers practical how-to guides for developers, covering common tasks, setup for specific environments, and troubleshooting.
* `research/`: External material the product decisions were checked against —
  each entry scored for content quality and for how much it actually moved a
  decision. See `research/references.md`.

We encourage you to familiarize yourself with these documents and maintain them as your project evolves.

## Where project artifacts live

The repository separates what ships, what explains, what acts, and what is
generated. When adding something, place it by role rather than by convenience:

* `apps/` and `packages/` — code the product loads and ships.
* `docs/` — durable knowledge: product, design, architecture, guides, research.
  A design artifact that has to be clicked lives in `docs/design/prototype/`;
  the brand kit lives in `docs/design/logo/`.
* `scripts/` — tools that act on the product: probes, generators, checks. A tool
  that only serves a rehearsal lives beside that rehearsal, so it stays out of
  the product probe register.
* `**/.generated/` — anything a command can rebuild: screenshots, reports, PNG
  matrices. It is gitignored, safe to delete, and never a review artifact;
  attach a screenshot to the pull request instead.

A binary is committed only when a build or tool requires it (the AppIcon PNGs)
or when it cannot be regenerated. The rehearsal in `docs/design/prototype/` is a
reference, not shipped code: it has no build step and never claims file I/O.

## Getting Started with the Project

For instructions on how to get the project running locally, install dependencies, and use available scripts, please refer to the main `README.md` file in the root of the project.

---

*This documentation should be maintained to be in sync with the project's evolution. If you find any discrepancies or areas for improvement, please update it accordingly.*
