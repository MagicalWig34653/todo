import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { ACCENTS, VARIANTS } from './marks.mjs';

const hue = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

test('offers three to four variants', () => {
  assert.ok(VARIANTS.length >= 3 && VARIANTS.length <= 4);
});

test('large marks use 6 to 10 dots along the check or grid edge', () => {
  for (const v of VARIANTS) assert.ok(v.large.resolution >= 6 && v.large.resolution <= 10, v.id);
});

test('small marks are redrawn with fewer dots and keep an accent dot', () => {
  for (const v of VARIANTS) {
    assert.ok(v.small.resolution < 6, v.id);
    for (const size of [v.large, v.small]) assert.ok(size.dots.some((d) => d.tone === 'accent'), v.id);
  }
});

test('every dot stays inside the icon', () => {
  for (const v of VARIANTS) {
    for (const [mark, box] of [[v.large, 100], [v.small, 16]]) {
      for (const { x, y, r } of mark.dots) assert.ok(x - r >= 0 && y - r >= 0 && x + r <= box && y + r <= box, v.id);
    }
  }
});

test('accent colors are not the usual blue or violet', () => {
  for (const a of ACCENTS) for (const c of [a.dark, a.light]) assert.ok(hue(c) < 190 || hue(c) > 330, `${a.id} ${c}`);
});

test('comparison sheets are rendered for dark and light', () => {
  for (const mode of ['dark', 'light']) assert.ok(existsSync(new URL(`./sheet-${mode}.png`, import.meta.url)), mode);
});
