# @orgdown/design-tokens

Single source of truth for the OrgDown visual design tokens (colors, fonts,
type scale, weights). It is a plain CSS file that Tailwind CSS v4 turns into
utilities through its `@theme` directive, so both applications share exactly
one definition.

## Usage

```css
@import 'tailwindcss';
@import '@orgdown/design-tokens/tokens.css';
```

Add `"@orgdown/design-tokens": "workspace:*"` to the consuming app's
`dependencies` so pnpm links the package into its `node_modules`.

## Consumers

* `apps/web` — the OrgDown application, and the only consumer.

## Maintenance

The tokens are the executable source of truth for values; `docs/design-system.md`
states the rules they encode. When you change a value here, check that document's
§3–§5 still describes it — the token wins, and the prose is what has to move.
