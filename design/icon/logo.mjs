// The Todolino logo (card AB57FEDE): B2 is the logo, the single-row B replaces it on small or low resolution icons.
// Geometry comes from the drafts the choice was made on; this file only picks and frames it.
import { ACCENTS, B2, THEMES, VARIANTS } from './drafts-2026-12-22/marks.mjs';

/** Icons of at most this many pixels use B. */
export const SMALL_MAX = 64;
export const LARGE_MARK = B2.large; // 100 unit box
export const SMALL_MARK = VARIANTS.find((v) => v.id === 'b').small; // 16 unit box

const accent = ACCENTS[0]; // orange is the start value; a selectable accent comes later
const palettes = {
  light: { ...THEMES.light, accent: accent.light },
  dark: { ...THEMES.dark, accent: accent.dark },
  tinted: { background: '#000000', dot: '#FFFFFF', faint: '#3A3A3A', accent: '#A0A0A0' },
};

/** A raster icon source of `size` pixels. `scale` frames the whole tile or motif, see the callers. */
export function iconSvg(size, { theme = 'light', scale = 1, rounded = false } = {}) {
  const small = size <= SMALL_MAX;
  const mark = small ? SMALL_MARK : LARGE_MARK;
  const box = small ? 16 : 100;
  const colours = palettes[theme];
  const margin = (box * (1 - scale)) / 2;
  const dots = mark.dots
    .map(({ x, y, r, tone }) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colours[tone]}"/>`)
    .join('');
  const tile = (extra) => `<rect width="${box}" height="${box}" fill="${colours.background}"${extra}/>`;
  // Rounded icons (macOS) shrink tile and motif together; square ones keep a full-bleed tile.
  const body = rounded
    ? `<g transform="translate(${margin} ${margin}) scale(${scale})">${tile(` rx="${box * 0.225}"`)}${dots}</g>`
    : `${tile('')}<g transform="translate(${margin} ${margin}) scale(${scale})">${dots}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}">${body}</svg>`;
}

/** Vector logo for the web. With `theme` unset it follows the colour scheme of the page or browser. */
export function logoSvg(mark, box, theme) {
  const rules = (name) =>
    `.tile{fill:${palettes[name].background}}.dot{fill:${palettes[name].dot}}.faint{fill:${palettes[name].faint}}.accent{fill:${palettes[name].accent}}`;
  const style = theme ? rules(theme) : `${rules('light')}@media (prefers-color-scheme:dark){${rules('dark')}}`;
  const dots = mark.dots.map(({ x, y, r, tone }) => `<circle class="${tone}" cx="${+x.toFixed(2)}" cy="${+y.toFixed(2)}" r="${r}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}"><title>Todolino</title><style>${style}</style><rect class="tile" width="${box}" height="${box}" rx="${box * 0.225}"/>${dots}</svg>\n`;
}

