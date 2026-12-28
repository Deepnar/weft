"""Printable timetables: A4 landscape, one class (or one teacher) per page."""
from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    KeepInFrame, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)
from sqlalchemy.orm import Session

from app.models.generation import TimetableSlot
from app.services.timetable_view import grid_for, named_sessions

_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_INK = colors.HexColor("#1B2430")
_GREEN = colors.HexColor("#0C4A3E")
_LINE = colors.HexColor("#C9D1D3")
_BREAK = colors.HexColor("#EEF2F1")

_TITLE = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=17,
                        leading=21, textColor=_INK)
_HEAD = ParagraphStyle("head", fontName="Helvetica-Bold", fontSize=10, leading=12,
                       textColor=colors.white, alignment=1)
_TIME = ParagraphStyle("time", fontName="Helvetica", fontSize=8.5, leading=11,
                       textColor=_INK, alignment=2)
_BREAK_TEXT = ParagraphStyle("break", fontName="Helvetica", fontSize=8.5, leading=10,
                             textColor=_INK, alignment=1)
_CELL = ParagraphStyle("cell", fontName="Helvetica", fontSize=9, leading=11.5,
                       textColor=_INK)
_SMALL = ParagraphStyle("small", parent=_CELL, fontSize=8, leading=9.6)

_PAGE = landscape(A4)
_MARGIN = 1 * cm
_WIDTH = _PAGE[0] - 2 * _MARGIN
_HEIGHT = _PAGE[1] - 2 * _MARGIN - 12
_TIME_WIDTH = 1.7 * cm


def generate_timetable_pdf(db: Session, slots: list[TimetableSlot],
                           title: str = "Timetable", one_grid: bool = False) -> BytesIO:
    """Draw the slots, one page per class.

    ``one_grid`` puts everything on a single page and names the class in each
    cell: that is a teacher's week, which spans several classes.
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=_PAGE, title=title,
                            leftMargin=_MARGIN, rightMargin=_MARGIN,
                            topMargin=_MARGIN, bottomMargin=_MARGIN)
    if not slots:
        doc.build([Paragraph(escape(title), _TITLE), Spacer(1, 12),
                   Paragraph("There are no classes in this timetable.", _CELL)])
        buffer.seek(0)
        return buffer

    if one_grid:
        pages = [(title, slots)]
    else:
        by_class: dict[int | None, list[TimetableSlot]] = {}
        for s in slots:
            by_class.setdefault(s.student_group_id, []).append(s)
        pages = [(None, group) for group in by_class.values()]

    story = []
    for heading, page_slots in pages:
        sessions = named_sessions(db, page_slots)
        if story:
            story.append(PageBreak())
        page = [Paragraph(escape(heading or sessions[0]["group_name"] or title), _TITLE),
                Spacer(1, 8),
                _table(grid_for(db, page_slots), sessions, name_class=one_grid)]
        # A crowded week shrinks to the page instead of spilling onto a second.
        story.append(KeepInFrame(_WIDTH, _HEIGHT, page, mode="shrink", hAlign="LEFT"))
    doc.build(story)
    buffer.seek(0)
    return buffer


def _describe(sessions: list[dict], name_class: bool) -> tuple[str, ...]:
    """The lines of one cell. Two consecutive hours with equal lines are one
    lesson, so nothing about the hour itself may appear here."""
    lines = []
    for s in sorted(sessions, key=lambda s: (s["batches"], s["subject_name"] or "")):
        subject = escape(s["subject_name"] or s["subject_code"]
                         or s["session_type"].capitalize())
        detail = [s["group_name"]] if name_class else [s["faculty_name"]]
        detail = escape(", ".join(x for x in [*detail, s["room_code"]] if x))
        if s["session_type"] == "TUTORIAL":
            subject += " (tutorial)"
        batches = "+".join(f"B{b}" for b in s["batches"])
        if len(sessions) > 1 or batches:
            prefix = f"<b>{batches}</b> " if batches else ""
            lines.append(f"{prefix}{subject}<br/><font color='#4A5763'>{detail}</font>")
        else:
            lines.append(f"<b>{subject}</b><br/><font color='#4A5763'>{detail}</font>")
    return tuple(lines)


def _table(grid: dict, sessions: list[dict], name_class: bool) -> Table:
    days, rows = grid["days"], grid["rows"]
    at: dict[tuple[int, int], list[dict]] = {}
    for s in sessions:
        at.setdefault((s["day_of_week"], s["slot_number"]), []).append(s)

    data = [[""] + [Paragraph(_DAYS[d], _HEAD) for d in days]]
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), _GREEN),
        ("BOX", (0, 0), (-1, -1), 0.6, _LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, _LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]
    text: list[list[tuple]] = []
    for y, row in enumerate(rows, start=1):
        clock = f"{row['start']:%H:%M}"
        if row["kind"] == "break":
            data.append([Paragraph(
                f"Break, {clock} to {row['end']:%H:%M}", _BREAK_TEXT)]
                + [""] * len(days))
            style += [("SPAN", (0, y), (-1, y)), ("BACKGROUND", (0, y), (-1, y), _BREAK)]
            text.append([()] * len(days))
            continue
        text.append([_describe(at.get((d, row["slot"]), []), name_class) for d in days])
        data.append([Paragraph(f"{clock}<br/>{row['end']:%H:%M}", _TIME)]
                    + [[Paragraph(t, _SMALL if len(c) > 1 else _CELL) for t in c]
                       for c in text[-1]])

    # Join the hours of a longer lesson into one cell.
    for x in range(len(days)):
        y = 0
        while y < len(rows):
            end = y
            while text[y][x] and end + 1 < len(rows) and text[end + 1][x] == text[y][x]:
                end += 1
            if end > y:
                style.append(("SPAN", (x + 1, y + 1), (x + 1, end + 1)))
                for covered in range(y + 1, end + 1):
                    data[covered + 1][x + 1] = ""
            y = end + 1

    widths = [_TIME_WIDTH] + [(_WIDTH - _TIME_WIDTH) / len(days)] * len(days)
    heights = [20] + [20 if r["kind"] == "break" else None for r in rows]
    table = Table(data, colWidths=widths, rowHeights=heights, style=style)
    table.wrap(_WIDTH, _HEIGHT)
    # Share the rest of the page so every hour is equally tall and a light week
    # still fills the sheet. A row that needs more keeps it.
    hours = [y for y, r in enumerate(rows, start=1) if r["kind"] == "slot"]
    fixed = sum(h for y, h in enumerate(table._rowHeights) if y not in hours)
    even = (_HEIGHT - 32 - fixed) / max(1, len(hours))
    heights = [max(h, even) if y in hours else h
               for y, h in enumerate(table._rowHeights)]
    return Table(data, colWidths=widths, rowHeights=heights, repeatRows=1, style=style)
