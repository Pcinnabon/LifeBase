"""Comparing what was read with the totals the bank has printed.

A card can hold several currencies, while its totals are in one of them, by a rate the bank
applies without printing it. The rate is worked out from the totals: when two kinds of
operations agree on it, it is the bank's, and everything else is checked by it.
"""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field

Moves = Mapping[str, Sequence[tuple[int, str]]]


@dataclass
class Sums:
    """Money that left and money that came, both without a sign."""

    out: int = 0
    came: int = 0
    count: int = 0

    def add(self, amount: int) -> None:
        self.count += 1
        if amount < 0:
            self.out -= amount
        else:
            self.came += amount


@dataclass
class Kind:
    """One printed total and the operations it is of."""

    total: int
    own: Sums = field(default_factory=Sums)
    foreign: Sums = field(default_factory=Sums)

    def misfit(self, rate: float = 0) -> int:
        """Above zero, so much is missing. The bank does not say whether money that came
        back is taken off, so every way of adding counts as right."""
        out = self.own.out + self.foreign.out * rate
        came = self.own.came + self.foreign.came * rate
        ways = (out + came, abs(came - out), max(out, came), min(out, came) or out + came)
        nearest = min(ways, key=lambda way: abs(self.total - way))
        return self.total - round(nearest)

    def rates(self) -> Iterable[tuple[float, float]]:
        """The rates that would explain the total, each with how far off it can be: the
        bank rounds every operation."""
        own, foreign = self.own, self.foreign
        for base, times in (
            (own.out + own.came, foreign.out + foreign.came),
            (own.out - own.came, foreign.out - foreign.came),
            (own.came - own.out, foreign.came - foreign.out),
            (own.out, foreign.out),
            (own.came, foreign.came),
        ):
            if times > 0 and self.total > base:
                yield (self.total - base) / times, foreign.count / times

    def fits(self, rate: float, error: float) -> bool:
        most = self.foreign.count + error * (self.foreign.out + self.foreign.came)
        return abs(self.misfit(rate)) <= most


def total_gap(printed: Mapping[str, int], moves: Moves, currency: str) -> int | None:
    """How far the operations are from the printed totals, both by kind: above zero, so much
    is missing; below, so much is too much. Null when there is nothing to compare with."""
    kinds: dict[str, Kind] = {name: Kind(total) for name, total in printed.items()}
    others: dict[str, set[str]] = defaultdict(set)
    for name, kind in kinds.items():
        for amount, code in moves.get(name, ()):
            (kind.own if code == currency else kind.foreign).add(amount)
            if code != currency:
                others[name].add(code)
    gaps = [kind.misfit() for name, kind in kinds.items() if name not in others]
    abroad = [kinds[name] for name in others]
    is_known = not abroad
    # Two currencies have two rates, and nothing tells them apart.
    if abroad and len(set().union(*others.values())) == 1:
        found = _rate(abroad)
        if found is not None:
            is_known = True
            rate, error = found
            gaps += [0 if kind.fits(rate, error) else kind.misfit(rate) for kind in abroad]
    if not gaps:
        return None
    gap = sum(value for value in gaps if value > 0) or sum(gaps)
    # What could be compared adds up, and the rest nobody can compare.
    return gap if gap or is_known else None


def _rate(kinds: Sequence[Kind]) -> tuple[float, float] | None:
    """The rate most of the totals agree on. One total alone proves nothing: any rate would
    explain it."""
    if len(kinds) < 2:
        return None
    found = [pair for kind in kinds for pair in kind.rates()]
    if not found:
        return None

    def order(pair: tuple[float, float]) -> tuple[int, bool, int]:
        rate, error = pair
        fits = [kind.fits(rate, error) for kind in kinds]
        misfits = [0 if fit else kind.misfit(rate) for fit, kind in zip(fits, kinds, strict=True)]
        # When they do not agree, an operation is missing rather than read twice.
        return -sum(fits), min(misfits) < 0, sum(map(abs, misfits))

    return min(found, key=order)
