# orgdown Brand Assets

The approved identity is **01G D Fold / Centred**, using a 32-unit outward
radius on the paper's two left corners.

## Canonical sources

| Asset | Path |
| --- | --- |
| AppIcon master | `source/masters/default-1024.svg` |
| Web / desktop rounded tile | `source/masters/mark-rounded.svg` |
| Tight glyph | `source/masters/glyph-tight.svg` |
| Construction drawing | `source/geometry.svg` |
| Icon Composer source | `app-icon/AppIcon.icon/` |
| Xcode asset catalog | `app-icon/Assets.xcassets/` |
| Size reference | `size-matrix.csv` |

Start with [`app-icon/README.md`](app-icon/README.md) for the geometry,
appearance rules and Apple integration notes.

## Generated files

The exact-size PNG matrix, preview boards and validation logs are local QA
artifacts. They are written to `.generated/` and are not committed.

```bash
pnpm generate:logo
pnpm generate:logo:all
```

The first command rebuilds the canonical SVG sources, Icon Composer layers and
the three 1024 px asset-catalog images. The second also renders the full PNG
matrix, preview boards and Xcode validation output. `--skip-actool` and
`--skip-ictool` are available when those macOS-only checks are not needed.

Requirements: Python 3, ImageMagick and a Chromium-based browser. The optional
`--all` path also uses Xcode's `actool` and Icon Composer's `ictool` on macOS.

Only the approved production kit is retained here. Concept rounds, alternate
marks, mascot sketches and process renders are excluded.
