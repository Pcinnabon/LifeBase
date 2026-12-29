"""What can go wrong with an errand, by the code the API answers with."""

from app.schemas.errors import ErrorCode


class ErrandError(Exception):
    def __init__(self, code: ErrorCode) -> None:
        super().__init__(code)
        self.code = code
