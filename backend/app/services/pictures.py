"""Pictures people upload: recognized by content and rebuilt without metadata.

A picture is accepted only if Pillow recognizes its content as JPEG, PNG or WebP (the
file name and declared type are ignored). Saving a new image from the pixels alone drops
all metadata, such as the location and camera model in phone photos. Animated pictures
keep their first frame.
"""

import io
import math
import warnings

from PIL import Image, ImageOps

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
# Refuse pictures with more pixels than this before decoding them: a small file can
# describe a huge image that would fill the memory ("decompression bomb").
MAX_PIXELS = 50_000_000
# WebP cannot be larger on a side.
MAX_WEBP_SIDE = 16_000


class UnsupportedImageError(Exception):
    """Not a supported picture, or a damaged one."""


def open_picture(data: bytes) -> Image.Image:
    """The picture's pixels, turned the way the phone held them."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as source:
                if source.format not in ALLOWED_FORMATS:
                    raise UnsupportedImageError
                width, height = source.size
                if width * height > MAX_PIXELS:
                    raise UnsupportedImageError
                # Phones store rotation separately; apply it before dropping metadata.
                return ImageOps.exif_transpose(source).convert("RGBA")
    except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise UnsupportedImageError from None


def shrink(image: Image.Image, max_pixels: int) -> Image.Image:
    """The whole picture with at most this many pixels. A limit on pixels and not on a side
    keeps the text of a long screenshot readable."""
    width, height = image.size
    scale = min(1, math.sqrt(max_pixels / (width * height)), MAX_WEBP_SIDE / max(width, height))
    if scale == 1:
        return image
    size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return image.resize(size, Image.Resampling.LANCZOS)


def to_webp(image: Image.Image, quality: int) -> bytes:
    """A new WebP file that holds nothing but the pixels."""
    clean = Image.new("RGBA", image.size)
    clean.paste(image)
    output = io.BytesIO()
    clean.save(output, format="WEBP", quality=quality)
    return output.getvalue()
