"""Sums in a printed line, also the misprinted ones: some files draw a zero as the letter O.

The readers of statements never correct a misprint themselves: a guessed sum is worse than a
question. A corrected reading only serves to find the line again when the member's assistant
says what it holds.
"""

import re

# Letters that stand for digits in badly made files, Latin and Cyrillic.
_LETTERS = str.maketrans("Oo\u041e\u043eIl\u0406\u0456\u0417\u0437\u0412BSs", "00001111338855")
_NUMBER = r"(?:\d{1,3}(?:[ ,.'\u2019]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)"
_DATE = re.compile(r"\d{1,4}[./-]\d{1,2}[./-]\d{1,4}")
# A group of a long sum is a word of its own: "1 250 000,00" has three.
_MAX_WORDS = 5
# A longer number is an account or a document.
_MAX_DIGITS = 11
LONG_NUMBER = re.compile(
    r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}(?: ?[A-Z0-9]{1,3})?\b"  # an account, also in fours
    r"|\b\d{4}(?: \d{4}){3}\b"  # a card
    r"|\d{10,}"
)


def hide_numbers(text: str) -> str:
    """Numbers of accounts, cards and documents say nothing a member needs to see."""
    return LONG_NUMBER.sub("***", text)


def _words(line: str) -> list[tuple[str, bool]]:
    """The words of a line that can be a part of a sum, and whether each is misprinted. A
    word that cannot be one is empty: it parts the sums around it."""
    found = []
    for word in re.sub("[\u00a0\u202f]", " ", line).split():
        bare = re.sub(r"^[+\-\u2212\u2013(]+|[^\w]+$", "", word)
        bare = re.sub(r"(?<=\d)[A-Z]{3}$", "", bare)
        fixed = bare.translate(_LETTERS)
        if _DATE.fullmatch(fixed) or not re.search(r"\d", bare):
            found.append(("", False))
        elif re.fullmatch(r"[\d.,'\u2019]+", fixed):
            found.append((fixed, fixed != bare))
        else:
            found.append(("", False))
    return found


def _minor(text: str) -> int | None:
    if not re.fullmatch(_NUMBER, text):
        return None
    part = re.search(r"[.,](\d{1,2})$", text)
    whole = re.sub(r"\D", "", text[: part.start()] if part else text)
    if len(whole) > _MAX_DIGITS:
        return None
    return int(whole) * 100 + (int(part[1].ljust(2, "0")) if part else 0)


def sums_in(line: str) -> set[int]:
    """Every sum the line can hold, in minor units and without a sign. "KOFE 3 3 900,00" can
    be 900, 3 900 or just a number of a shop: all of them are here."""
    words = [word for word, _ in _words(line)]
    found = set()
    for first in range(len(words)):
        for last in range(first, min(first + _MAX_WORDS, len(words))):
            if not words[last]:
                break
            if minor := _minor(" ".join(words[first : last + 1])):
                found.add(minor)
    return found


def is_misprinted(text: str, *, cell: bool = False) -> bool:
    """A sum of the text has letters among its digits. In a cell of sums any letter is wrong;
    in a whole line "S7" can be a shop, so only a sum with its two last digits counts."""
    return any(
        wrong and (cell or re.search(r"[.,]\d{2}$", word) is not None)
        for word, wrong in _words(text)
    )
