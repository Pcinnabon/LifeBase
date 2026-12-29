"""Draws seed/expenses/statement-other.pdf: a made-up statement of a bank the section does
not know, for trying a member's template (template-other.json is a right one). It has no
lines, two sums side by side and dates broken in two. Nobody and nothing in it exists.

Not a part of the backend: it needs reportlab (pip install reportlab) and a font with
Cyrillic letters, and it runs again only when the example changes:
    python seed/expenses/make_other_statement.py DejaVuSans.ttf seed/expenses/statement-other.pdf
"""

import json
import sys
from pathlib import Path

from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

data = json.loads((Path(__file__).parent / "statement-other.json").read_text("utf-8"))


def money(minor: int) -> str:
    return f"{abs(minor) / 100:,.2f}".replace(",", " ").replace(".", ",") if minor else ""


def main(font: str, target: str) -> None:
    pdfmetrics.registerFont(TTFont("Text", font))
    text = ParagraphStyle("text", fontName="Text", fontSize=8.5, leading=11)
    right = ParagraphStyle("right", parent=text, alignment=TA_RIGHT)
    rows = data["rows"]
    balance = data["opening"]
    cells = [[Paragraph(name, text) for name in data["columns"]]]
    for day, amount, details in rows:
        balance += amount
        sums = [money(min(amount, 0)), money(max(amount, 0)), money(balance)]
        cells.append(
            [Paragraph(value, text) for value in (day, day, details)]
            + [Paragraph(value, right) for value in sums]
        )
    table = Table(cells, colWidths=[62, 62, 170, 72, 72, 82], repeatRows=1)
    table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    spent = -sum(amount for _, amount, _ in rows if amount < 0)
    received = sum(amount for _, amount, _ in rows if amount > 0)
    lines = [*data["header"]]
    for name, value in zip(
        data["totals"], (data["opening"], spent, received, balance), strict=True
    ):
        lines.append(f"{name}: {money(value)} \u20b8")

    def foot(canvas: object, document: object) -> None:
        canvas.setFont("Text", 7)  # type: ignore[attr-defined]
        canvas.drawString(40, 20, f"{data['foot']} {document.page}")  # type: ignore[attr-defined]

    story = [Paragraph(line, text) for line in lines] + [Spacer(0, 8), table]
    SimpleDocTemplate(target, pagesize=A4, title="Example", invariant=1).build(
        story, onFirstPage=foot, onLaterPages=foot
    )


if __name__ == "__main__":
    main(*sys.argv[1:3])
