# orgdown AppIcon Kit

Production handoff for the approved **01G D Fold / Centred** app icon, with
32-unit outward radii on the paper's two left corners.

## Mark

The icon is a folded sheet that resolves as both a D and a downward fold. The
circular counter is the eye of the form; there is no added eye dot. Keep the
arc, counter, stem and fold unchanged across appearances.

## Contents

| Path | Purpose |
| --- | --- |
| `../source/masters/` | Editable SVG masters: Default, Rounded Mark, Dark, Tinted, Mono, Mono Reverse, Glyph, Glyph Tight, Glyph Clearspace |
| `../source/geometry.svg` | Technical construction drawing; guides never enter production art |
| `AppIcon.icon/` | Icon Composer 2 layered source for iOS 26/27 |
| `Assets.xcassets/AppIcon.appiconset/` | Modern iOS 18+ asset catalog with Default, Dark and Tinted slots |
| `../.generated/png/` | Optional exact-size PNG matrix, 16-1024 px |
| `../.generated/previews/` | Optional acceptance, geometry and Home Screen boards |
| `../.generated/validation/` | Optional `actool` and `ictool` logs |
| `../size-matrix.csv` | Pixel-size map and recommended context |

## Geometry

- Canvas: `1024 x 1024`, square, full bleed.
- Optical frame: `608 x 608`.
- Outer arc radius: `304`.
- Paper counter radius: `112`.
- Left paper corner radius: `32`.
- Fold legs: `304` and `304`.
- Measured area centroid: approximately `X = -0.1 px`, `Y = -9.1 px`.
- Retained optical rise: `9 px` above geometric centre.
- Minimum canvas margin: `176 px`.
- Glyph clear space outside the tile: `56 px` (half the counter radius).

The D's optical frame starts at `240,216`, ends at `848,520` on the horizontal,
and returns to `544,824`. Its left corners use a `32`-unit outward radius. All
values are source units on the 1024 canvas.

## Color

| Token | Hex | Role |
| --- | --- | --- |
| Blue | `#2F6BE0` | Default full-bleed ground |
| Paper | `#F4EEE3` | Folded sheet |
| Sky | `#8CB7F5` | Folded corner |
| Ink | `#0B2239` | Documentation and mono |
| Dark top | `#07152F` | Dark appearance top |
| Dark bottom | `#0D2853` | Dark appearance bottom |

Dark uses `#EDE4D5` paper and `#6D9EF0` fold. Tinted is transparent white and
gray luminance art. Orange `#F28A4B` is documentation-only and must not enter
the app icon.

## Appearance rules

- **Default:** exact 01G composition; fully opaque.
- **Dark:** same geometry on a saturated navy gradient; not a black box.
- **Tinted:** transparent luminance source. The OS supplies the user's tint.
- **Clear Light / Clear Dark:** system-rendered from `AppIcon.icon`.
- **Mono / Mono Reverse:** transparent one-ink marks for non-system surfaces.
- **Glyph:** transparent color artwork for splash, loading and editorial use.
  `glyph-tight.svg` has no padding; `glyph-clearspace.svg` includes 56 units
  on every side.

Do not pre-mask the icon. Do not bake shadows, specular highlights, glass blur
or a rounded-square outline. The OS applies those effects.

Preview the tinted master through Icon Composer or a tinted system surface.
Its paper is white by design, so a white document background hides most of it.

## Apple integrations

### Icon Composer

Open `AppIcon.icon` in Icon Composer. It uses a background fill plus
two foreground groups: Paper and Fold. The layers are intentionally flat and
are allowed to receive the system's outer liquid-glass treatment.

### Asset catalog

Add `Assets.xcassets` to an Xcode target and select `AppIcon`.
The set contains the three modern 1024 px slots: Any Appearance, Dark and Tinted.
The optional PNG matrix is for handoff and verification; Xcode derives the
device sizes from the three committed 1024 px catalog images.

## Validation

- `actool`: **PASS**
- `ictool`: **PASS**
- `svg_audit`: Default **100/100**, Tinted **99/100**, Glyph **99/100**,
  Mono and Mono Reverse **98/100**, Glyph Tight and Glyph Clearspace
  **100/100**. Dark is **92/100**; its only warning is the intentional
  Dark-only gradient. The construction drawing is **80/100** because its
  measurement guides are intentionally more complex than production art.
- Icon Composer renders:

```text
OK     Default      default-1024.png
OK     Dark         dark-1024.png
OK     TintedLight  tinted-light-1024.png
OK     TintedDark   tinted-dark-1024.png
OK     ClearLight   clear-light-1024.png
OK     ClearDark    clear-dark-1024.png
OK     Default      default-180.png
OK     Dark         dark-180.png
OK     TintedLight  tinted-light-180.png
```

Re-run generation with:

```bash
pnpm generate:logo
pnpm generate:logo:all
```

## Small sizes

The same 112-unit counter remains readable at 16 px. No separate small-size
cut is shipped; adding one would create an unnecessary second drawing.

## Clear space

Keep half the counter radius (`56` source units) clear when the glyph is used
outside its containing icon tile. Inside the app icon, preserve at least the
documented 176-unit canvas margin.

## Trademark

This kit provides production artwork, not trademark clearance. Complete a
professional trademark and reverse-image search before public launch.
