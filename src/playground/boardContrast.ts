import { contrastRatioHex, hexToRgb, rgbToHex } from '../personalization/colorMath';
import select from './cursors/select.svg?raw';
import pan from './cursors/pan.svg?raw';
import panning from './cursors/panning.svg?raw';
import pen from './cursors/pen.svg?raw';
import penClose from './cursors/pen-close.svg?raw';
import penAdd from './cursors/pen-add.svg?raw';
import penRemove from './cursors/pen-remove.svg?raw';

const cursors = {
  select: [select, '6 2', 'default'],
  pan: [pan, '12 13', 'grab'],
  panning: [panning, '12 13', 'grabbing'],
  pen: [pen, '5 19', 'crosshair'],
  'pen-close': [penClose, '5 19', 'crosshair'],
  'pen-add': [penAdd, '5 19', 'crosshair'],
  'pen-remove': [penRemove, '5 19', 'crosshair'],
  text: ['<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M8 3h8m-4 0v18m-4 0h8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M8 3h8m-4 0v18m-4 0h8" fill="none" stroke="#202124" stroke-width="2" stroke-linecap="round"/></svg>', '12 12', 'text'],
} as const;

export function resolveBoardContrast(background: string) {
  const dark = '#000000';
  const light = '#ffffff';
  const endpoint = contrastRatioHex(background, dark) >= contrastRatioHex(background, light) ? dark : light;
  const opposite = endpoint === dark ? light : dark;
  const from = hexToRgb(background);
  const target = hexToRgb(endpoint);
  let ink = endpoint;
  for (let ratio = 0.72; ratio < 1; ratio += 0.04) {
    const mix = (value: number, end: number) => value + (end - value) * ratio;
    const candidate = rgbToHex(mix(from.r, target.r), mix(from.g, target.g), mix(from.b, target.b));
    if (contrastRatioHex(background, candidate) >= 4.5) {
      ink = candidate;
      break;
    }
  }
  return { ink, edge: opposite };
}

export function boardCursor(tool: string | undefined, ink: string, edge: string) {
  if (!tool || !Object.hasOwn(cursors, tool)) return undefined;
  const [svg, hotspot, fallback] = cursors[tool as keyof typeof cursors];
  const tinted = svg.replace(/#202124|#fff/g, color => color === '#202124' ? ink : edge);
  return 'url("data:image/svg+xml,' + encodeURIComponent(tinted) + '") ' + hotspot + ', ' + fallback;
}
