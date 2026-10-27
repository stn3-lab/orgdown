#!/usr/bin/env python3
"""Generate the production AppIcon kit for orgdown's 01G D Fold mark."""

from __future__ import annotations

import argparse
import base64
import csv
import html
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent
ROOT = REPO_ROOT / "docs" / "design" / "logo"
SOURCE = ROOT / "source"
MASTERS = SOURCE / "masters"
CONSTRUCTION = SOURCE
GENERATED = ROOT / ".generated"
PNG = GENERATED / "png"
APPICON = ROOT / "app-icon"
ASSETS = APPICON / "Assets.xcassets"
APPICONSET = ASSETS / "AppIcon.appiconset"
ICON_COMPOSER = APPICON / "AppIcon.icon"
ICON_ASSETS = ICON_COMPOSER / "Assets"
PREVIEWS = GENERATED / "previews"
ICON_RENDERS = PREVIEWS / "icon-composer"
VALIDATION = GENERATED / "validation"

ICTOOL = Path(
    "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/"
    "Contents/Executables/ictool"
)
CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "google-chrome",
    "chromium",
    "chromium-browser",
    "microsoft-edge",
]

INK = "#0B2239"
PAPER = "#F4EEE3"
BLUE = "#2F6BE0"
SKY = "#8CB7F5"
ORANGE = "#F28A4B"
DARK_TOP = "#07152F"
DARK_BOTTOM = "#0D2853"
DARK_PAPER = "#EDE4D5"
DARK_SKY = "#6D9EF0"
PAPER_CORNER_RADIUS = 32
TILE_CORNER_RADIUS = 224

PATH_D = (
    f"M{240 + PAPER_CORNER_RADIUS} 216H544A304 304 0 0 1 848 520"
    f"H544V824H{240 + PAPER_CORNER_RADIUS}"
    f"A{PAPER_CORNER_RADIUS} {PAPER_CORNER_RADIUS} 0 0 1 240 "
    f"{824 - PAPER_CORNER_RADIUS}V{216 + PAPER_CORNER_RADIUS}"
    f"A{PAPER_CORNER_RADIUS} {PAPER_CORNER_RADIUS} 0 0 1 "
    f"{240 + PAPER_CORNER_RADIUS} 216Z "
    "M288 512A112 112 0 1 0 512 512A112 112 0 1 0 288 512Z"
)
PATH_FOLD = "M544 520H848L544 824Z"

SIZES = [
    16,
    20,
    24,
    29,
    32,
    40,
    48,
    58,
    60,
    64,
    76,
    80,
    87,
    120,
    128,
    152,
    167,
    180,
    256,
    512,
    1024,
]

SIZE_USES = {
    16: "macOS menu bar / smallest reference",
    20: "iOS notifications @1x",
    24: "small UI contexts",
    29: "iOS Settings @1x",
    32: "iOS notifications @1x / macOS",
    40: "iOS notifications @2x",
    48: "macOS toolbar",
    58: "iOS Settings @2x",
    60: "iPad notifications @3x",
    64: "macOS Dock",
    76: "iPad Home @1x",
    80: "Spotlight @2x",
    87: "iOS Settings @3x",
    120: "iPhone Home @2x",
    128: "macOS Finder",
    152: "iPad Home @2x",
    167: "iPad Pro Home @2x",
    180: "iPhone Home @3x",
    256: "legacy App Store / macOS @2x",
    512: "App Store / macOS",
    1024: "App Store marketing / master",
}


def svg_document(
    title: str,
    body: str,
    view_box: str = "0 0 1024 1024",
    width: int = 1024,
    height: int = 1024,
) -> str:
    """Wrap vector artwork in a complete, accessible SVG document."""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" '
        f'width="{width}" height="{height}" role="img" '
        f'aria-label="{html.escape(title, quote=True)}">\n'
        f"  <title>{html.escape(title)}</title>\n"
        f"{body}\n"
        "</svg>\n"
    )


def paper_path(fill: str = PAPER) -> str:
    """Return the folded-paper silhouette with its negative-space counter."""
    return (
        f'  <path fill="{fill}" fill-rule="evenodd" d="{PATH_D}"/>\n'
    )


def fold_path(fill: str = SKY, opacity: float | None = None) -> str:
    """Return the folded corner triangle."""
    opacity_attr = f' opacity="{opacity:g}"' if opacity is not None else ""
    return f'  <path fill="{fill}"{opacity_attr} d="{PATH_FOLD}"/>\n'


def default_body() -> str:
    """Return the approved 01G composition."""
    return (
        f'  <rect width="1024" height="1024" fill="{BLUE}"/>\n'
        + paper_path()
        + fold_path()
    )


def rounded_tile_body() -> str:
    """Return the pre-masked tile used outside Apple's icon pipeline."""
    return (
        f'  <rect width="1024" height="1024" rx="{TILE_CORNER_RADIUS}" '
        f'fill="{BLUE}"/>\n'
        + paper_path()
        + fold_path()
    )


def dark_body() -> str:
    """Return the flat-production dark appearance without system effects."""
    return f"""  <defs>
    <linearGradient id="dark-ground" x1="512" y1="0" x2="512" y2="1024" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="{DARK_TOP}"/>
      <stop offset="1" stop-color="{DARK_BOTTOM}"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#dark-ground)"/>
{paper_path(DARK_PAPER)}{fold_path(DARK_SKY)}"""


def tinted_body() -> str:
    """Return the transparent luminance source used by the iOS tinted slot."""
    return paper_path("#FFFFFF") + fold_path("#949494")


def mono_body() -> str:
    """Return a one-ink transparent mark for light surfaces."""
    return paper_path(INK) + fold_path(INK, 0.42)


def mono_reverse_body() -> str:
    """Return a one-ink transparent mark for dark surfaces."""
    return paper_path("#FFFFFF") + fold_path("#FFFFFF", 0.52)


def glyph_body() -> str:
    """Return the colour glyph without the blue tile."""
    return paper_path() + fold_path()


def guide_body() -> str:
    """Return construction guides as a separate technical drawing."""
    grid_lines = []
    for value in range(160, 865, 64):
        grid_lines.append(
            f'  <path d="M160 {value}H864M{value} 160V864" '
            'stroke="#8CB7F5" stroke-width="1.5" opacity=".16"/>'
        )
    return (
        default_body()
        + '  <g aria-label="construction guides">\n'
        + "\n".join(grid_lines)
        + "\n"
        + f'  <rect x="102" y="102" width="820" height="820" fill="none" '
        f'stroke="{ORANGE}" stroke-width="2" stroke-dasharray="10 12" opacity=".5"/>\n'
        + f'  <path d="M512 128V896M128 512H896" fill="none" '
        f'stroke="{ORANGE}" stroke-width="2.5" opacity=".72"/>\n'
        + f'  <circle cx="512" cy="512" r="11" fill="none" '
        f'stroke="{ORANGE}" stroke-width="3"/>\n'
        + '  <rect x="208" y="216" width="608" height="608" fill="none" '
        'stroke="#FFFFFF" stroke-width="2" stroke-dasharray="9 10" opacity=".42"/>\n'
        + f'  <rect x="240" y="216" width="608" height="608" fill="none" '
        f'stroke="{ORANGE}" stroke-width="3" opacity=".94"/>\n'
        + f'  <circle cx="544" cy="520" r="304" fill="none" '
        f'stroke="{ORANGE}" stroke-width="3" opacity=".94"/>\n'
        + f'  <path d="{PATH_FOLD}" fill="none" stroke="{ORANGE}" '
        'stroke-width="3" opacity=".94"/>\n'
        + '  <circle cx="400" cy="512" r="112" fill="none" '
        'stroke="#FFFFFF" stroke-width="3.5" opacity=".98"/>\n'
        + f'  <path d="M480 512H544" fill="none" stroke="{ORANGE}" stroke-width="4"/>\n'
        + f'  <path d="M512 512V520" fill="none" stroke="{ORANGE}" stroke-width="4"/>\n'
        + '  <circle cx="512" cy="512" r="7" fill="#FFFFFF" opacity=".75"/>\n'
        + f'  <circle cx="544" cy="520" r="7" fill="{ORANGE}"/>\n'
        + '  <circle cx="400" cy="512" r="6" fill="#FFFFFF"/>\n'
        + f'  <circle cx="{240 + PAPER_CORNER_RADIUS}" '
        f'cy="{216 + PAPER_CORNER_RADIUS}" r="{PAPER_CORNER_RADIUS}" '
        f'fill="none" stroke="{ORANGE}" stroke-width="2.5" '
        'stroke-dasharray="7 7" opacity=".82"/>\n'
        + f'  <circle cx="{240 + PAPER_CORNER_RADIUS}" '
        f'cy="{824 - PAPER_CORNER_RADIUS}" r="{PAPER_CORNER_RADIUS}" '
        f'fill="none" stroke="{ORANGE}" stroke-width="2.5" '
        'stroke-dasharray="7 7" opacity=".82"/>\n'
        + "  </g>\n"
    )


def write_text(path: Path, content: str) -> None:
    """Create a parent directory and write UTF-8 text."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def require_command(command: str, reason: str) -> None:
    """Fail with an actionable message when a generated target needs a tool."""
    if shutil.which(command) is None:
        raise RuntimeError(f"{reason}\nMissing command: {command}")


def find_chrome() -> str:
    """Return a Chromium-based browser executable."""
    for candidate in CHROME_CANDIDATES:
        if candidate.startswith("/") and Path(candidate).is_file():
            return candidate
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
    raise RuntimeError(
        "A Chromium-based browser is required to render preview boards."
    )


def render_exact(svg: Path, size: int, destination: Path, opaque: bool) -> None:
    """Render one SVG at an exact pixel size with headless Chrome."""
    chrome = find_chrome()
    require_command("magick", "ImageMagick is required to render SVG files to PNG.")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="orgdown-render-") as temp:
        temp_path = Path(temp)
        data = base64.b64encode(svg.read_bytes()).decode("ascii")
        page = (
            "<!doctype html><html><head><style>"
            f"html,body{{margin:0;padding:0;background:transparent;"
            f"width:{size}px;height:{size}px;overflow:hidden}}"
            f"img{{display:block;width:{size}px;height:{size}px}}"
            "</style></head><body>"
            f'<img src="data:image/svg+xml;base64,{data}" alt="">'
            "</body></html>"
        )
        html_path = temp_path / "render.html"
        write_text(html_path, page)
        screenshot = temp_path / "render.png"
        result = subprocess.run(
            [
                chrome,
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                "--no-first-run",
                "--no-default-browser-check",
                "--force-device-scale-factor=1",
                "--default-background-color=00000000",
                f"--window-size={size},{size}",
                "--run-all-compositor-stages-before-draw",
                "--virtual-time-budget=1000",
                f"--user-data-dir={temp_path / 'profile'}",
                f"--screenshot={screenshot}",
                html_path.as_uri(),
            ],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=45,
        )
        if result.returncode != 0 or not screenshot.is_file():
            raise RuntimeError(f"Chrome could not render {svg.name}")
        command = ["magick", str(screenshot), "-colorspace", "sRGB"]
        if opaque:
            command.extend(["-alpha", "off"])
        command.extend(["-strip", str(destination)])
        subprocess.run(command, check=True)


def create_svg_masters() -> list[Path]:
    """Create all approved vector variants and the construction drawing."""
    documents = {
        "default-1024.svg": svg_document(
            "orgdown app icon, Default, 01G D Fold Centred",
            default_body(),
        ),
        "mark-rounded.svg": svg_document(
            "orgdown mark, rounded tile for web and desktop",
            rounded_tile_body(),
        ),
        "dark-1024.svg": svg_document(
            "orgdown app icon, Dark",
            dark_body(),
        ),
        "tinted-1024.svg": svg_document(
            "orgdown app icon, Tinted luminance source",
            tinted_body(),
        ),
        "mono-1024.svg": svg_document(
            "orgdown app icon, Mono for light surfaces",
            mono_body(),
        ),
        "mono-reverse-1024.svg": svg_document(
            "orgdown app icon, Mono for dark surfaces",
            mono_reverse_body(),
        ),
        "glyph-1024.svg": svg_document(
            "orgdown glyph, transparent background",
            glyph_body(),
        ),
        "glyph-tight.svg": svg_document(
            "orgdown glyph, tight 608-unit crop",
            glyph_body(),
            view_box="240 216 608 608",
            width=608,
            height=608,
        ),
        "glyph-clearspace.svg": svg_document(
            "orgdown glyph, 56-unit clear space",
            glyph_body(),
            view_box="184 160 720 720",
            width=720,
            height=720,
        ),
    }
    for name, document in documents.items():
        write_text(MASTERS / name, document)
    write_text(
        CONSTRUCTION / "geometry.svg",
        svg_document(
            "orgdown app icon construction, 01G D Fold Centred",
            guide_body(),
        ),
    )
    return [MASTERS / name for name in documents]


def create_layer_assets() -> None:
    """Create alpha-only layer assets for Icon Composer."""
    write_text(
        ICON_ASSETS / "paper-layer.svg",
        svg_document(
            "orgdown paper layer",
            paper_path("#FFFFFF"),
        ),
    )
    write_text(
        ICON_ASSETS / "fold-layer.svg",
        svg_document(
            "orgdown fold layer",
            fold_path("#FFFFFF"),
        ),
    )


def create_icon_composer_document() -> None:
    """Create the validated two-layer Icon Composer package."""
    document = {
        "fill-specializations": [
            {
                "value": {
                    "automatic-gradient": (
                        "extended-srgb:0.18431,0.41961,0.87843,1.00000"
                    )
                }
            },
            {
                "appearance": "dark",
                "value": {
                    "linear-gradient": [
                        "extended-srgb:0.02745,0.08235,0.18431,1.00000",
                        "extended-srgb:0.05098,0.15686,0.32549,1.00000",
                    ]
                },
            },
        ],
        "groups": [
            {
                "layers": [
                    {
                        "fill-specializations": [
                            {
                                "value": {
                                    "solid": (
                                        "extended-srgb:0.95686,0.93333,0.89020,1.00000"
                                    )
                                }
                            },
                            {
                                "appearance": "dark",
                                "value": {
                                    "solid": (
                                        "extended-srgb:0.92941,0.89412,0.83529,1.00000"
                                    )
                                },
                            },
                            {
                                "appearance": "tinted",
                                "value": {
                                    "solid": (
                                        "extended-srgb:1.00000,1.00000,1.00000,1.00000"
                                    )
                                },
                            },
                        ],
                        "glass": False,
                        "image-name": "paper-layer.svg",
                        "name": "Paper",
                    }
                ],
                "lighting": "combined",
                "shadow": {"kind": "none", "opacity": 0.0},
                "specular": False,
                "translucency": {"enabled": False, "value": 0.0},
            },
            {
                "layers": [
                    {
                        "fill-specializations": [
                            {
                                "value": {
                                    "solid": (
                                        "extended-srgb:0.54902,0.71765,0.96078,1.00000"
                                    )
                                }
                            },
                            {
                                "appearance": "dark",
                                "value": {
                                    "solid": (
                                        "extended-srgb:0.42745,0.61961,0.94118,1.00000"
                                    )
                                },
                            },
                            {
                                "appearance": "tinted",
                                "value": {
                                    "solid": "extended-gray:0.58000,1.00000"
                                },
                            },
                        ],
                        "glass": False,
                        "image-name": "fold-layer.svg",
                        "name": "Fold",
                    }
                ],
                "lighting": "combined",
                "shadow": {"kind": "none", "opacity": 0.0},
                "specular": False,
                "translucency": {"enabled": False, "value": 0.0},
            },
        ],
        "supported-platforms": {"squares": "shared"},
    }
    write_text(
        ICON_COMPOSER / "icon.json",
        json.dumps(document, ensure_ascii=True, indent=2) + "\n",
    )


def create_png_matrix() -> None:
    """Render every required exact-size PNG for all six distribution variants."""
    variants = {
        "default": (MASTERS / "default-1024.svg", True),
        "dark": (MASTERS / "dark-1024.svg", True),
        "tinted": (MASTERS / "tinted-1024.svg", False),
        "mono": (MASTERS / "mono-1024.svg", False),
        "mono-reverse": (MASTERS / "mono-reverse-1024.svg", False),
        "glyph": (MASTERS / "glyph-1024.svg", False),
    }
    for slug, (svg, opaque) in variants.items():
        print(f"Rendering {slug}...")
        for size in SIZES:
            render_exact(svg, size, PNG / slug / f"{size}.png", opaque)


def create_appiconset() -> None:
    """Create the modern iOS 18+ asset catalog with three appearances."""
    APPICONSET.mkdir(parents=True, exist_ok=True)
    for source, destination, opaque in [
        (
            MASTERS / "default-1024.svg",
            APPICONSET / "AppIcon-1024.png",
            True,
        ),
        (
            MASTERS / "dark-1024.svg",
            APPICONSET / "AppIcon-1024-dark.png",
            True,
        ),
        (
            MASTERS / "tinted-1024.svg",
            APPICONSET / "AppIcon-1024-tinted.png",
            False,
        ),
    ]:
        render_exact(source, 1024, destination, opaque)
    contents = {
        "images": [
            {
                "filename": "AppIcon-1024.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            },
            {
                "appearances": [{"appearance": "luminosity", "value": "dark"}],
                "filename": "AppIcon-1024-dark.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            },
            {
                "appearances": [{"appearance": "luminosity", "value": "tinted"}],
                "filename": "AppIcon-1024-tinted.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            },
        ],
        "info": {"author": "xcode", "version": 1},
    }
    write_text(
        APPICONSET / "Contents.json",
        json.dumps(contents, ensure_ascii=True, indent=2) + "\n",
    )


def export_icon_composer() -> list[str]:
    """Render all system appearances and return the validation log."""
    ICON_RENDERS.mkdir(parents=True, exist_ok=True)
    renditions = [
        ("default-1024.png", "Default", None),
        ("dark-1024.png", "Dark", None),
        ("tinted-light-1024.png", "TintedLight", 0.63),
        ("tinted-dark-1024.png", "TintedDark", 0.63),
        ("clear-light-1024.png", "ClearLight", None),
        ("clear-dark-1024.png", "ClearDark", None),
        ("default-180.png", "Default", None),
        ("dark-180.png", "Dark", None),
        ("tinted-light-180.png", "TintedLight", 0.63),
    ]
    log = []
    for filename, rendition, tint in renditions:
        size = 180 if filename.endswith("-180.png") else 1024
        command = [
            str(ICTOOL),
            str(ICON_COMPOSER),
            "--export-image",
            "--output-file",
            str(ICON_RENDERS / filename),
            "--platform",
            "iOS",
            "--rendition",
            rendition,
            "--width",
            str(size),
            "--height",
            str(size),
            "--scale",
            "1",
            "--design-generation",
            "27",
        ]
        if tint is not None:
            command.extend(
                ["--tint-color", str(tint), "--tint-strength", "0.40"]
            )
        result = subprocess.run(
            command,
            check=False,
            capture_output=True,
            text=True,
        )
        state = "OK" if result.returncode == 0 else "FAILED"
        log.append(f"{state:6} {rendition:12} {filename}")
        if result.returncode != 0:
            detail = (result.stderr or result.stdout).strip()
            log.append(detail)
    return log


def validate_appiconset() -> tuple[bool, str]:
    """Compile the modern appiconset with Xcode's actool."""
    with tempfile.TemporaryDirectory(prefix="orgdown-actool-") as temp:
        command = [
            "xcrun",
            "actool",
            str(ASSETS),
            "--compile",
            temp,
            "--platform",
            "iphoneos",
            "--minimum-deployment-target",
            "18.0",
            "--app-icon",
            "AppIcon",
            "--output-partial-info-plist",
            str(Path(temp) / "partial-info.plist"),
            "--errors",
            "--warnings",
        ]
        result = subprocess.run(
            command,
            check=False,
            capture_output=True,
            text=True,
        )
        detail = "\n".join(
            part.strip() for part in [result.stdout, result.stderr] if part.strip()
        )
        return result.returncode == 0, detail


def create_size_matrix() -> None:
    """Write a human-readable mapping of every exact-size export."""
    path = ROOT / "size-matrix.csv"
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["pixels", "recommended_use", "generated_file"])
        for size in SIZES:
            writer.writerow(
                [
                    size,
                    SIZE_USES[size],
                    f".generated/png/default/{size}.png",
                ]
            )


def data_uri(path: Path) -> str:
    """Return a local asset as a browser-safe data URI."""
    mime = "image/svg+xml" if path.suffix == ".svg" else "image/png"
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def squircle_clip(points: int = 160, exponent: float = 0.4) -> str:
    """Approximate Apple's continuous-corner mask for preview only."""
    coordinates = []
    for index in range(points):
        angle = 2 * math.pi * index / points
        cosine = math.cos(angle)
        sine = math.sin(angle)
        x = 50 + 50 * math.copysign(abs(cosine) ** exponent, cosine)
        y = 50 + 50 * math.copysign(abs(sine) ** exponent, sine)
        coordinates.append(f"{x:.3f}% {y:.3f}%")
    return "polygon(" + ", ".join(coordinates) + ")"


def variant_card(source: Path, name: str, note: str, tag: str) -> str:
    """Return one app-icon appearance card for the acceptance board."""
    return f"""
      <article class="appearance">
        <div class="appearance-icon"><img src="{data_uri(source)}" alt="{name}"></div>
        <div class="appearance-copy">
          <span class="micro">{tag}</span>
          <h3>{name}</h3>
          <p>{note}</p>
        </div>
      </article>
    """


def size_ladder() -> str:
    """Return exact-size app icon previews at 1 CSS pixel per output pixel."""
    sizes = [180, 120, 87, 58, 40, 29, 20, 16]
    cells = []
    for size in sizes:
        source = data_uri(PNG / "default" / f"{size}.png")
        cells.append(
            f"""
            <div class="size-cell">
              <div class="size-image" style="width:{size}px;height:{size}px;
                   background-image:url('{source}');clip-path:{squircle_clip()};"></div>
              <span>{size} px</span>
            </div>
            """
        )
    return "\n".join(cells)


def acceptance_html() -> str:
    """Create the primary client acceptance board."""
    appearance_cards = "".join(
        [
            variant_card(
                ICON_RENDERS / "default-1024.png",
                "Default",
                "Blue ground / paper / sky fold.",
                "01",
            ),
            variant_card(
                ICON_RENDERS / "dark-1024.png",
                "Dark",
                "Deep navy ground; same paper geometry.",
                "02",
            ),
            variant_card(
                ICON_RENDERS / "tinted-light-1024.png",
                "Tinted",
                "Luminance source; shown with a muted blue system tint.",
                "03",
            ),
            variant_card(
                ICON_RENDERS / "clear-light-1024.png",
                "Clear Light",
                "System-generated glass / mono appearance.",
                "04",
            ),
            variant_card(
                ICON_RENDERS / "clear-dark-1024.png",
                "Clear Dark",
                "System-generated glass / mono appearance.",
                "05",
            ),
        ]
    )
    construction = data_uri(CONSTRUCTION / "geometry.svg")
    hero = data_uri(ICON_RENDERS / "default-1024.png")
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=1800, initial-scale=1">
  <title>orgdown AppIcon Kit</title>
  <style>
    * {{ box-sizing: border-box; }}
    html, body {{ width: 1800px; height: 1480px; margin: 0; }}
    body {{
      overflow: hidden;
      background:
        radial-gradient(circle at 92% 6%, rgba(47,107,224,.13), transparent 24%),
        radial-gradient(circle at 3% 96%, rgba(242,138,75,.10), transparent 24%),
        #f4eee3;
      color: #0b2239;
      font-family: "Avenir Next", "Helvetica Neue", sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    .board {{ padding: 58px 76px 48px; }}
    header {{
      display: grid;
      grid-template-columns: 1.2fr .8fr;
      gap: 100px;
      align-items: end;
      padding-bottom: 26px;
      border-bottom: 1px solid rgba(11,34,57,.18);
    }}
    .eyebrow, .micro {{
      margin: 0;
      color: #2f6be0;
      font-size: 14px;
      font-weight: 750;
      letter-spacing: .16em;
      text-transform: uppercase;
    }}
    h1 {{
      margin: 8px 0 0;
      font-size: 72px;
      line-height: .95;
      letter-spacing: -.058em;
    }}
    .deck {{
      margin: 0 0 4px;
      font-size: 23px;
      line-height: 1.38;
      letter-spacing: -.018em;
    }}
    .deck strong {{ color: #2f6be0; }}
    .hero {{
      display: grid;
      grid-template-columns: 390px 1fr;
      gap: 54px;
      padding: 38px 0 34px;
    }}
    .hero-main {{
      display: grid;
      grid-template-rows: 1fr auto;
      gap: 20px;
      min-height: 405px;
    }}
    .hero-icon {{
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 28px;
      background: rgba(255,255,255,.52);
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.07);
    }}
    .hero-icon img {{ width: 330px; height: 330px; display: block; }}
    .hero-meta {{ display: flex; justify-content: space-between; gap: 18px; }}
    .hero-meta strong {{ font-size: 18px; }}
    .hero-meta span {{ color: rgba(11,34,57,.58); font-size: 13px; }}
    .appearances {{
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 14px;
      align-items: stretch;
    }}
    .appearance {{
      display: grid;
      grid-template-rows: 180px auto;
      gap: 18px;
      padding: 18px;
      border-radius: 24px;
      background: rgba(255,255,255,.5);
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.07);
    }}
    .appearance-icon {{
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 180px;
    }}
    .appearance-icon img {{
      display: block;
      width: 164px;
      height: 164px;
      filter: drop-shadow(0 12px 18px rgba(11,34,57,.10));
    }}
    .appearance h3 {{
      margin: 5px 0 7px;
      font-size: 24px;
      letter-spacing: -.035em;
    }}
    .appearance p {{
      margin: 0;
      color: rgba(11,34,57,.66);
      font-size: 13px;
      line-height: 1.45;
    }}
    .size-section {{
      display: grid;
      grid-template-columns: 290px 1fr;
      gap: 42px;
      padding: 28px 0 30px;
      border-top: 1px solid rgba(11,34,57,.16);
      border-bottom: 1px solid rgba(11,34,57,.16);
    }}
    .size-section h2, .details h2 {{
      margin: 8px 0 10px;
      font-size: 34px;
      line-height: 1.02;
      letter-spacing: -.04em;
    }}
    .size-section p {{
      margin: 0;
      color: rgba(11,34,57,.64);
      font-size: 14px;
      line-height: 1.5;
    }}
    .ladder {{
      display: flex;
      gap: 30px;
      align-items: end;
      justify-content: flex-end;
      min-height: 220px;
    }}
    .size-cell {{
      display: flex;
      flex-direction: column;
      gap: 11px;
      align-items: center;
      justify-content: end;
    }}
    .size-image {{
      background-size: cover;
      background-position: center;
      filter: drop-shadow(0 7px 9px rgba(11,34,57,.12));
    }}
    .size-cell span {{
      color: rgba(11,34,57,.62);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }}
    .details {{
      display: grid;
      grid-template-columns: 1.05fr .95fr;
      gap: 54px;
      padding-top: 32px;
    }}
    .construction {{
      display: grid;
      grid-template-columns: 360px 1fr;
      gap: 28px;
      padding: 24px;
      border-radius: 28px;
      background: #0b2239;
      color: #f4eee3;
    }}
    .construction img {{
      width: 340px;
      height: 340px;
      border-radius: 22px;
    }}
    .construction h2 {{ color: #f4eee3; font-size: 30px; }}
    .construction .micro {{ color: #8cb7f5; }}
    .construction p {{
      margin: 0;
      color: rgba(244,238,227,.72);
      font-size: 14px;
      line-height: 1.5;
    }}
    .facts {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1px;
      margin-top: 20px;
      border: 1px solid rgba(244,238,227,.14);
      background: rgba(244,238,227,.14);
    }}
    .fact {{ padding: 15px 16px; background: #0b2239; }}
    .fact strong {{ display: block; font-size: 23px; letter-spacing: -.03em; }}
    .fact span {{ color: rgba(244,238,227,.58); font-size: 11px; }}
    .rules {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }}
    .panel {{
      padding: 24px;
      border-radius: 24px;
      background: rgba(255,255,255,.5);
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.07);
    }}
    .swatches {{ display: flex; gap: 10px; margin-top: 18px; }}
    .swatch {{
      width: 52px;
      height: 52px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.12);
    }}
    .hexlist {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 18px;
      margin-top: 16px;
      color: rgba(11,34,57,.66);
      font-size: 12px;
    }}
    .hexlist b {{ color: #0b2239; font-weight: 750; }}
    .dark-strip {{
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 22px;
      padding-top: 18px;
      border-top: 1px solid rgba(11,34,57,.1);
      color: rgba(11,34,57,.62);
      font-size: 12px;
      line-height: 1.4;
    }}
    .dark-strip i {{
      flex: 0 0 58px;
      height: 28px;
      border-radius: 999px;
      background: linear-gradient(135deg, #07152f, #0d2853);
    }}
    .checklist {{ margin: 16px 0 0; padding: 0; list-style: none; }}
    .checklist li {{
      padding: 9px 0;
      border-top: 1px solid rgba(11,34,57,.1);
      color: rgba(11,34,57,.70);
      font-size: 13px;
      line-height: 1.35;
    }}
    .checklist li:first-child {{ border-top: 0; padding-top: 0; }}
    footer {{
      display: flex;
      justify-content: space-between;
      margin-top: 24px;
      color: rgba(11,34,57,.55);
      font-size: 12px;
      letter-spacing: .02em;
    }}
  </style>
</head>
<body>
  <main class="board">
    <header>
      <div>
        <p class="eyebrow">orgdown / AppIcon kit / Production 01</p>
        <h1>D. Fold.</h1>
      </div>
      <p class="deck">
        One sheet, one fold, one optical centre. The system supplies the squircle,
        glass and shadows. <strong>The mark supplies the identity.</strong>
      </p>
    </header>
    <section class="hero">
      <div class="hero-main">
        <div class="hero-icon"><img src="{hero}" alt="orgdown Default app icon"></div>
        <div class="hero-meta"><strong>01G / Centred</strong><span>1024 × 1024 · opaque</span></div>
      </div>
      <div class="appearances">{appearance_cards}</div>
    </section>
    <section class="size-section">
      <div>
        <p class="micro">Legibility</p>
        <h2>It survives 16 px.</h2>
        <p>
          No alternate small-size cut is required. Every size below is a 1:1 pixel
          render from the same geometry, shown at actual output size.
        </p>
      </div>
      <div class="ladder">{size_ladder()}</div>
    </section>
    <section class="details">
      <article class="construction">
        <img src="{construction}" alt="01G D Fold construction geometry">
        <div>
          <p class="micro">Geometry</p>
          <h2>Drawn once.<br>Repeated exactly.</h2>
          <p>
            608-unit optical frame, 304-unit arc, 112-unit counter, 32-unit
            paper corners. The measured area centroid is brought back to X = 0
            while retaining a 9 px optical rise.
          </p>
          <div class="facts">
            <div class="fact"><strong>608</strong><span>OPTICAL FRAME</span></div>
            <div class="fact"><strong>304 R</strong><span>OUTER ARC</span></div>
            <div class="fact"><strong>112 R</strong><span>PAPER COUNTER</span></div>
            <div class="fact"><strong>32 R</strong><span>LEFT CORNERS</span></div>
          </div>
        </div>
      </article>
      <div class="rules">
        <article class="panel">
          <p class="micro">Palette</p>
          <h2>Four quiet notes.</h2>
          <div class="swatches">
            <span class="swatch" style="background:#2f6be0"></span>
            <span class="swatch" style="background:#f4eee3"></span>
            <span class="swatch" style="background:#8cb7f5"></span>
            <span class="swatch" style="background:#0b2239"></span>
          </div>
          <div class="hexlist">
            <span><b>Blue</b> #2F6BE0</span>
            <span><b>Paper</b> #F4EEE3</span>
            <span><b>Sky</b> #8CB7F5</span>
            <span><b>Ink</b> #0B2239</span>
          </div>
          <div class="dark-strip">
            <i></i>
            <span><b>Dark ground</b><br>#07152F → #0D2853</span>
          </div>
        </article>
        <article class="panel">
          <p class="micro">Rules</p>
          <h2>Keep the fold.</h2>
          <ul class="checklist">
            <li>No eye dot. The circular counter is the eye.</li>
            <li>Do not redraw the arc or add a second sheet.</li>
            <li>Never pre-mask or bake system glass.</li>
            <li>Tinted remains transparent luminance art.</li>
            <li>Use <b>glyph-tight.svg</b> outside the icon tile.</li>
            <li>Keep 56 units of clear space around the glyph.</li>
          </ul>
        </article>
      </div>
    </section>
    <footer>
      <span>orgdown / AppIcon kit / 01G D Fold Centred</span>
      <span>Default · Dark · Tinted · Clear Light · Clear Dark · Mono · Glyph</span>
    </footer>
  </main>
</body>
</html>
"""


def geometry_html() -> str:
    """Create the technical geometry sheet for handoff."""
    construction = data_uri(CONSTRUCTION / "geometry.svg")
    default = data_uri(ICON_RENDERS / "default-1024.png")
    tiny = data_uri(PNG / "default" / "16.png")
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=1800, initial-scale=1">
  <title>orgdown AppIcon Geometry</title>
  <style>
    * {{ box-sizing: border-box; }}
    html, body {{ width: 1800px; height: 1320px; margin: 0; }}
    body {{
      overflow: hidden;
      background:
        linear-gradient(rgba(11,34,57,.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(11,34,57,.035) 1px, transparent 1px),
        #eee5d7;
      background-size: 32px 32px;
      color: #0b2239;
      font-family: "Avenir Next", "Helvetica Neue", sans-serif;
    }}
    .sheet {{ padding: 58px 76px; }}
    header {{
      display: flex;
      justify-content: space-between;
      align-items: end;
      padding-bottom: 24px;
      border-bottom: 1px solid rgba(11,34,57,.18);
    }}
    .eyebrow {{
      margin: 0; color: #2f6be0; font-size: 14px; font-weight: 750;
      letter-spacing: .16em; text-transform: uppercase;
    }}
    h1 {{
      margin: 8px 0 0; font-size: 66px; line-height: .96;
      letter-spacing: -.055em;
    }}
    header p {{
      width: 540px; margin: 0; font-size: 19px; line-height: 1.45;
      color: rgba(11,34,57,.68);
    }}
    .main {{
      display: grid;
      grid-template-columns: 1.1fr .9fr;
      gap: 48px;
      padding-top: 34px;
    }}
    .drawing {{
      display: grid;
      grid-template-columns: 680px 1fr;
      gap: 30px;
      padding: 26px;
      border-radius: 28px;
      background: #0b2239;
      color: #f4eee3;
    }}
    .drawing img {{
      width: 660px; height: 660px; border-radius: 22px;
    }}
    .drawing h2 {{
      margin: 8px 0 16px; font-size: 38px; line-height: 1.02;
      letter-spacing: -.045em;
    }}
    .drawing p {{
      margin: 0; color: rgba(244,238,227,.70); font-size: 15px;
      line-height: 1.55;
    }}
    .spec {{
      margin-top: 24px; border-top: 1px solid rgba(244,238,227,.18);
    }}
    .spec-row {{
      display: grid; grid-template-columns: 1fr auto; gap: 20px;
      align-items: baseline; padding: 12px 0;
      border-bottom: 1px solid rgba(244,238,227,.12);
      color: rgba(244,238,227,.63); font-size: 12px;
    }}
    .spec-row b {{ color: #f4eee3; font-size: 20px; letter-spacing: -.02em; }}
    .notes {{ display: grid; gap: 18px; }}
    .card {{
      padding: 24px; border-radius: 24px; background: rgba(255,255,255,.58);
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.08);
    }}
    .card h2 {{
      margin: 7px 0 10px; font-size: 28px; letter-spacing: -.035em;
    }}
    .card p {{
      margin: 0; color: rgba(11,34,57,.67); font-size: 14px; line-height: 1.5;
    }}
    .safe-grid {{
      display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 18px;
    }}
    .safe-box {{
      padding: 14px; border-radius: 14px; background: rgba(47,107,224,.07);
    }}
    .safe-box b {{ display: block; font-size: 22px; }}
    .safe-box span {{ color: rgba(11,34,57,.58); font-size: 11px; }}
    .scale-row {{
      display: flex; align-items: center; gap: 18px; margin-top: 18px;
    }}
    .scale-row img {{ width: 180px; height: 180px; }}
    .scale-row img.tiny {{
      width: 16px; height: 16px; image-rendering: auto; display: block;
      filter: drop-shadow(0 1px 1px rgba(11,34,57,.2));
    }}
    .scale-copy strong {{ display: block; font-size: 18px; }}
    .scale-copy span {{ color: rgba(11,34,57,.58); font-size: 12px; }}
    .palette {{ display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }}
    .chip {{
      display: flex; align-items: center; gap: 9px; padding: 8px 12px;
      border-radius: 999px; background: rgba(255,255,255,.54);
      color: rgba(11,34,57,.7); font-size: 12px;
    }}
    .chip i {{
      width: 16px; height: 16px; border-radius: 50%;
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.15);
    }}
    footer {{
      display: flex; justify-content: space-between;
      margin-top: 24px; padding-top: 18px;
      border-top: 1px solid rgba(11,34,57,.16);
      color: rgba(11,34,57,.55); font-size: 12px;
    }}
  </style>
</head>
<body>
  <main class="sheet">
    <header>
      <div>
        <p class="eyebrow">orgdown / AppIcon kit / Geometry</p>
        <h1>Measured, not traced.</h1>
      </div>
      <p>
        Guides live here, never in the production master. The system draws the
        rounded square; the artwork stays square and fully unmasked.
      </p>
    </header>
    <section class="main">
      <article class="drawing">
        <img src="{construction}" alt="orgdown 01G construction drawing">
        <div>
          <p class="eyebrow" style="color:#8cb7f5">Core construction</p>
          <h2>One arc.<br>One counter.<br>One fold.</h2>
          <p>
            The top and right edges share a single 304-unit radius. The left
            stem and lower foot use 32-unit outward paper corners.
          </p>
          <div class="spec">
            <div class="spec-row"><span>OPTICAL FRAME</span><b>608 × 608</b></div>
            <div class="spec-row"><span>OUTER ARC RADIUS</span><b>304</b></div>
            <div class="spec-row"><span>COUNTER RADIUS</span><b>112</b></div>
            <div class="spec-row"><span>LEFT CORNER RADIUS</span><b>32</b></div>
            <div class="spec-row"><span>FOLD LEGS</span><b>304 / 304</b></div>
            <div class="spec-row"><span>AREA CENTROID</span><b>X = −0.1</b></div>
            <div class="spec-row"><span>OPTICAL RISE</span><b>9.1 px up</b></div>
          </div>
        </div>
      </article>
      <aside class="notes">
        <article class="card">
          <p class="eyebrow">Safe area</p>
          <h2>Wider than Apple's minimum.</h2>
          <p>
            The complete glyph occupies a 608-unit square. Its nearest edge is
            176 units from the canvas edge, leaving ample room for iOS 26 glass.
          </p>
          <div class="safe-grid">
            <div class="safe-box"><b>176 px</b><span>MINIMUM EDGE MARGIN</span></div>
            <div class="safe-box"><b>56 px</b><span>GLYPH CLEAR SPACE</span></div>
          </div>
        </article>
        <article class="card">
          <p class="eyebrow">Scale test</p>
          <h2>The same drawing at 16.</h2>
          <div class="scale-row">
            <img src="{default}" alt="orgdown app icon at 180 px">
            <div class="scale-copy">
              <strong>No small-size cut.</strong>
              <span>The 112-unit counter remains readable at 16 px.</span>
            </div>
            <img class="tiny" src="{tiny}" alt="orgdown app icon at 16 px">
          </div>
        </article>
        <article class="card">
          <p class="eyebrow">Color</p>
          <h2>Four colors, no effects.</h2>
          <div class="palette">
            <span class="chip"><i style="background:#2f6be0"></i>Blue #2F6BE0</span>
            <span class="chip"><i style="background:#f4eee3"></i>Paper #F4EEE3</span>
            <span class="chip"><i style="background:#8cb7f5"></i>Sky #8CB7F5</span>
            <span class="chip"><i style="background:#0b2239"></i>Ink #0B2239</span>
          </div>
        </article>
      </aside>
    </section>
    <footer>
      <span>No decorative guides in production masters.</span>
      <span>Source units: 1024 × 1024 · grid: 32 · mask: system squircle</span>
    </footer>
  </main>
</body>
</html>
"""


def placeholder_icon(kind: str) -> str:
    """Return a neutral home-screen tile that cannot be mistaken for a logo."""
    palettes = {
        "a": ("#e5d7c3", "#b88b54", "M20 22h26M20 32h34M20 42h18"),
        "b": ("#d9e4dd", "#356b58", "M22 44V20l28 24V20"),
        "c": ("#ead8d8", "#9d4952", "M22 22h28v28H22z"),
    }
    background, ink, path = palettes[kind]
    return f"""
      <div class="ghost-icon" style="background:{background}">
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <path d="{path}" fill="none" stroke="{ink}" stroke-width="5"
                stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    """


def home_screen(mode: str, icon_source: str) -> str:
    """Return a compact iPhone Home Screen mockup for one appearance."""
    wallpapers = {
        "Default": (
            "radial-gradient(circle at 22% 12%, #8cb7f5 0, transparent 40%),"
            "radial-gradient(circle at 86% 94%, #f28a4b 0, transparent 36%),"
            "linear-gradient(155deg, #2f6be0 0%, #1749a8 55%, #0b2239 100%)"
        ),
        "Dark": (
            "radial-gradient(circle at 20% 10%, #1a3c73 0, transparent 38%),"
            "radial-gradient(circle at 84% 92%, #4b2d24 0, transparent 34%),"
            "linear-gradient(155deg, #091323 0%, #0c1d3d 58%, #05080e 100%)"
        ),
        "Tinted": (
            "radial-gradient(circle at 18% 12%, #c9c1b6 0, transparent 38%),"
            "radial-gradient(circle at 84% 92%, #7b6c5e 0, transparent 36%),"
            "linear-gradient(155deg, #d8d0c4 0%, #9d9388 55%, #58534d 100%)"
        ),
    }
    text_color = "#ffffff" if mode in {"Default", "Dark"} else "#1c1a18"
    translucent = (
        "rgba(255,255,255,.18)" if mode in {"Default", "Dark"} else "rgba(255,255,255,.28)"
    )
    return f"""
      <section class="phone-wrap">
        <div class="phone-label"><span>{mode}</span><em>{'System tint example' if mode == 'Tinted' else 'iOS 27 composite'}</em></div>
        <div class="phone">
          <div class="wallpaper" style="background:{wallpapers[mode]}"></div>
          <div class="status"><strong>9:41</strong><span>5G&nbsp;&nbsp;▮</span></div>
          <div class="island"></div>
          <div class="home-grid">
            {placeholder_icon("a")}
            {placeholder_icon("b")}
            {placeholder_icon("c")}
            {placeholder_icon("a")}
            {placeholder_icon("c")}
            <div class="org-icon">
              <img src="{icon_source}" alt="orgdown {mode} app icon">
              <span style="color:{text_color}">orgdown</span>
            </div>
            {placeholder_icon("b")}
            {placeholder_icon("a")}
            {placeholder_icon("c")}
            {placeholder_icon("b")}
            {placeholder_icon("a")}
            {placeholder_icon("c")}
            {placeholder_icon("b")}
            {placeholder_icon("a")}
            {placeholder_icon("c")}
            {placeholder_icon("b")}
          </div>
          <div class="dock" style="background:{translucent}">
            {placeholder_icon("b")}
            {placeholder_icon("a")}
            {placeholder_icon("c")}
            {placeholder_icon("b")}
          </div>
          <div class="home-indicator" style="background:{text_color}"></div>
        </div>
      </section>
    """


def home_preview_html() -> str:
    """Create the iOS Home Screen context board."""
    default = data_uri(ICON_RENDERS / "default-180.png")
    dark = data_uri(ICON_RENDERS / "dark-180.png")
    tinted = data_uri(ICON_RENDERS / "tinted-light-180.png")
    phones = "".join(
        [
            home_screen("Default", default),
            home_screen("Dark", dark),
            home_screen("Tinted", tinted),
        ]
    )
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=1800, initial-scale=1">
  <title>orgdown AppIcon on iOS Home Screen</title>
  <style>
    * {{ box-sizing: border-box; }}
    html, body {{ width: 1800px; height: 1180px; margin: 0; }}
    body {{
      overflow: hidden;
      background:
        radial-gradient(circle at 89% 8%, rgba(47,107,224,.12), transparent 24%),
        radial-gradient(circle at 6% 94%, rgba(242,138,75,.09), transparent 22%),
        #f4eee3;
      color: #0b2239;
      font-family: "Avenir Next", "Helvetica Neue", sans-serif;
    }}
    .board {{ padding: 52px 76px 44px; }}
    header {{
      display: flex;
      justify-content: space-between;
      align-items: end;
      padding-bottom: 22px;
      border-bottom: 1px solid rgba(11,34,57,.18);
    }}
    .eyebrow {{
      margin: 0; color: #2f6be0; font-size: 14px; font-weight: 750;
      letter-spacing: .16em; text-transform: uppercase;
    }}
    h1 {{
      margin: 7px 0 0; font-size: 58px; line-height: .96;
      letter-spacing: -.052em;
    }}
    header p {{
      width: 500px; margin: 0; color: rgba(11,34,57,.65);
      font-size: 16px; line-height: 1.45;
    }}
    .phones {{
      display: flex;
      gap: 42px;
      justify-content: center;
      padding-top: 30px;
    }}
    .phone-wrap {{ width: 490px; }}
    .phone-label {{
      display: flex; justify-content: space-between; align-items: baseline;
      padding: 0 18px 12px;
    }}
    .phone-label span {{ font-size: 20px; font-weight: 750; }}
    .phone-label em {{
      color: rgba(11,34,57,.53); font-size: 12px; font-style: normal;
    }}
    .phone {{
      position: relative;
      width: 410px;
      height: 870px;
      margin: 0 auto;
      overflow: hidden;
      border: 10px solid #111820;
      border-radius: 68px;
      background: #0b101a;
      box-shadow:
        0 38px 80px rgba(11,34,57,.19),
        inset 0 0 0 1px rgba(255,255,255,.14);
    }}
    .wallpaper {{ position: absolute; inset: 0; }}
    .status {{
      position: absolute; top: 15px; left: 28px; right: 28px;
      display: flex; justify-content: space-between;
      color: #fff; font-size: 15px; letter-spacing: -.01em;
      z-index: 3;
    }}
    .island {{
      position: absolute; top: 14px; left: 50%; width: 112px; height: 31px;
      transform: translateX(-50%);
      border-radius: 20px; background: #030405; z-index: 4;
    }}
    .home-grid {{
      position: absolute; top: 92px; left: 36px; right: 36px;
      display: grid; grid-template-columns: repeat(4, 72px);
      grid-auto-rows: 94px; gap: 18px 22px;
    }}
    .ghost-icon {{
      width: 72px; height: 72px; border-radius: 17px;
      box-shadow: inset 0 0 0 1px rgba(11,34,57,.08);
    }}
    .ghost-icon svg {{ width: 72px; height: 72px; display: block; }}
    .org-icon {{
      width: 72px; display: flex; flex-direction: column; align-items: center;
      gap: 6px;
    }}
    .org-icon img {{
      width: 72px; height: 72px; display: block;
      filter: drop-shadow(0 9px 13px rgba(0,0,0,.24));
    }}
    .org-icon span {{
      font-size: 13px; font-weight: 600; text-shadow: 0 1px 4px rgba(0,0,0,.28);
      white-space: nowrap;
    }}
    .dock {{
      position: absolute; left: 16px; right: 16px; bottom: 28px;
      height: 112px; padding: 20px 19px;
      display: flex; justify-content: space-between;
      border: 1px solid rgba(255,255,255,.24);
      border-radius: 34px;
      backdrop-filter: blur(24px);
    }}
    .dock .ghost-icon {{ width: 66px; height: 66px; border-radius: 16px; }}
    .dock .ghost-icon svg {{ width: 66px; height: 66px; }}
    .home-indicator {{
      position: absolute; bottom: 9px; left: 50%; width: 120px; height: 5px;
      border-radius: 99px; transform: translateX(-50%); opacity: .92;
    }}
    footer {{
      display: flex; justify-content: space-between;
      margin-top: 24px; color: rgba(11,34,57,.55); font-size: 12px;
    }}
  </style>
</head>
<body>
  <main class="board">
    <header>
      <div>
        <p class="eyebrow">orgdown / AppIcon kit / Context</p>
        <h1>At home.</h1>
      </div>
      <p>
        The same composition stays recognisable across system appearances.
        Tinted is deliberately shown with an example blue tint, not a fixed brand state.
      </p>
    </header>
    <section class="phones">{phones}</section>
    <footer>
      <span>System composites rendered from AppIcon.icon with Icon Composer.</span>
      <span>iPhone Home Screen context · 180 px source · iOS 27</span>
    </footer>
  </main>
</body>
</html>
"""


def screenshot_html(html_path: Path, png_path: Path, width: int, height: int) -> None:
    """Render a local HTML board through headless Chrome."""
    png_path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        find_chrome(),
        "--headless=new",
        "--hide-scrollbars",
        "--disable-gpu",
        "--force-device-scale-factor=1",
        f"--window-size={width},{height}",
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=2500",
        f"--screenshot={png_path}",
        html_path.as_uri(),
    ]
    subprocess.run(
        command,
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def create_previews() -> None:
    """Rasterize the three handoff boards without keeping HTML intermediates."""
    with tempfile.TemporaryDirectory(prefix="orgdown-preview-") as temp:
        temp_path = Path(temp)
        boards = [
            ("acceptance-board", acceptance_html(), 1800, 1480),
            ("geometry-sheet", geometry_html(), 1800, 1320),
            ("ios-home-preview", home_preview_html(), 1800, 1180),
        ]
        for slug, document, width, height in boards:
            html_path = temp_path / f"{slug}.html"
            write_text(html_path, document)
            screenshot_html(
                html_path,
                PREVIEWS / f"{slug}.png",
                width,
                height,
            )


def verify_assets(full_matrix: bool) -> None:
    """Check dimensions and alpha requirements for committed and generated art."""
    require_command("magick", "ImageMagick is required to verify PNG files.")
    failures = []
    runtime_images = [
        (APPICONSET / "AppIcon-1024.png", True),
        (APPICONSET / "AppIcon-1024-dark.png", True),
        (APPICONSET / "AppIcon-1024-tinted.png", False),
    ]
    for path, should_be_opaque in runtime_images:
        result = subprocess.run(
            ["magick", "identify", "-format", "%w %h %[opaque]", str(path)],
            check=False,
            capture_output=True,
            text=True,
        )
        fields = result.stdout.strip().split()
        if (
            result.returncode != 0
            or len(fields) < 3
            or fields[:2] != ["1024", "1024"]
        ):
            failures.append(f"wrong dimensions: {path.relative_to(ROOT)}")
            continue
        if fields[2].lower() != str(should_be_opaque).lower():
            failures.append(f"wrong alpha state: {path.relative_to(ROOT)}")

    if full_matrix:
        for slug in [
            "default",
            "dark",
            "tinted",
            "mono",
            "mono-reverse",
            "glyph",
        ]:
            for size in SIZES:
                path = PNG / slug / f"{size}.png"
                result = subprocess.run(
                    ["magick", "identify", "-format", "%w %h", str(path)],
                    check=False,
                    capture_output=True,
                    text=True,
                )
                if result.stdout.strip() != f"{size} {size}":
                    failures.append(
                        f"wrong matrix dimensions: {path.relative_to(ROOT)}"
                    )
    if failures:
        raise RuntimeError("\n".join(failures))


def configure_output(path: Path) -> None:
    """Point every output path at one explicit kit directory."""
    global ROOT, SOURCE, MASTERS, CONSTRUCTION, GENERATED, PNG
    global APPICON, ASSETS, APPICONSET, ICON_COMPOSER, ICON_ASSETS
    global PREVIEWS, ICON_RENDERS, VALIDATION
    ROOT = path.resolve()
    SOURCE = ROOT / "source"
    MASTERS = SOURCE / "masters"
    CONSTRUCTION = SOURCE
    GENERATED = ROOT / ".generated"
    PNG = GENERATED / "png"
    APPICON = ROOT / "app-icon"
    ASSETS = APPICON / "Assets.xcassets"
    APPICONSET = ASSETS / "AppIcon.appiconset"
    ICON_COMPOSER = APPICON / "AppIcon.icon"
    ICON_ASSETS = ICON_COMPOSER / "Assets"
    PREVIEWS = GENERATED / "previews"
    ICON_RENDERS = PREVIEWS / "icon-composer"
    VALIDATION = GENERATED / "validation"


def parse_args() -> argparse.Namespace:
    """Parse command-line options."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT,
        help="Output kit directory (default: docs/design/logo).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Also render the exact-size matrix, preview boards and validation logs.",
    )
    parser.add_argument(
        "--skip-actool",
        action="store_true",
        help="Skip the Xcode asset catalog validation when --all is used.",
    )
    parser.add_argument(
        "--skip-ictool",
        action="store_true",
        help="Skip Icon Composer renders and preview boards when --all is used.",
    )
    return parser.parse_args()


def main() -> None:
    """Build canonical sources and the requested optional QA artifacts."""
    args = parse_args()
    configure_output(args.out)
    directories = [MASTERS, CONSTRUCTION, APPICONSET, ICON_ASSETS]
    if args.all:
        directories.extend([PNG, PREVIEWS, ICON_RENDERS, VALIDATION])
    for directory in directories:
        directory.mkdir(parents=True, exist_ok=True)

    create_svg_masters()
    create_layer_assets()
    create_icon_composer_document()
    if args.all:
        create_png_matrix()
    create_appiconset()
    create_size_matrix()
    verify_assets(full_matrix=args.all)

    if args.all and not args.skip_ictool:
        if not ICTOOL.is_file():
            raise RuntimeError(f"Icon Composer ictool not found: {ICTOOL}")
        ictool_log = export_icon_composer()
        write_text(VALIDATION / "ictool.txt", "\n".join(ictool_log) + "\n")
        create_previews()
        print("ictool:")
        print("\n".join(ictool_log))

    if args.all and not args.skip_actool:
        require_command("xcrun", "Xcode command-line tools are required for actool.")
        actool_ok, actool_detail = validate_appiconset()
        actool_log = "PASS\n" if actool_ok else f"FAILED\n{actool_detail}\n"
        write_text(VALIDATION / "actool.txt", actool_log)
        print(f"actool: {'PASS' if actool_ok else 'FAILED'}")

    print(f"Kit ready: {ROOT}")


if __name__ == "__main__":
    main()
