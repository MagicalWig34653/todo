#!/usr/bin/env python3
"""Checks that every appendix number is covered by a verdict row in chapter 4 and prints the verdict counts."""
import collections, html, re
from pathlib import Path
here = Path(__file__).parent
appendix = (here / 'teile' / '90-anhang.html').read_text(encoding='utf-8')
numbers = []
for row in re.findall(r'<tr>(.*?)</tr>', appendix, re.S):
    cells = [html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
    if cells and re.fullmatch(r'(UI-[A-Z]\d+|API-\d+\.\d+)', cells[0]): numbers.append(cells[0])
chapter = (here / 'teile' / '40-bestandsaufnahme.html').read_text(encoding='utf-8')
rows = re.findall(r'<td class="(ja|teil|nein|kein)">(?:öffnen|erklären|bleibt|keine Sperre)</td><td>.*?</td><td>([^<]*)</td></tr>', chapter)
refs = collections.Counter()
for _, cell in rows:
    for part in cell.split(','):
        part = part.strip()
        m = re.fullmatch(r'(\S+) bis (\S+)', part)
        if not m: refs[part] += 1; continue
        a, b = m.groups()
        if a.startswith('API-'):
            section, first = a[4:].split('.'); last = b[4:].split('.')[1]
            for n in range(int(first), int(last) + 1): refs[f'API-{section}.{n}'] += 1
        else:
            for n in range(int(a[4:]), int(b[4:]) + 1): refs[f'{a[:4]}{n}'] += 1
print('Anhang:', len(numbers), 'UI', sum(n.startswith('UI-') for n in numbers), 'API', sum(n.startswith('API-') for n in numbers))
print('Zeilen:', len(rows), dict(collections.Counter(v for v, _ in rows)))
print('ohne Urteil:', [n for n in numbers if n not in refs])
print('unbekannt:', [r for r in refs if r not in numbers])
