"""One picture out of two: the home with every lamp on, and the same view with every lamp off."""

from __future__ import annotations

from io import BytesIO
import logging

from PIL import Image, ImageDraw, ImageFilter

_LOGGER = logging.getLogger(__name__)
SIDE = 4000  # pixels; the set-up page sends at most 1200
SOFT = 0.003  # how wide an edge between light and dark is, as part of the picture's width

type Shapes = list[list[list[list[float]]]]  # for each room its outlines, each a list of corners in percent


def _open(raw: bytes) -> Image.Image:
    picture = Image.open(BytesIO(raw))
    if max(picture.size) > SIDE:
        raise ValueError("the picture is too large")
    return picture.convert("RGB")


def check(raw: bytes) -> None:
    """Raise when a picture cannot be read."""
    _open(raw)


def blend(lit: bytes, dark: bytes, shapes: Shapes, off: list[int]) -> bytes:
    """The lit picture, with the rooms in `off` taken from the dark one. A picture that cannot be read leaves the lit one."""
    try:
        day, night = _open(lit), _open(dark)
        if night.size != day.size:
            night = night.resize(day.size)
        width, height = day.size
        mask = Image.new("L", day.size, 0)
        draw = ImageDraw.Draw(mask)
        for room in off:
            for corners in shapes[room]:
                draw.polygon([(x * width / 100, y * height / 100) for x, y in corners], fill=255)
        out = BytesIO()
        Image.composite(night, day, mask.filter(ImageFilter.GaussianBlur(width * SOFT))).save(out, "JPEG", quality=90)
        return out.getvalue()
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        _LOGGER.warning("The two pictures of a plan could not be put together: %s", error)
        return lit
