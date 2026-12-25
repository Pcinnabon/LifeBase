"""Draws seed/expenses/statement-freedom.pdf: a made-up statement in the layout of a real
one, to try the upload and to test the parser. The people, shops and sums do not exist.

Not a part of the backend: it needs reportlab (pip install reportlab) and a font with
Cyrillic letters, and it runs again only when the example changes:
    python seed/expenses/make_statement.py DejaVuSans.ttf seed/expenses/statement-freedom.pdf
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

data = json.loads((Path(__file__).parent / "statement-freedom.json").read_text("utf-8"))


def money(minor: int) -> str:
    return f"{'+' if minor > 0 else '-'}{abs(minor) / 100:,.2f}"


def main(font: str, target: str) -> None:
    pdfmetrics.registerFont(TTFont("Text", font))
    text = ParagraphStyle("text", fontName="Text", fontSize=8.5, leading=11)
    title = ParagraphStyle("title", fontName="Text", fontSize=14, leading=18)
    totals: dict[str, int] = defaultdict(int)
    for _, amount, operation, _ in data["rows"]:
        totals[operation] += amount
    story = [Paragraph(data["title"], title)]
    story += [Paragraph(line, text) for line in data["header"]]
    story += [Spacer(0, 6), Paragraph(data["summary"], text)]
    for operation in data["summary_order"]:
        total = totals.get(operation, 0)
        sign = "" if total == 0 else "-" if total < 0 else "+"
        story.append(Paragraph(f"{operation} {sign}{abs(total) / 100:,.2f}\u20b8", text))
    story += [Paragraph(line, text) for line in data["footer"]]
    cells = [[Paragraph(name, text) for name in data["columns"]]]
    for day, amount, operation, details in data["rows"]:
        row = [day, f"{money(amount)} \u20b8", "KZT", operation, details]
        cells.append([Paragraph(value, text) for value in row])
    table = Table(cells, colWidths=[66, 84, 52, 88, 230], repeatRows=1)
    table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.grey)]))
    story += [Spacer(0, 8), table]
    SimpleDocTemplate(target, pagesize=A4, title="Example", invariant=1).build(story)


if __name__ == "__main__":
    main(*sys.argv[1:3])
