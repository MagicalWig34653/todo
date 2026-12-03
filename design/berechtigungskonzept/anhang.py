#!/usr/bin/env python3
"""Turns the two inventory lists (Markdown, ./inventar) into the appendix part teile/90-anhang.html. Run before render.mjs."""
import html, re
from pathlib import Path

here = Path(__file__).parent

def inline(text: str) -> str:
    text = html.escape(text, quote=False)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    return re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', text)

def convert(markdown: str, prefix: str) -> str:
    out, rows, items = [], [], []
    def flush():
        nonlocal rows, items
        if rows:
            head, body = rows[0], rows[2:]
            widths = {'UI-': (7, 14, 11, 21, 12, 18, 17), 'API-': (7, 17, 14, 22, 12, 18, 10)}[prefix] if len(head) == 7 else ()
            cols = '<colgroup>' + ''.join(f'<col style="width:{w}%">' for w in widths) + '</colgroup>' if widths else ''
            out.append(f'<table class="anhang">{cols}<tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr>'
                       + ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body) + '</table>')
            rows = []
        if items:
            out.append('<ul>' + ''.join(f'<li>{inline(i)}</li>' for i in items) + '</ul>')
            items = []
    for line in markdown.splitlines():
        line = line.rstrip()
        if line.startswith('|'):
            if items: flush()
            cells = [c.strip() for c in line.strip('|').split('|')]
            if re.fullmatch(r'[A-Z]\d+|\d+\.\d+', cells[0]): cells[0] = prefix + cells[0]
            if prefix == 'UI-': cells = [re.sub(r'\bsiehe ([A-Z]\d+)\b', r'siehe UI-\1', c) for c in cells]
            rows.append(cells)
            continue
        match = re.match(r'^(?:- |\d+\. )(.*)', line)
        if match:
            if rows: flush()
            items.append(match.group(1))
            continue
        flush()
        if line.startswith('## '): out.append(f'<h3>{inline(line[3:])}</h3>')
        elif line.startswith('# '): out.append(f'<h2>{inline(line[2:])}</h2>')
        elif line and line != '---': out.append(f'<p>{inline(line)}</p>')
    flush()
    return '\n'.join(out)

parts = ['<section class="kapitel" id="anhang">', '<h1>Anhang · Vollständige Fundstellen</h1>',
         '<p class="unterzeile">Rohlisten der Bestandsaufnahme vom 3.12.2026, nur aus Code, Verträgen und ADRs gelesen. Nummern wie API-2.4 oder UI-P17 verweisen aus Kapitel 4 hierher („UI-“ Oberfläche, „API-“ Server und MCP). Die Spalte „Bild“ nennt das Bild in Kapitel 4 oder den Grund, warum es keines gibt. „unsicher“ heißt: nicht vollständig im Code nachverfolgt.</p>']
for name, prefix in (('oberflaeche.md', 'UI-'), ('server-und-mcp.md', 'API-')):
    parts.append(convert((here / 'inventar' / name).read_text(encoding='utf-8'), prefix))
parts.append('</section>')
(here / 'teile' / '90-anhang.html').write_text('\n'.join(parts), encoding='utf-8')
print('teile/90-anhang.html')
