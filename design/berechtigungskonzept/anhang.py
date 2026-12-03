#!/usr/bin/env python3
"""Turns the two inventory lists (Markdown, ./inventar) into the appendix part teile/90-anhang.html. Run before render.mjs."""
import html, re
from pathlib import Path

here = Path(__file__).parent

def inline(text: str) -> str:
    text = html.escape(text, quote=False)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    return re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', text)

def convert(markdown: str) -> str:
    out, rows, items = [], [], []
    def flush():
        nonlocal rows, items
        if rows:
            head, body = rows[0], rows[2:]
            out.append('<table class="anhang"><tr>' + ''.join(f'<th>{inline(c)}</th>' for c in head) + '</tr>'
                       + ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body) + '</table>')
            rows = []
        if items:
            out.append('<ul>' + ''.join(f'<li>{inline(i)}</li>' for i in items) + '</ul>')
            items = []
    for line in markdown.splitlines():
        line = line.rstrip()
        if line.startswith('|'):
            if items: flush()
            rows.append([c.strip() for c in line.strip('|').split('|')])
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
         '<p class="unterzeile">Rohlisten der Bestandsaufnahme vom 3.12.2026, nur aus Code, Verträgen und ADRs gelesen. Nummern wie 2.4 oder P17 verweisen aus Kapitel 4 hierher. „unsicher“ heißt: nicht vollständig im Code nachverfolgt.</p>']
for name in ('oberflaeche.md', 'server-und-mcp.md'):
    parts.append(convert((here / 'inventar' / name).read_text(encoding='utf-8')))
parts.append('</section>')
(here / 'teile' / '90-anhang.html').write_text('\n'.join(parts), encoding='utf-8')
print('teile/90-anhang.html')
