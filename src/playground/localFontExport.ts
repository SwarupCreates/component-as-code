import { fontAssetId, fontFormat, localFontAlias, maxFontBytes, type FontFormat } from './localFontBytes';
import type { NativeTextFont } from './types';

export type LocalFontDependency = {
  id: string; family: string; alias: string; fileName: string; format: FontFormat;
  style: 'normal' | 'italic'; weight: string;
};
export type LocalFontPayload = { font: LocalFontDependency; bytes: ArrayBuffer };

export function localFontDependency(font: NativeTextFont): LocalFontDependency | undefined {
  const asset = font.localAsset;
  if (!asset || !/^[a-f0-9]{32}$/.test(asset.id)) return;
  const axis = font.metadata?.axes.find(axis => axis.tag === 'wght');
  const weight = axis && axis.min >= 1 && axis.max <= 1000 ? axis.min + ' ' + axis.max : String(font.weight);
  return { ...asset, family: font.family, alias: localFontAlias(asset.id),
    fileName: 'cac-' + asset.id + '.' + asset.format, style: font.style, weight };
}

export function validLocalFontPayload(payload: LocalFontPayload) {
  const { font, bytes } = payload ?? {};
  if (!font || !(bytes instanceof ArrayBuffer) || bytes.byteLength > maxFontBytes || !/^[a-f0-9]{32}$/.test(font.id) ||
    (font.style !== 'normal' && font.style !== 'italic') || !/^\d{1,4}(?:\.\d+)?(?: \d{1,4}(?:\.\d+)?)?$/.test(font.weight)) return false;
  return font.alias === localFontAlias(font.id) && font.fileName === 'cac-' + font.id + '.' + font.format &&
    fontFormat(bytes) === font.format && fontAssetId(bytes) === font.id;
}

export function localFontCss(font: LocalFontDependency) {
  return '@font-face{font-family:' + JSON.stringify(font.alias) + ';src:url("./' +
    font.fileName + '");font-style:' + font.style + ';font-weight:' + font.weight + ';font-display:swap;}';
}
