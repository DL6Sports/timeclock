"""Builds the DL6 Time Clock app icons from the white DL6 logo on dl6sports.com.
Run by the GitHub Actions workflow before each publish."""
import io, os, urllib.request
from PIL import Image, ImageDraw, ImageFilter

LOGO_URL = "https://www.dl6sports.com/wp-content/themes/sdc-block-theme/assets/images/logo-footer.png"
req = urllib.request.Request(LOGO_URL, headers={"User-Agent": "Mozilla/5.0"})
logo = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert("RGBA")
logo = logo.crop(logo.getbbox())

def icon(size, pad):
    bg = Image.new("RGBA", (size, size), (20, 28, 64, 255))
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((-size * .35, -size * .35, size * .55, size * .55), fill=(236, 30, 37, 150))
    d.ellipse((size * .45, size * .45, size * 1.35, size * 1.35), fill=(99, 98, 165, 170))
    bg = Image.alpha_composite(bg, glow.filter(ImageFilter.GaussianBlur(size * .18)))
    w = int(size * (1 - 2 * pad)); h = int(logo.height * w / logo.width)
    mark = logo.resize((w, h), Image.LANCZOS)
    x, y = (size - w) // 2, (size - h) // 2
    halo = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    halo.paste(Image.new("RGBA", mark.size, (236, 30, 37, 255)), (x, y), mark)
    bg = Image.alpha_composite(bg, halo.filter(ImageFilter.GaussianBlur(size * .03)))
    bg.alpha_composite(mark, (x, y))
    return bg.convert("RGB")

os.makedirs("icons", exist_ok=True)
for name, size, pad in [("apple-touch-icon.png", 180, .16), ("icon-192.png", 192, .16), ("icon-512.png", 512, .16),
                        ("icon-maskable-512.png", 512, .24), ("favicon.png", 64, .10)]:
    icon(size, pad).save(os.path.join("icons", name), optimize=True)
    print("built", name)
