"""Feedback as the API shows it."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class FeedbackReceipt(BaseModel):
    """The message has arrived. It cannot be read back through the API."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime
