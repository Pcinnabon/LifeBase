"""Avatars users upload: checked, cropped, resized and stored without metadata.

A picture (services/pictures.py) is cut to a centered square, reduced to AVATAR_SIZE and
saved as WebP. Functions do not commit: the caller does.
"""

import secrets

from PIL import Image, ImageOps

from app.core.storage import FileStorage
from app.models import User
from app.services.pictures import open_picture, to_webp

AVATAR_SIZE = 512

# Served by routers/avatars.py.
AVATAR_PATH_PREFIX = "/api/v1/avatars/"


def avatar_url(token: str | None) -> str | None:
    """The address clients load the picture from, relative to the site."""
    return None if token is None else f"{AVATAR_PATH_PREFIX}{token}"


def avatar_key(token: str) -> str:
    return f"avatars/{token}.webp"


def process_avatar(data: bytes) -> bytes:
    """Turn an uploaded picture into the stored square WebP."""
    square = ImageOps.fit(open_picture(data), (AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
    return to_webp(square, quality=85)


def set_uploaded_avatar(storage: FileStorage, user: User, data: bytes) -> None:
    """Store a new avatar under a new random name and drop the previous one.

    The uploaded picture replaces a chosen default avatar.
    """
    picture = process_avatar(data)
    token = secrets.token_urlsafe(24)
    storage.save(avatar_key(token), picture)
    remove_uploaded_avatar(storage, user)
    user.avatar_token = token
    user.default_avatar = None


def remove_uploaded_avatar(storage: FileStorage, user: User) -> None:
    if user.avatar_token is not None:
        storage.delete(avatar_key(user.avatar_token))
        user.avatar_token = None
