#!/usr/bin/env python3
"""Evidence PDF from an inventory table: one picture per page with its full caption above it.

Usage (macOS with sips and poppler's pdftotext):
    python3 -I scripts/belege-pdf.py build <inventory.md> <out.pdf>   builds, then checks
    python3 -I scripts/belege-pdf.py check <inventory.md> <out.pdf>   only checks
Inventory rows: | caption | /absolute/picture.png | ...
The check fails if a caption is not complete and inside its page (captions used to run off the right edge).
"""
import html
import os
import re
import subprocess
import sys
import tempfile
import textwrap

SIZE, LINE, MARGIN = 13, 17, 10


def captions(inventory):
    with open(inventory, encoding="utf-8") as f:
        rows = re.findall(r"^\| (.+?) \| (/.+?\.png) \|", f.read(), re.M)
    if not rows:
        sys.exit(f"no picture rows in {inventory}")
    return [(f"{n}/{len(rows)} {title}", path) for n, (title, path) in enumerate(rows, 1)]


def build(inventory, out):
    objs = [b"<</Type/Catalog/Pages 2 0 R>>", None,
            b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"]

    def add(o):
        objs.append(o)
        return len(objs)

    def stream(d, s):
        return b"<<%s/Length %d>>stream\n%s\nendstream" % (d, len(s), s)

    kids = []
    with tempfile.TemporaryDirectory() as tmp:
        for n, (caption, path) in enumerate(captions(inventory)):
            jpg = f"{tmp}/{n}.jpg"
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "65", "-Z", "1400", path, "--out", jpg],
                           check=True, capture_output=True)
            info = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", jpg],
                                  check=True, capture_output=True, text=True).stdout
            w, h = (int(re.search(rf"pixel{k}: (\d+)", info)[1]) for k in ("Width", "Height"))
            pw = max(w // 2, 500)
            # 0.6 em per character is wider than Helvetica's average, so a wrapped line stays inside; check() proves it.
            lines = textwrap.wrap(caption, int((pw - 2 * MARGIN) / (SIZE * 0.6)))
            ph = h // 2 + len(lines) * LINE + 2 * MARGIN
            with open(jpg, "rb") as f:
                img = add(stream(b"/Type/XObject/Subtype/Image/Width %d/Height %d/ColorSpace/DeviceRGB"
                                 b"/BitsPerComponent 8/Filter/DCTDecode" % (w, h), f.read()))
            body = b""
            for i, line in enumerate(lines):
                text = line.encode("cp1252").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
                body += b"BT /F %d Tf %d %d Td (%s) Tj ET " % (SIZE, MARGIN, ph - MARGIN - SIZE - i * LINE, text)
            body += b"q %d 0 0 %d %d 0 cm /I Do Q" % (w // 2, h // 2, (pw - w // 2) // 2)
            content = add(stream(b"", body))
            kids.append(add(b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 %d %d]/Resources<</Font<</F 3 0 R>>/XObject<</I %d 0 R>>>>"
                            b"/Contents %d 0 R>>" % (pw, ph, img, content)))
    objs[1] = b"<</Type/Pages/Count %d/Kids[%s]>>" % (len(kids), b" ".join(b"%d 0 R" % k for k in kids))
    pdf, offsets = bytearray(b"%PDF-1.4\n"), []
    for i, o in enumerate(objs, 1):
        offsets.append(len(pdf))
        pdf += b"%d 0 obj\n%s\nendobj\n" % (i, o)
    xref = len(pdf)
    pdf += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    pdf += b"trailer\n<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    with open(out, "wb") as f:
        f.write(pdf)


def check(inventory, pdf):
    xml = subprocess.run(["pdftotext", "-bbox", pdf, "-"], check=True, capture_output=True, text=True).stdout
    pages = re.findall(r'<page width="([\d.]+)" height="[\d.]+">(.*?)</page>', xml, re.S)
    expected = captions(inventory)
    if len(pages) != len(expected):
        sys.exit(f"FAIL {len(pages)} pages, {len(expected)} pictures in the inventory")
    bad = []
    for n, ((width, body), (caption, _)) in enumerate(zip(pages, expected), 1):
        words = re.findall(r'<word xMin="([\d.-]+)" yMin="[\d.-]+" xMax="([\d.-]+)" yMax="[\d.-]+">(.*?)</word>', body)
        inside = [html.unescape(t) for x0, x1, t in words if float(x0) >= 0 and float(x1) <= float(width)]
        if "".join(inside) != "".join(caption.split()):
            bad.append(n)
    if bad:
        sys.exit(f"FAIL caption cut off on {len(bad)} of {len(pages)} pages: {bad}")
    print(f"OK {len(pages)} pages, every caption complete inside its page")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("build", "check"):
        sys.exit(__doc__)
    if sys.argv[1] == "build":
        build(sys.argv[2], sys.argv[3])
    check(sys.argv[2], sys.argv[3])
