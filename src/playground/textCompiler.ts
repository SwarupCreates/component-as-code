import { exportFace, loadAuthoredFace, verifiedFaceAxes } from './authoredFontFace';
import { googleFontStylesheetUrl, nativeFontFamily, nativeTextFontCss } from './googleFonts';
import { animatedTextLayout, nativeTextPaintStyle, nativeTypographyCss, resolveTextFill } from './nativeTextModel';
import { nativeRangeCss } from './NativeTextSpans';
import { flattenVisibleInTreeOrder } from './hierarchy';
import { hasStateText, resolveStateText, stateTextTracks } from './stateTypography';
import { resolveLayerProps, type ComponentProject, type NativeTextFont, type NativeTextLayer } from './types';

function motionFonts(project: ComponentProject) {
  const fonts = new Map<string, NativeTextFont>();
  for (const layer of flattenVisibleInTreeOrder(project.layers)) {
    if (layer.kind !== 'text' || !hasStateText(layer, project.states)) continue;
    for (const state of project.states) {
      const props = state.layers[layer.id];
      for (const font of [layer.font, props?.textFont, ...(layer.runs ?? []).map(r=>r.style.font),
        ...(props?.textRuns ?? []).map(r=>r.style.font)]) {
        if (font) fonts.set(JSON.stringify([font.family,font.style,font.localAsset?.id]), font);
      }
    }
  }
  return [...fonts.values()];
}

export async function prepareMotionFonts(project: ComponentProject) {
  await Promise.all(motionFonts(project).map(loadAuthoredFace));
}

export function motionFontSignature(project: ComponentProject) {
  return JSON.stringify(motionFonts(project).map(font => {
    const axes = exportFace(font);
    return axes === undefined ? 'pending' : axes;
  }));
}

// A saved catalog snapshot can predate axes edited on the loaded binary.
// Request one shared range per face, including axes used only by a variant run.
export function motionStylesheets(fonts: NativeTextFont[], variants: NativeTextLayer[]) {
  const requested = new Map<string, Set<string>>();
  const key = (font: NativeTextFont) => font.family + ':' + font.style;
  function include(font?: NativeTextFont, axes = font?.axes) {
    if (!font || font.localAsset) return;
    const tags = requested.get(key(font)) ?? new Set(['wght']);
    for (const tag of Object.keys(axes ?? {})) tags.add(tag);
    requested.set(key(font), tags);
  }
  for (const layer of variants) {
    include(layer.font);
    for (const { style } of layer.runs ?? []) {
      include(style.font);
      include(style.font ?? layer.font, style.axes);
    }
  }
  return [...new Set(fonts.filter(font => !font.localAsset).map(font => {
    const tags = requested.get(key(font));
    const family = nativeFontFamily(font);
    const extra = tags && family && verifiedFaceAxes(font)?.filter(axis =>
      tags.has(axis.tag) && !family.axes.some(a => a.tag === axis.tag));
    if (!extra?.length || !family) return googleFontStylesheetUrl(font);
    return googleFontStylesheetUrl({ ...font, metadata: {
      variants: family.variants, scripts: family.scripts, axes: [...family.axes, ...extra],
    } });
  }))];
}

// Resolve inheritance at compile time. Only the selected state and the shared
// layer timing are needed at runtime. Never serialize editor font aliases/paths.
export function compileTextFrames(project: ComponentProject, layer: NativeTextLayer) {
  const warnings = new Set<string>();
  const identities = new Map<string,string>();
  function face(font: NativeTextFont | undefined, text: string, id: string) {
    const axes = font && exportFace(font);
    const variable = axes && Object.keys(axes).length;
    const unsupported = Object.keys(font?.axes ?? {}).filter(tag=>!axes || !Object.hasOwn(axes,tag));
    if (unsupported.length) warnings.add('Unverified font axes switch discretely: '+unsupported.join(', ')+'.');
    if (font?.localAsset && !axes) warnings.add('Local font unavailable. Restore the licensed file before exporting variable motion.');
    const key = JSON.stringify([font?.family,font?.style,font?.localAsset?.id,
      !variable && font?.weight, unsupported.map(tag=>[tag,font?.axes?.[tag]])]);
    if (identities.has(id) && identities.get(id)!==key) {
      warnings.add('Different families, static weights, styles or incompatible axes switch discretely.');
    }
    identities.set(id,key);
    if (axes && Object.entries(axes).some(([tag,value]) => font?.axes?.[tag] !== undefined && font.axes[tag] !== value)) {
      warnings.add('Some axis values exceed the loaded font range. Rendering uses its limits. Project values are unchanged.');
    }
    const selected = font && variable ? { ...font, axes: { ...axes,
      ...Object.fromEntries(unsupported.map(tag=>[tag,font.axes![tag]])) } } : font;
    return { key, css: nativeTextFontCss(selected,text) };
  }

  const states = project.states.map((state,i)=>{
    const resolved = resolveStateText(layer,project.states,i);
    const paint = resolveTextFill(resolveLayerProps(project.states,i,layer.id));
    const tracks = stateTextTracks(layer,resolved,project.states,paint) ?? [];
    if (!resolved.font && state.layers[layer.id]?.textAxes) {
      warnings.add('State axes without a font stay in the project. Assign a variable face to render them.');
    }
    const root = face(resolved.font,layer.text,'');
    const style = { ...nativeTypographyCss(resolved.typography), ...animatedTextLayout(resolved.typography),
      ...nativeTextPaintStyle(paint), ...root.css, ...(tracks.length ? {textDecorationLine:undefined} : {}) };
    const runs = tracks.map(run=>{
      if (run.style.axes && !run.style.font) {
        warnings.add('A range has no resolved face for its axes. Check its font before exporting.');
      }
      const item = face(run.style.font,layer.text.slice(run.start,run.end),run.id);
      return { key:run.id+':'+item.key, style:{...nativeRangeCss(run.style,resolved.typography),...item.css} };
    });
    return { id:state.id, resolved, tracks, frame:{ key:root.key, style, runs } };
  });
  return { states, warnings:[...warnings] };
}
