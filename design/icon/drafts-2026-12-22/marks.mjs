// Single source for the four dot-check logo drafts. Large marks use a 100-unit box, small marks a 16-pixel box.
// `resolution` is the dot count along the check (A, C) or along the grid edge (B, D).

export const ACCENTS = [
  { id: 'orange', label: 'Orange', dark: '#FF6B35', light: '#C2410C' },
  { id: 'sun', label: 'Sonnengelb', lightLabel: 'Ocker', dark: '#FFC933', light: '#A16800' },
  { id: 'green', label: 'Grün', dark: '#3DD68C', light: '#157F3C' },
];

export const THEMES = {
  dark: { background: '#121214', dot: '#F5F4F0', faint: '#3A3A3D' },
  light: { background: '#ECEAE5', dot: '#1A1A1C', faint: '#BDBAB3' },
};

export const accentLabel = (accent, mode) => (mode === 'light' && accent.lightLabel) || accent.label;

const litDots = (mark) => mark.dots.filter((d) => d.tone !== 'faint').length;

export const smallSizeNote = (v) =>
  `Kleine Größe (vergrößert): Haken aus ${litDots(v.small)} statt ${litDots(v.large)} Punkten.`;

// Draws one dot per [x, y] point; the last `accent` points use the accent color.
const trail = (points, radius, accent) =>
  points.map(([x, y], i) => ({
    x,
    y,
    r: Array.isArray(radius) ? radius[i] : radius,
    tone: i >= points.length - accent ? 'accent' : 'dot',
  }));

// Square dot grid; `lit` lists [column, row] cells of the check, the last `accent` columns are accented.
const grid = (edge, lit, { start, pitch, r, faintR, accentFrom }) => {
  const on = new Set(lit.map(([c, row]) => `${c},${row}`));
  const dots = [];
  for (let row = 0; row < edge; row++) {
    for (let c = 0; c < edge; c++) {
      const isOn = on.has(`${c},${row}`);
      dots.push({
        x: start + c * pitch,
        y: start + row * pitch,
        r: isOn ? r : faintR,
        tone: isOn ? (c >= accentFrom ? 'accent' : 'dot') : 'faint',
      });
    }
  }
  return dots;
};

// Cells of a two-dot-thick check; `tops` holds the upper row of each column.
const thick = (tops) => tops.flatMap((top, c) => [[c, top], [c, top + 1]]);

export const VARIANTS = [
  {
    id: 'a',
    name: 'Haken aus Punkten',
    note: 'Nur der Haken, 8 Punkte. Ruhig und klar.',
    large: {
      resolution: 8,
      dots: trail([[20, 54.5], [28.5, 63], [37, 71], [45.5, 63], [54, 54.5], [62.5, 45.5], [71, 37], [80, 28.5]], 3.7, 3),
    },
    small: { resolution: 5, dots: trail([[2, 8], [5, 11], [8, 8], [11, 5], [14, 2]], 1.45, 2) },
  },
  {
    id: 'b',
    name: 'Punktraster mit Haken',
    note: 'Feines Raster 10 × 10, der Haken leuchtet.',
    large: {
      resolution: 10,
      dots: grid(10, [[0, 5], [1, 6], [2, 7], [3, 8], [4, 7], [5, 6], [6, 5], [7, 4], [8, 3], [9, 2]], {
        start: 17.6, pitch: 7.2, r: 2.5, faintR: 1.3, accentFrom: 7,
      }),
    },
    small: {
      resolution: 5,
      dots: grid(5, [[0, 2], [1, 3], [2, 2], [3, 1], [4, 0]], { start: 2, pitch: 3, r: 1.4, faintR: 0.6, accentFrom: 3 }),
    },
  },
  {
    id: 'c',
    name: 'Wachsender Haken',
    note: '7 Punkte, sie werden zur Spitze hin größer.',
    large: {
      resolution: 7,
      dots: trail(
        [[18, 53], [26, 61.5], [35, 70.5], [45, 61], [56, 50.5], [68, 39], [81, 27]],
        [3, 3.5, 4.1, 4.8, 5.6, 6.5, 7.5],
        2,
      ),
    },
    small: { resolution: 4, dots: trail([[2, 8.5], [5, 11.5], [8.6, 8], [12.7, 4]], [1.2, 1.5, 2, 2.7], 1) },
  },
  {
    id: 'd',
    name: 'Kräftiger Punkt-Haken',
    note: 'Zwei Punkte dick, wie eine Punktanzeige. Auch klein sehr deutlich.',
    large: {
      resolution: 8,
      dots: thick([4, 5, 6, 5, 4, 3, 2, 1]).map(([c, row]) => ({
        x: 18.5 + c * 9, y: 14 + row * 9, r: 3.9, tone: c >= 5 ? 'accent' : 'dot',
      })),
    },
    small: {
      resolution: 5,
      dots: thick([2, 3, 2, 1, 0]).map(([c, row]) => ({
        x: 2 + c * 3, y: 2 + row * 3, r: 1.5, tone: c >= 3 ? 'accent' : 'dot',
      })),
    },
  },
];

// Follow-up after the first choice: draft B with a second row of dots under the check.
export const B2 = {
  id: 'b2',
  name: 'B mit zweiter Punktreihe',
  note: 'Gleiches Raster wie B, der Haken ist zwei Punkte dick.',
  large: {
    resolution: 10,
    dots: grid(10, thick([5, 6, 7, 8, 7, 6, 5, 4, 3, 2]), {
      start: 17.6, pitch: 7.2, r: 2.7, faintR: 1.3, accentFrom: 7,
    }),
  },
  small: {
    resolution: 5,
    dots: grid(5, thick([2, 3, 2, 1, 0]), { start: 2, pitch: 3, r: 1.45, faintR: 0.6, accentFrom: 3 }),
  },
};

// The icon as SVG elements in a `box` x `box` coordinate system, rounded like an app icon.
export function iconBody(mark, box, mode, accent = ACCENTS[0]) {
  const theme = THEMES[mode];
  const fill = { dot: theme.dot, faint: theme.faint, accent: accent[mode] };
  const dots = mark.dots
    .map(({ x, y, r, tone }) => `<circle cx="${+x.toFixed(2)}" cy="${+y.toFixed(2)}" r="${r}" fill="${fill[tone]}"/>`)
    .join('');
  return `<rect width="${box}" height="${box}" rx="${box * 0.225}" fill="${theme.background}"/>${dots}`;
}
