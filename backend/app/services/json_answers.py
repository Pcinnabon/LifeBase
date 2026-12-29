"""The JSON in what a member brought back from an assistant.

An answer copied from a chat often has words around the JSON, so it is looked for in a
code block first, then from the first brace on. When it cannot be read, the error says
what is wrong and near what.
"""

import json
import re
from typing import Any, Literal

_CODE_BLOCK = re.compile(r"```[a-zA-Z]*\s*(\{.*?\})\s*```", re.DOTALL)
_START = re.compile(r"[{\[]")
_NEAR_LENGTH = 60
# Brackets among the words of an answer; more of them is no answer.
_MAX_ASIDES = 100

type Problem = Literal["no_json", "cut", "broken"]


class UnreadableError(Exception):
    """No JSON at all, JSON without its end, or JSON with a mistake."""

    def __init__(self, problem: Problem, near: str | None = None, line: int | None = None):
        super().__init__(problem)
        self.problem: Problem = problem
        # The name read last before the problem, and the line of the problem, from 1.
        self.near = near
        self.line = line


def read_first(text: str) -> Any:
    """The one object the answer is about."""
    text = text.lstrip("\ufeff")
    for block in _CODE_BLOCK.finditer(text):
        try:
            return json.loads(block[1])
        except json.JSONDecodeError:
            continue
    start = text.find("{")
    if start < 0:
        raise UnreadableError("no_json")
    try:
        return json.JSONDecoder().raw_decode(text, start)[0]
    except json.JSONDecodeError as error:
        raise _unreadable(text, start, error) from None


def read_all(text: str, name: str) -> list[Any]:
    """Every object and list in the text, in order: an assistant can answer in several
    pieces, and a member can bring several files at once. A piece that cannot be read is an
    error, so nothing is lost silently. `name` is the field that names a place."""
    found: list[Any] = []
    position = asides = 0
    while start := _START.search(text, position):
        try:
            value, position = json.JSONDecoder().raw_decode(text, start.start())
        except json.JSONDecodeError as error:
            if start[0] == "{":
                raise _unreadable(text, start.start(), error, name) from None
            # A bracket among the words, or a list whose objects tell what is wrong.
            position = start.end()
            asides += 1
            if asides > _MAX_ASIDES:
                break
        except (ValueError, RecursionError):
            # A number of thousands of digits, or thousands of brackets inside one another.
            raise UnreadableError("broken") from None
        else:
            found.append(value)
    if not found:
        raise UnreadableError("no_json")
    return found


def _unreadable(
    text: str, start: int, error: json.JSONDecodeError, name: str = "name"
) -> UnreadableError:
    pattern = re.compile(rf'"{name}"\s*:\s*"((?:[^"\\]|\\.)*)"')
    is_cut = _is_open(text[start:])
    # The names read so far: the last one is near the place of the problem.
    names = pattern.findall(text, start) if is_cut else pattern.findall(text, start, error.pos)
    near = names[-1][:_NEAR_LENGTH] if names else None
    if is_cut:
        return UnreadableError("cut", near)
    return UnreadableError("broken", near, error.lineno)


def _is_open(text: str) -> bool:
    """The text ends inside a string, an object or a list: the end is missing."""
    depth = 0
    in_string = escaped = False
    for char in text:
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in "{[":
            depth += 1
        elif char in "}]":
            depth -= 1
            if depth == 0:
                return False
    return True
