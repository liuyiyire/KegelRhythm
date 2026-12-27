"""
Converts a generated 4x2 (8-frame) or 3x2 (6-frame) realistic lotus sequence image
into a clean, transparent, bottom-center-aligned horizontal sprite sheet for KegelRhythm.

Usage:
  python scripts/build_lotus_sheet.py <input_image_path> [--cols 4] [--rows 2] [--reverse] [--size 320]

Features:
- Auto-detects background color from cell corners (supports solid chroma green #00FF00
  or solid white/light/dark studio backgrounds).
- Uses border-seeded flood-fill + smooth alpha feathering + green despill so inner white
  petal tips are preserved cleanly.
- Aligns every lotus frame horizontally centered with an identical bottom baseline so
  blooming and closing plays without any vertical jitter.
- Outputs:
    assets/lotus-frames.png
    assets/lotus-frames.json
"""

import argparse
import json
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter


def sample_corner_bg(img: Image.Image):
    rgb = img.convert("RGB")
    w, h = rgb.size
    pts = [
        (2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3),
        (w // 2, 2), (w // 2, h - 3), (2, h // 2), (w - 3, h // 2),
    ]
    rs, gs, bs = [], [], []
    for x, y in pts:
        r, g, b = rgb.getpixel((max(0, min(w - 1, x)), max(0, min(h - 1, y))))
        rs.append(r)
        gs.append(g)
        bs.append(b)
    rs.sort(); gs.sort(); bs.sort()
    mid = len(rs) // 2
    return (rs[mid], gs[mid], bs[mid])


def is_green_screen(bg):
    r, g, b = bg
    return g > 130 and (g - r) > 45 and (g - b) > 45


def color_dist(c1, c2):
    dr = c1[0] - c2[0]
    dg = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return math.sqrt(dr * dr + dg * dg + db * db)


def remove_background_cell(cell: Image.Image, bg_rgb, green_mode: bool) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    bg_mask = [[False] * w for _ in range(h)]
    q = deque()

    # Thresholds tuned for chroma-green vs clean studio white/solid backgrounds
    hard_tol = 95.0 if green_mode else 34.0

    def looks_like_bg(r, g, b):
        if green_mode:
            # Strong green dominance (including subtle dark-green base shadows) or close to sampled green
            if g > 50 and (g - max(r, b)) > 22:
                return True
            return color_dist((r, g, b), bg_rgb) < hard_tol
        return color_dist((r, g, b), bg_rgb) < hard_tol

    # Seed flood fill from all 4 outer borders of the cell
    for x in range(w):
        for y in (0, h - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if looks_like_bg(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if looks_like_bg(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        bg_mask[y][x] = True
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                visited[ny][nx] = True
                r, g, b, _ = px[nx, ny]
                if looks_like_bg(r, g, b):
                    q.append((nx, ny))

    # Build alpha channel + soft edge ramp + green despill
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if bg_mask[y][x]:
                px[x, y] = (r, g, b, 0)
            else:
                if green_mode:
                    # Suppress subtle green bounce/fringe on petal edges
                    max_rb = max(r, b)
                    if g > max_rb + 12:
                        spill = g - max_rb
                        new_g = int(max_rb + spill * 0.25)
                        # Semi-transparent soft edge if near green background
                        edge_alpha = max(0, min(255, int(255 - spill * 2.1)))
                        px[x, y] = (r, new_g, b, min(a, edge_alpha))
                else:
                    # Soft anti-aliasing against white/solid edge when touching background
                    touches_bg = False
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < w and 0 <= ny < h and bg_mask[ny][nx]:
                            touches_bg = True
                            break
                    if touches_bg:
                        d = color_dist((r, g, b), bg_rgb)
                        soft_a = max(0, min(255, int(((d - 16.0) / 48.0) * 255)))
                        px[x, y] = (r, g, b, min(a, soft_a))

    # Light alpha edge smoothing (0.6px blur on alpha only)
    alpha = rgba.getchannel("A").filter(ImageFilter.GaussianBlur(radius=0.6))
    rgba.putalpha(alpha)
    return rgba


def trim_and_measure(cell_rgba: Image.Image):
    bbox = cell_rgba.getchannel("A").point(lambda v: 255 if v > 18 else 0).getbbox()
    if not bbox:
        return cell_rgba, (0, 0, cell_rgba.width, cell_rgba.height)
    return cell_rgba.crop(bbox), bbox


def robust_bottom_y(img_rgba: Image.Image, percentile: float = 0.92) -> float:
    """Returns a robust vertical anchor (92nd percentile of opaque pixel Y) so a single
    drooping outer petal does not pull the lotus receptacle upward relative to bud frames."""
    alpha = img_rgba.getchannel("A")
    px = alpha.load()
    w, h = img_rgba.size
    ys = []
    for y in range(h):
        for x in range(w):
            if px[x, y] > 128:
                ys.append(y)
    if not ys:
        return h * percentile
    ys.sort()
    return float(ys[min(len(ys) - 1, int(len(ys) * percentile))])


def main():
    parser = argparse.ArgumentParser(description="Build transparent aligned lotus sprite sheet.")
    parser.add_argument("input", help="Input lotus grid image path")
    parser.add_argument("--cols", type=int, default=4, help="Grid columns (default: 4)")
    parser.add_argument("--rows", type=int, default=2, help="Grid rows (default: 2)")
    parser.add_argument("--size", type=int, default=320, help="Square frame size in px (default: 320)")
    parser.add_argument("--reverse", action="store_true", help="Reverse frame order (use if Frame 1 is closed bud)")
    parser.add_argument("--out-dir", default=str(Path(__file__).resolve().parent.parent / "assets"))
    args = parser.parse_args()

    src = Image.open(args.input).convert("RGBA")
    bg_rgb = sample_corner_bg(src)
    green_mode = is_green_screen(bg_rgb)
    print(f"Input: {src.size}, sampled BG={bg_rgb}, chroma_green={green_mode}")

    cell_w = src.width / args.cols
    cell_h = src.height / args.rows

    trimmed_frames = []
    max_dim = 1

    for row in range(args.rows):
        for col in range(args.cols):
            # Inset 2% margin to avoid bleeding across cell boundaries
            inset_x = int(cell_w * 0.015)
            inset_y = int(cell_h * 0.015)
            box = (
                int(col * cell_w) + inset_x,
                int(row * cell_h) + inset_y,
                int((col + 1) * cell_w) - inset_x,
                int((row + 1) * cell_h) - inset_y,
            )
            cell = src.crop(box)
            keyed = remove_background_cell(cell, bg_rgb, green_mode)
            cropped, _ = trim_and_measure(keyed)
            max_dim = max(max_dim, cropped.width, cropped.height)
            trimmed_frames.append(cropped)

    if args.reverse:
        trimmed_frames.reverse()

    frame_size = args.size
    usable = int(frame_size * 0.86)
    target_p92_y = int(frame_size * 0.83)
    scale = usable / float(max_dim)

    sheet = Image.new("RGBA", (frame_size * len(trimmed_frames), frame_size), (0, 0, 0, 0))

    for idx, fr in enumerate(trimmed_frames):
        nw = max(1, int(round(fr.width * scale)))
        nh = max(1, int(round(fr.height * scale)))
        resized = fr.resize((nw, nh), Image.Resampling.LANCZOS)

        # Anchor horizontally centered & vertically by robust 92nd-percentile flower base
        # so drooping petals never introduce vertical jump across the blooming/closing cycle
        p92_y = robust_bottom_y(resized, 0.92)
        paste_x = idx * frame_size + (frame_size - nw) // 2
        paste_y = int(round(target_p92_y - p92_y))
        paste_y = max(4, min(frame_size - nh - 4, paste_y))
        sheet.alpha_composite(resized, (paste_x, paste_y))

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / "lotus-frames.png"
    meta_path = out_dir / "lotus-frames.json"

    sheet.save(png_path, "PNG", optimize=True)
    meta = {
        "frameCount": len(trimmed_frames),
        "frameWidth": frame_size,
        "frameHeight": frame_size,
        "order": "open_to_closed"
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Saved sprite sheet: {png_path} ({sheet.size}) + {meta_path}")


if __name__ == "__main__":
    main()
