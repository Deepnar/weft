"""How an email looks: Weft's cloth with its label on top, then the letter.

Everything is a table with colours in it and no pictures, because mail programs
hide pictures from senders they do not know. Whatever comes from the database is
escaped here, so a college's name cannot become markup in somebody's inbox.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr
from html import escape

from app.config import settings

_INK, _SOFT, _GREEN, _CANVAS, _LINE = "#16212B", "#44525F", "#0C4A3E", "#F7F9F9", "#DFE5E6"
_FONT = "font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif;"
# Weft threads of the cloth, repeated in an order that never lines up in rows.
_THREADS = ("#2A7560", "#6FAE9A", "#1D5F4E", "#8DC6B2", "#4A947E", "#175243", "#6FAE9A")
_COLUMNS, _LABEL = 15, 7


@dataclass
class Letter:
    subject: str
    title: str
    lines: list[str]
    button: tuple[str, str] | None = None
    facts: list[tuple[str, str]] = field(default_factory=list)
    after: list[str] = field(default_factory=list)

    def text(self) -> str:
        parts = list(self.lines)
        if self.facts:
            parts.append("\n".join(f"{name}: {value}" for name, value in self.facts))
        if self.button:
            parts.append(f"{self.button[0]}:\n{self.button[1]}")
        return "\n\n".join(parts + self.after) + "\n"

    def html(self) -> str:
        def paragraph(line: str, colour: str = _INK, size: int = 16) -> str:
            return (f'<p style="margin:0 0 16px;{_FONT}font-size:{size}px;'
                    f'line-height:1.6;color:{colour}">{escape(line)}</p>')

        body = "".join(paragraph(line) for line in self.lines)
        if self.facts:
            cell = f"padding:10px 0;border-top:1px solid {_LINE};{_FONT}font-size:15px;"
            body += ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
                     'style="margin:8px 0 24px">' + "".join(
                         f'<tr><td style="{cell}color:{_SOFT}">{escape(name)}</td>'
                         f'<td align="right" style="{cell}color:{_INK};font-weight:600">'
                         f'{escape(value)}</td></tr>' for name, value in self.facts) + "</table>")
        if self.button:
            label, link = escape(self.button[0]), escape(self.button[1])
            body += (
                '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px">'
                f'<tr><td bgcolor="{_GREEN}" style="border-radius:8px">'
                f'<a href="{link}" style="display:inline-block;padding:14px 26px;{_FONT}'
                f'font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none">{label}</a>'
                "</td></tr></table>")
        body += "".join(paragraph(line, _SOFT, 14) for line in self.after)
        if self.button:
            # The whole address is in the plain text version; here it is only noise.
            body += (f'<p style="margin:0;{_FONT}font-size:14px;line-height:1.6;color:{_SOFT}">'
                     f'Button not working? <a href="{link}" style="color:{_GREEN}">'
                     "Open the link here</a>.</p>")
        site = settings.WEB_URL.rstrip("/")
        name = f'<a href="{escape(site)}" style="color:{_GREEN}">Weft</a>' if site else "Weft"
        return (
            '<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width">'
            '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">'
            f"<title>{escape(self.subject)}</title></head>"
            f'<body style="margin:0;padding:0;background:{_CANVAS}">'
            f'<div style="display:none;max-height:0;overflow:hidden">{escape(self.lines[0])}</div>'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{_CANVAS}">'
            '<tr><td align="center" style="padding:24px 12px">'
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            'style="max-width:560px"><tr><td>' + _cloth() + "</td></tr>"
            '<tr><td bgcolor="#FFFFFF" style="padding:36px 32px 32px">'
            f'<h1 style="margin:0 0 20px;{_FONT}font-size:28px;line-height:1.2;font-weight:800;'
            f'color:{_INK}">{escape(self.title)}</h1>{body}</td></tr>'
            f'<tr><td style="padding:20px 32px;{_FONT}font-size:13px;line-height:1.5;color:{_SOFT}">'
            f"Sent by {name}, which plans the timetables of a whole college. "
            "Nobody reads answers to this address.</td></tr></table></td></tr></table></body></html>")

    def to(self, address: str) -> EmailMessage:
        message = EmailMessage()
        message["Subject"] = " ".join(self.subject.split())
        name, sender = parseaddr(settings.SMTP_FROM)
        message["From"] = formataddr((name or "Weft", sender))
        message["To"] = address
        message["Message-ID"] = make_msgid(domain=sender.rpartition("@")[2] or None)
        # Asks other machines not to answer with "I am on holiday".
        message["Auto-Submitted"] = "auto-generated"
        message.set_content(self.text())
        message.add_alternative(self.html(), subtype="html")
        return message


def _cloth() -> str:
    """Five rows of weave with the label sewn over the middle."""
    side = (_COLUMNS - _LABEL) // 2
    rows = []
    for row in range(5):
        cells = []
        for column in range(_COLUMNS):
            if 1 <= row <= 3 and side <= column < side + _LABEL:
                if row == 1 and column == side:
                    cells.append(
                        f'<td colspan="{_LABEL}" rowspan="3" align="center" bgcolor="{_CANVAS}" '
                        f'style="border-left:3px dashed {_GREEN};border-right:3px dashed {_GREEN};'
                        f'{_FONT}font-size:30px;line-height:1;font-weight:900;letter-spacing:3px;'
                        f'color:{_INK}">WEFT</td>')
                continue
            thread = _THREADS[(row * 3 + column * 2) % len(_THREADS)]
            colour = "#0A3B31" if (row + column) % 2 else thread
            cells.append(f'<td bgcolor="{colour}" height="22" '
                         'style="font-size:0;line-height:0">&nbsp;</td>')
        rows.append("<tr>" + "".join(cells) + "</tr>")
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="2" bgcolor="#07332B" '
            'style="table-layout:fixed">' + "".join(rows) + "</table>")
