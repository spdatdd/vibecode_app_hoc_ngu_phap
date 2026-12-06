from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"
MASTER_PATH = ROOT / "resources" / "icon.png"

MIPMAP_SIZES = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}


def make_background(size: int) -> Image.Image:
    """Create a rich diagonal blue-indigo-violet gradient with a subtle center glow."""
    img = Image.new("RGBA", (size, size))
    px = img.load()
    c1 = (10, 132, 255)   # #0A84FF
    c2 = (79, 70, 229)    # #4F46E5
    c3 = (109, 40, 217)   # #6D28D9
    denom = max(1, (size - 1) * 2)
    half = size / 2.0
    max_d = (half * half * 2) ** 0.5

    for y in range(size):
        dy = y - half
        for x in range(size):
            t = (x + y) / denom
            if t < 0.55:
                k = t / 0.55
                r = c1[0] + (c2[0] - c1[0]) * k
                g = c1[1] + (c2[1] - c1[1]) * k
                b = c1[2] + (c2[2] - c1[2]) * k
            else:
                k = (t - 0.55) / 0.45
                r = c2[0] + (c3[0] - c2[0]) * k
                g = c2[1] + (c3[1] - c2[1]) * k
                b = c2[2] + (c3[2] - c2[2]) * k

            # Subtle radial spotlight in center-top
            dx = x - half
            d = ((dx * dx + (dy + size * 0.06) ** 2) ** 0.5) / max_d
            glow = max(0.0, 1.0 - d * 1.45) * 32.0
            px[x, y] = (
                min(255, int(r + glow)),
                min(255, int(g + glow)),
                min(255, int(b + glow * 0.7)),
                255,
            )
    return img


def draw_emblem(canvas_size: int, scale: float = 1.0) -> Image.Image:
    """Render a dimensional book + graduation cap emblem with soft shadow."""
    ss = canvas_size * 2
    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    shadow_layer = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))

    cx = ss / 2
    cy = ss / 2
    u = ss * 0.34 * scale

    # --- 1. Open Book Base (bottom half) ---
    book_y = cy + u * 0.42
    bw = u * 1.02
    bh = u * 0.62

    def draw_book(draw_ctx, fill_cover, fill_page_l, fill_page_r, fill_spine, fill_ribbon, dy=0):
        # Outer book cover
        draw_ctx.rounded_rectangle(
            [cx - bw, book_y - bh * 0.48 + dy, cx + bw, book_y + bh * 0.52 + dy],
            radius=int(u * 0.14),
            fill=fill_cover,
        )
        # Left page
        draw_ctx.rounded_rectangle(
            [cx - bw * 0.90, book_y - bh * 0.58 + dy, cx - u * 0.03, book_y + bh * 0.36 + dy],
            radius=int(u * 0.09),
            fill=fill_page_l,
        )
        # Right page
        draw_ctx.rounded_rectangle(
            [cx + u * 0.03, book_y - bh * 0.58 + dy, cx + bw * 0.90, book_y + bh * 0.36 + dy],
            radius=int(u * 0.09),
            fill=fill_page_r,
        )
        # Center spine crease
        draw_ctx.rectangle(
            [cx - u * 0.04, book_y - bh * 0.54 + dy, cx + u * 0.04, book_y + bh * 0.42 + dy],
            fill=fill_spine,
        )
        # Page text lines (subtle)
        if fill_ribbon[3] > 0:
            line_col = (148, 163, 184, 150)
            lw = max(2, int(u * 0.045))
            for i in range(3):
                ly = book_y - bh * 0.34 + i * u * 0.16 + dy
                draw_ctx.line([(cx - bw * 0.72, ly), (cx - u * 0.20, ly)], fill=line_col, width=lw)
                draw_ctx.line([(cx + u * 0.20, ly), (cx + bw * 0.72, ly)], fill=line_col, width=lw)

        # Gold bookmark ribbon
        rx = cx + u * 0.48
        rw = u * 0.11
        draw_ctx.polygon(
            [
                (rx - rw, book_y - bh * 0.58 + dy),
                (rx + rw, book_y - bh * 0.58 + dy),
                (rx + rw, book_y + bh * 0.68 + dy),
                (rx, book_y + bh * 0.52 + dy),
                (rx - rw, book_y + bh * 0.68 + dy),
            ],
            fill=fill_ribbon,
        )

    # --- 2. Floating Graduation Cap (top half) ---
    cap_cy = cy - u * 0.34

    def draw_cap(draw_ctx, top_col, side_col, base_col, gold_col, dy=0):
        # Skullcap crown
        cw = u * 0.56
        ct = cap_cy + u * 0.06 + dy
        cb = cap_cy + u * 0.48 + dy
        draw_ctx.polygon(
            [
                (cx - cw, ct),
                (cx + cw, ct),
                (cx + cw, cb - u * 0.10),
                (cx, cb + u * 0.12),
                (cx - cw, cb - u * 0.10),
            ],
            fill=base_col,
        )
        draw_ctx.ellipse([cx - cw, cb - u * 0.22, cx + cw, cb + u * 0.12], fill=base_col)

        # Mortarboard diamond
        p_top = (cx, cap_cy - u * 0.54 + dy)
        p_right = (cx + u * 1.06, cap_cy - u * 0.12 + dy)
        p_bot = (cx, cap_cy + u * 0.30 + dy)
        p_left = (cx - u * 1.06, cap_cy - u * 0.12 + dy)
        # Subtle bevel edge under diamond
        draw_ctx.polygon(
            [
                p_left,
                p_bot,
                p_right,
                (p_right[0], p_right[1] + u * 0.06),
                (p_bot[0], p_bot[1] + u * 0.06),
                (p_left[0], p_left[1] + u * 0.06),
            ],
            fill=side_col,
        )
        draw_ctx.polygon([p_top, p_right, p_bot, p_left], fill=top_col)

        # Tassel
        tx = cx + u * 0.80
        ty1 = cap_cy + u * 0.02 + dy
        ty2 = cap_cy + u * 0.46 + dy
        sw = max(2, int(u * 0.095))
        jr = sw / 2
        center_pt = (cx, cap_cy - u * 0.12 + dy)
        draw_ctx.line([center_pt, (tx, ty1)], fill=gold_col, width=sw)
        draw_ctx.line([(tx, ty1), (tx, ty2)], fill=gold_col, width=sw)
        draw_ctx.ellipse([cx - jr * 1.35, center_pt[1] - jr * 1.35, cx + jr * 1.35, center_pt[1] + jr * 1.35], fill=gold_col)
        draw_ctx.ellipse([tx - jr, ty1 - jr, tx + jr, ty1 + jr], fill=gold_col)
        r = u * 0.11
        draw_ctx.ellipse([tx - r, ty2 - r * 0.25, tx + r, ty2 + r * 1.65], fill=gold_col)

    # Render soft shadow first
    s_draw = ImageDraw.Draw(shadow_layer)
    sc = (15, 23, 42, 95)
    sc_none = (0, 0, 0, 0)
    draw_book(s_draw, sc, sc, sc, sc, sc_none, dy=u * 0.07)
    draw_cap(s_draw, sc, sc, sc, sc, dy=u * 0.07)
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=max(2, int(u * 0.07))))

    # Render crisp foreground shapes
    f_draw = ImageDraw.Draw(img)
    draw_book(
        f_draw,
        fill_cover=(30, 58, 138, 255),     # deep royal blue cover
        fill_page_l=(255, 255, 255, 255),   # crisp white left page
        fill_page_r=(241, 245, 249, 255),   # soft shaded right page
        fill_spine=(203, 213, 225, 255),    # spine crease
        fill_ribbon=(251, 191, 36, 255),    # gold ribbon
    )
    draw_cap(
        f_draw,
        top_col=(255, 255, 255, 255),
        side_col=(203, 213, 225, 255),
        base_col=(226, 232, 240, 255),
        gold_col=(251, 191, 36, 255),
    )

    combined = Image.alpha_composite(shadow_layer, img)
    return combined.resize((canvas_size, canvas_size), Image.Resampling.LANCZOS)


def apply_rounded_mask(img: Image.Image, radius_ratio: float) -> Image.Image:
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    rad = int(size * radius_ratio)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=rad, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    MASTER_PATH.parent.mkdir(parents=True, exist_ok=True)
    master_bg = make_background(512)
    master_fg = draw_emblem(512, scale=1.0)
    master = Image.alpha_composite(master_bg, master_fg)
    master.save(MASTER_PATH, "PNG", optimize=True)

    for folder, (legacy_px, adaptive_px) in MIPMAP_SIZES.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)

        # Match Throw Axe: full-bleed square for ic_launcher.png, round mask for ic_launcher_round.png
        sq = master.resize((legacy_px, legacy_px), Image.Resampling.LANCZOS)
        sq.save(out_dir / "ic_launcher.png", "PNG", optimize=True)
        apply_rounded_mask(sq, 0.50).save(out_dir / "ic_launcher_round.png", "PNG", optimize=True)

        # Match Throw Axe: 66% safe-zone foreground centered on adaptive canvas
        canvas = Image.new("RGBA", (adaptive_px, adaptive_px), (0, 0, 0, 0))
        inner = int(round(adaptive_px * 0.66))
        fg = master_fg.resize((inner, inner), Image.Resampling.LANCZOS)
        offset = (adaptive_px - inner) // 2
        canvas.paste(fg, (offset, offset), fg)
        canvas.save(out_dir / "ic_launcher_foreground.png", "PNG", optimize=True)

    print(f"Generated master icon at {MASTER_PATH} and Android mipmap icons in {RES_DIR}")


if __name__ == "__main__":
    main()
