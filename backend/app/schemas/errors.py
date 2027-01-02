"""The one error format of the API.

Every error response has the same body:

    {"error": {"code": "validation_error",
               "details": [{"loc": ["body", "name"], "type": "missing"}]}}

`code` is machine-readable: clients translate it into the user's language.
The API never returns UI text (see "Language rules" in docs/architecture/web.md).
"""

from enum import StrEnum

from pydantic import BaseModel


class ErrorCode(StrEnum):
    """All error codes the API can return. Clients keep a translation for each."""

    BAD_REQUEST = "bad_request"
    NOT_AUTHENTICATED = "not_authenticated"
    FORBIDDEN = "forbidden"
    NOT_FOUND = "not_found"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    CONFLICT = "conflict"
    VALIDATION_ERROR = "validation_error"
    INTERNAL_ERROR = "internal_error"
    # The server is up, but something it needs (the database) does not answer.
    SERVICE_UNAVAILABLE = "service_unavailable"
    # Too many requests in a short time; the Retry-After header says how many seconds
    # to wait. Sign-in redirects to the site with ?sign_in_error=rate_limited instead.
    RATE_LIMITED = "rate_limited"
    # Any other HTTP error that has no dedicated code yet.
    HTTP_ERROR = "http_error"

    # Sign-in. The callback redirects the browser to the site with ?sign_in_error=<code>.
    # Google sign-in is not configured on this server (no client or SECRET_KEY).
    SIGN_IN_UNAVAILABLE = "sign_in_unavailable"
    # The user cancelled on Google's page.
    SIGN_IN_CANCELLED = "sign_in_cancelled"
    # Expired or forged attempt, or Google did not confirm it. Starting again helps.
    SIGN_IN_FAILED = "sign_in_failed"
    EMAIL_NOT_VERIFIED = "email_not_verified"
    # This email may not sign up (registration mode and allow-list).
    REGISTRATION_CLOSED = "registration_closed"
    # The account was disabled by an administrator.
    ACCOUNT_DISABLED = "account_disabled"
    # The email belongs to a user linked to another Google account.
    ACCOUNT_CONFLICT = "account_conflict"
    # A request that changes data with session cookies did not come from our site.
    CSRF_FAILED = "csrf_failed"

    # Account deletion.
    # The account is scheduled for deletion. At sign-in: too late to cancel, the account
    # is about to be deleted.
    ACCOUNT_PENDING_DELETION = "account_pending_deletion"
    # The email typed to confirm the deletion is not the account's email.
    EMAIL_MISMATCH = "email_mismatch"

    # Uploads.
    # The file is larger than the limit for this kind of upload.
    FILE_TOO_LARGE = "file_too_large"
    # Not a picture in a supported format (JPEG, PNG, WebP), or a damaged one.
    UNSUPPORTED_IMAGE = "unsupported_image"

    # Profile.
    # Another account has this nickname (or it is reserved).
    USERNAME_TAKEN = "username_taken"
    # The nickname was changed recently; the profile says from when it can change again.
    USERNAME_CHANGE_TOO_SOON = "username_change_too_soon"

    # Watchlists.
    # No such watchlist, or the user is not a member (existence is not revealed).
    WATCHLIST_NOT_FOUND = "watchlist_not_found"
    # Only the owner of the watchlist may do this.
    WATCHLIST_OWNER_ONLY = "watchlist_owner_only"
    # The user already owns as many watchlists as the server allows.
    WATCHLIST_LIMIT_REACHED = "watchlist_limit_reached"
    # The person is not a member of this watchlist.
    WATCHLIST_MEMBER_NOT_FOUND = "watchlist_member_not_found"
    # The watchlist has as many members as allowed; nobody else can join.
    WATCHLIST_MEMBER_LIMIT_REACHED = "watchlist_member_limit_reached"
    # As many open links (and invitations, for a watchlist) as allowed; revoke one first.
    INVITE_LIMIT_REACHED = "invite_limit_reached"
    # No open invite with this link: unknown, already used, revoked or expired.
    INVITE_NOT_FOUND = "invite_not_found"
    # Nobody has this nickname, or the account is disabled or about to be deleted.
    PERSON_NOT_FOUND = "person_not_found"
    # The person is in this watchlist already.
    ALREADY_WATCHLIST_MEMBER = "already_watchlist_member"
    # The same person was invited as often as allowed within the last days.
    PERSON_INVITED_TOO_OFTEN = "person_invited_too_often"
    # No invitation waits under this ID: answered, revoked, expired or not yours.
    INVITATION_NOT_FOUND = "invitation_not_found"
    # No such entry, or the user is not a member of its watchlist.
    TITLE_NOT_FOUND = "title_not_found"
    # This TMDB title is already in the watchlist.
    TITLE_ALREADY_IN_WATCHLIST = "title_already_in_watchlist"
    # The watchlist has as many entries as allowed.
    TITLE_LIMIT_REACHED = "title_limit_reached"
    # A genre ID that is not in the fixed genre list.
    GENRE_NOT_FOUND = "genre_not_found"
    # No such label in this watchlist, or the user is not a member.
    LABEL_NOT_FOUND = "label_not_found"
    # The watchlist already has a label with this name (letter case ignored).
    LABEL_ALREADY_EXISTS = "label_already_exists"
    # The watchlist has as many labels as allowed.
    LABEL_LIMIT_REACHED = "label_limit_reached"
    # Title search is not configured on this server, or TMDB did not answer.
    MEDIA_SEARCH_UNAVAILABLE = "media_search_unavailable"
    # A TMDB entry takes its original name, year and poster from TMDB.
    TMDB_FIELD_NOT_EDITABLE = "tmdb_field_not_editable"

    # Workouts.
    # No such program of the member's.
    PROGRAM_NOT_FOUND = "program_not_found"
    # The member keeps the most programs allowed (active and archive together).
    PROGRAM_LIMIT_REACHED = "program_limit_reached"
    # The member already trains by the most programs allowed at the same time.
    ACTIVE_PROGRAM_LIMIT_REACHED = "active_program_limit_reached"
    # The program is in the archive; only an active program changes.
    PROGRAM_ARCHIVED = "program_archived"
    # The program is active; archive it first.
    PROGRAM_ACTIVE = "program_active"
    # A body weight for a day that has not come yet in the member's time zone.
    BODY_WEIGHT_FUTURE_DATE = "body_weight_future_date"
    # The days of the week repeat.
    PROGRAM_SCHEDULE_MISMATCH = "program_schedule_mismatch"
    # A program with logged workouts cannot change from a day in the past.
    PROGRAM_START_IN_PAST = "program_start_in_past"
    # No such logged workout, or it belongs to someone else.
    WORKOUT_NOT_FOUND = "workout_not_found"
    # The program already has a workout for today (open or logged today).
    WORKOUT_EXISTS = "workout_exists"
    # The workout is finished; reopen it to change it.
    WORKOUT_FINISHED = "workout_finished"
    # A later workout of the program exists, so this one can no longer be reopened or
    # deleted.
    WORKOUT_NOT_LATEST = "workout_not_latest"
    # No such stage, exercise or set in the planned workout.
    WORKOUT_ITEM_NOT_FOUND = "workout_item_not_found"
    # A day in the future or before the program's start.
    WORKOUT_DATE_INVALID = "workout_date_invalid"
    # A period that ends before it starts, ends in the future or is too long.
    WORKOUT_PERIOD_INVALID = "workout_period_invalid"
    # The day is marked as missed: it has no workout to reopen.
    WORKOUT_SKIPPED = "workout_skipped"
    # A change queued on a device was made in the future or too long ago.
    DEVICE_TIME_INVALID = "device_time_invalid"
    # A workout of the program is open; finish it first.
    WORKOUT_OPEN = "workout_open"
    # The program has no such workout or variant, or no short version.
    WORKOUT_CHOICE_INVALID = "workout_choice_invalid"

    # Reminders.
    # No such kind of reminder, or no such record to be reminded of.
    REMINDER_NOT_FOUND = "reminder_not_found"
    # This kind has no such setting or answer, or the first date is in the past.
    REMINDER_CHANGE_INVALID = "reminder_change_invalid"

    # Expenses.
    # No such transaction, receipt, product, rule or upload of the member's.
    EXPENSE_NOT_FOUND = "expense_not_found"
    # No such category of the member's.
    EXPENSE_CATEGORY_NOT_FOUND = "expense_category_not_found"
    # The member already has a category with this name (letter case ignored).
    EXPENSE_CATEGORY_EXISTS = "expense_category_exists"
    # The member has as many categories as allowed.
    EXPENSE_CATEGORY_LIMIT_REACHED = "expense_category_limit_reached"
    # A day that has not come yet in the member's time zone.
    EXPENSE_FUTURE_DATE = "expense_future_date"
    # The date and the sum of a transaction from a statement or a receipt do not change.
    EXPENSE_FIELD_NOT_EDITABLE = "expense_field_not_editable"
    # Not a PDF statement of a bank the section knows.
    STATEMENT_UNKNOWN = "statement_unknown"
    EXPENSE_BANK_LIMIT_REACHED = "expense_bank_limit_reached"
    # The PDF is protected with a password.
    STATEMENT_LOCKED = "statement_locked"
    # A scan or a photo: the PDF has pictures of pages and no text.
    STATEMENT_NO_TEXT = "statement_no_text"
    # A statement of this bank with no operations in it.
    STATEMENT_EMPTY = "statement_empty"
    # Not a link from the QR code of a fiscal operator the section knows.
    RECEIPT_LINK_UNKNOWN = "receipt_link_unknown"
    # The operator has no such receipt; a till can send it hours later.
    RECEIPT_MISSING = "receipt_missing"
    # The operator did not answer, or its answer has changed.
    RECEIPT_UNAVAILABLE = "receipt_unavailable"
    # The member has added this receipt before.
    RECEIPT_EXISTS = "receipt_exists"

    # A statement sent as data does not agree with itself: `details` says where.
    EXPENSE_STATEMENT_WRONG = "expense_statement_wrong"

    # Assistants.
    # The connection of this assistant does not allow it: the member chose so, or it is
    # not for assistants at all.
    ASSISTANT_NOT_ALLOWED = "assistant_not_allowed"
    # A request to connect that is not in order: an unknown address to return to, no code
    # challenge, a permission that does not exist.
    ASSISTANT_REQUEST_INVALID = "assistant_request_invalid"

    # Storage.
    # No such item, movement, receipt row, shopping row, recipe or meal of the household's.
    STORAGE_NOT_FOUND = "storage_not_found"
    # No such place or category of the household's.
    STORAGE_CATEGORY_NOT_FOUND = "storage_category_not_found"
    # The household already has an item, a place or a category with this name.
    STORAGE_NAME_EXISTS = "storage_name_exists"
    # The household has as many items, places, categories or recipes as allowed.
    STORAGE_LIMIT_REACHED = "storage_limit_reached"
    # An item with a history does not change how it is measured.
    STORAGE_UNIT_IN_USE = "storage_unit_in_use"
    # An amount for an item with a level, or a level for an item with an amount.
    STORAGE_AMOUNT_INVALID = "storage_amount_invalid"
    # A minimum that is not below "enough": the item would never leave the shopping list.
    STORAGE_MINIMUM_INVALID = "storage_minimum_invalid"
    STORAGE_BARCODE_INVALID = "storage_barcode_invalid"
    # The invite is unknown, used or expired.
    HOUSEHOLD_INVITE_NOT_FOUND = "household_invite_not_found"
    # As many open invites as allowed.
    HOUSEHOLD_INVITE_LIMIT_REACHED = "household_invite_limit_reached"
    # The household has as many people as allowed.
    HOUSEHOLD_FULL = "household_full"
    # The person keeps things of their own, which joining another household drops.
    HOUSEHOLD_IN_USE = "household_in_use"
    # Errands.
    # No such errand, step or series that this member may see.
    ERRAND_NOT_FOUND = "errand_not_found"
    # The errand is done, skipped or missed already.
    ERRAND_CLOSED = "errand_closed"
    # The errand is open, or a newer one of its series is closed already.
    ERRAND_NOT_REOPENABLE = "errand_not_reopenable"
    # It was given to somebody else, or only its owner may do this.
    ERRAND_NOT_ALLOWED = "errand_not_allowed"
    # An errand goes only to a friend of the member.
    ERRAND_PERSON_INVALID = "errand_person_invalid"
    # The rule never comes, for example after the last day.
    ERRAND_REPEAT_INVALID = "errand_repeat_invalid"
    # It ends before it starts, or only takes up hours it does not have.
    ERRAND_HOURS_INVALID = "errand_hours_invalid"
    ERRAND_LIMIT_REACHED = "errand_limit_reached"
    ERRAND_LABEL_NOT_FOUND = "errand_label_not_found"
    # There is a label with this name already (letter case ignored).
    ERRAND_LABEL_EXISTS = "errand_label_exists"
    ERRAND_LABEL_LIMIT_REACHED = "errand_label_limit_reached"
    ERRAND_TEMPLATE_NOT_FOUND = "errand_template_not_found"
    ERRAND_TEMPLATE_LIMIT_REACHED = "errand_template_limit_reached"

    # As many friends and sent requests as allowed.
    FRIEND_LIMIT_REACHED = "friend_limit_reached"
    # The plan of the day.
    # No such item in the member's plan, or it was handed back.
    PLAN_ITEM_NOT_FOUND = "plan_item_not_found"
    # The title, the note or the kind of another section's item.
    PLAN_FIELD_NOT_EDITABLE = "plan_field_not_editable"
    # The section plans the day of this item itself (a workout).
    PLAN_DAY_FIXED = "plan_day_fixed"
    # This item is marked done in its section, not in the plan.
    PLAN_DONE_IN_SECTION = "plan_done_in_section"
    # The person an item was handed to may only mark it.
    PLAN_NOT_OWNER = "plan_not_owner"
    PLAN_STEP_OF_STEP = "plan_step_of_step"
    # No free hour is left today for an item of this length.
    PLAN_NO_FREE_TIME = "plan_no_free_time"
    # The day is over and cannot be arranged.
    PLAN_PAST_DAY = "plan_past_day"
    # The offer was answered or has expired.
    PLAN_CHAIN_LIMIT_REACHED = "plan_chain_limit_reached"


class ErrorDetail(BaseModel):
    """One problem in the request, for example a missing or invalid field."""

    # Where the problem is: ["body", "name"], ["query", "page"], ...
    loc: list[str | int]
    # Machine-readable problem type, for example "missing" or "string_too_short".
    type: str
    # For a program that corrects its request: what it should have been, and what came.
    expected: str | None = None
    actual: str | None = None


class ErrorBody(BaseModel):
    code: ErrorCode
    details: list[ErrorDetail] | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody
