"""Photos of what a household keeps: which milk exactly. One for an item, seen only by the
household. Checked and rebuilt without metadata, like every uploaded picture."""

import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.storage import FileStorage
from app.models import Household, StockItem
from app.services.pictures import open_picture, shrink, to_webp

# Enough to read a label on a phone, about 100 KB.
PHOTO_PIXELS = 1_000_000
PHOTO_PATH_PREFIX = "/api/v1/storage/photos/"


def photo_url(token: str | None) -> str | None:
    """The address clients load the picture from, relative to the site. It needs a sign-in."""
    return None if token is None else f"{PHOTO_PATH_PREFIX}{token}"


def _key(token: str) -> str:
    return f"stock/{token}.webp"


def set_photo(storage: FileStorage, item: StockItem, data: bytes) -> None:
    """Store it under a new random name, so that the old address shows nothing any more."""
    picture = to_webp(shrink(open_picture(data), PHOTO_PIXELS), quality=80)
    token = secrets.token_urlsafe(24)
    storage.save(_key(token), picture)
    remove_photo(storage, item)
    item.photo_token = token


def remove_photo(storage: FileStorage, item: StockItem) -> None:
    if item.photo_token is not None:
        storage.delete(_key(item.photo_token))
        item.photo_token = None


def load_photo(
    session: Session, storage: FileStorage, household: Household, token: str
) -> bytes | None:
    found = session.scalar(
        select(StockItem.id).where(
            StockItem.household_id == household.id, StockItem.photo_token == token
        )
    )
    return storage.load(_key(token)) if found else None


def remove_photos_of(session: Session, storage: FileStorage, household_id: uuid.UUID) -> None:
    """Before a household goes with everything in it."""
    for item in session.scalars(
        select(StockItem).where(
            StockItem.household_id == household_id, StockItem.photo_token.is_not(None)
        )
    ):
        remove_photo(storage, item)
