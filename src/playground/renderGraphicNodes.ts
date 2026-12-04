import React from 'react';
import { m, type Transition } from 'motion/react';
import {
  buildSlotLookupMaps,
  isSvgDefTag,
  parseInlineStyleString,
  resolveNodePaintDirectives,
  SVG_SHAPE_TAGS,
  type ResolvedSvgAppearance,
} from './svgPaint';
import { collectReferencedIds, scopedSvgAttribute } from './svgToReact';
import type { SvgEditMode, SvgNode } from './types';
import { artworkPaintAttrs, type ArtworkPaintFrame } from './artworkPaint';
import { artworkShapePaint, artworkShapeTransition } from './NativePaintLayers';

export type LegacyOverrideColors = {
  fill: string;
  stroke: string;
  strokeWidth: number;
};

export type AnimeSvgShapeTarget = {
  el: SVGElement;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  stopColor?: string;
  stopOpacity?: number;
};

export type RenderGraphicNodesOptions = {
  appearance?: ResolvedSvgAppearance;
  modeOverride?: SvgEditMode;
  nodeFilter?: 'all' | 'defs-only' | 'visual-only';
  prefixPath?: string;
  lookups?: ReturnType<typeof buildSlotLookupMaps>;
  inDefinition?: boolean;
  keepDefinitionGroups?: boolean;
  artwork?: { id: string; frame: ArtworkPaintFrame; targets: Map<string, number>; timing?: string };
  animateShapes?: boolean;
  motionTransition?: Transition;
  cssShapeTransition?: string;
  onAnimeTarget?: (target: AnimeSvgShapeTarget) => void;
};

const MOTION_SHAPE_COMPONENTS: Record<string, React.ElementType> = {
  path: m.path,
  rect: m.rect,
  circle: m.circle,
  ellipse: m.ellipse,
  polygon: m.polygon,
  polyline: m.polyline,
  line: m.line,
};

function nodeContainsDefTag(node: SvgNode): boolean {
  if (isSvgDefTag(node.tag)) return true;
  return node.children.some(child => child.tag !== '#text' && nodeContainsDefTag(child));
}

function isLegacyOverride(
  arg: LegacyOverrideColors | RenderGraphicNodesOptions | undefined,
): arg is LegacyOverrideColors {
  return Boolean(arg && 'fill' in arg && 'stroke' in arg && !('appearance' in arg));
}

export function renderGraphicNodes(
  nodes: SvgNode[],
  prefix: string,
  overrideOrOptions?: LegacyOverrideColors | RenderGraphicNodesOptions,
  inheritedFillNone = false,
  referencedIds?: Set<string>,
): React.ReactNode {
  const refs = referencedIds ?? collectReferencedIds(nodes);

  if (isLegacyOverride(overrideOrOptions)) {
    const legacyAppearance: ResolvedSvgAppearance = {
      isImportedSvg: true,
      mode: 'override',
      opacity: 1,
      fillPaint:
        overrideOrOptions.fill === 'none'
          ? { kind: 'none' }
          : { kind: 'solid', color: overrideOrOptions.fill, opacity: 1 },
      strokePaint:
        overrideOrOptions.stroke === 'none'
          ? { kind: 'none' }
          : { kind: 'solid', color: overrideOrOptions.stroke, opacity: 1 },
      fillCss: overrideOrOptions.fill,
      strokeCss: overrideOrOptions.stroke,
      strokeWidthPx: overrideOrOptions.strokeWidth,
      svgStrokeWidth: overrideOrOptions.strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      slots: [],
      slotOverrides: {},
      hasActiveSlotOverrides: false,
      hasMixedModesAcrossStates: false,
    };
    return renderGraphicNodes(
      nodes,
      prefix,
      { appearance: legacyAppearance },
      inheritedFillNone,
      refs,
    );
  }

  const options = overrideOrOptions ?? {};
  const filter = options.nodeFilter ?? 'all';
  const appearance = options.appearance;
  const mode = options.modeOverride ?? appearance?.mode ?? 'preserve';
  const lookups =
    options.lookups ??
    (appearance ? buildSlotLookupMaps(appearance.slots, appearance.slotOverrides) : undefined);

  const rendered: React.ReactNode[] = [];

  nodes.forEach((node, index) => {
    const nodePath = options.prefixPath ? `${options.prefixPath}.${index}` : `${index}`;

    if (node.tag === '#text') {
      if (filter !== 'defs-only' && node.text !== undefined) {
        rendered.push(node.text);
      }
      return;
    }

    const isDef = isSvgDefTag(node.tag);
    const inDefinition = options.inDefinition || isDef;
    if (filter === 'visual-only' && isDef) {
      return;
    }
    if (filter === 'defs-only') {
      if (!isDef && !nodeContainsDefTag(node)) return;
      if (!options.keepDefinitionGroups && !isDef && node.tag.toLowerCase() === 'g') {
        const innerDefs = renderGraphicNodes(
          node.children,
          prefix,
          {
            ...options,
            prefixPath: nodePath,
            lookups,
          },
          inheritedFillNone,
          refs,
        );
        if (innerDefs) rendered.push(React.createElement(React.Fragment, { key: nodePath }, innerDefs));
        return;
      }
    }

    const reactProps: Record<string, unknown> = { key: nodePath };
    const isShape = SVG_SHAPE_TAGS.has(node.tag);

    let directives =
      appearance && lookups && !options.artwork && (!inDefinition || mode === 'preserve')
        ? resolveNodePaintDirectives(node, nodePath, appearance, lookups, mode)
        : null;

    if (!directives) {
      directives = {
        stripAttrKeys: new Set(),
        stripStyleKeys: new Set(),
        applyAttrs: {},
      };
    }

    const artwork = options.artwork;
    const target = artwork?.targets.get(nodePath);
    if (artwork && target !== undefined) {
      directives.stripAttrKeys = new Set(artworkPaintAttrs);
      directives.stripStyleKeys = new Set(artworkPaintAttrs);
      directives.applyAttrs = artworkShapePaint(artwork.id, artwork.frame, target);
    }

    let styleObj: Record<string, string | number> | undefined;
    for (const [k, v] of Object.entries(node.attrs)) {
      if (directives.stripAttrKeys.has(k)) continue;
      if (artwork?.targets.size && k === 'id' && !inDefinition) continue;
      if (options.keepDefinitionGroups && filter === 'defs-only' && !isDef && k === 'id') continue;
      if (k === 'style') {
        const scoped = scopedSvgAttribute(k, v, prefix, refs);
        const parsed = parseInlineStyleString(scoped, directives.stripStyleKeys);
        if (Object.keys(parsed).length > 0) {
          styleObj = parsed;
        }
      } else {
        reactProps[k] = scopedSvgAttribute(k, v, prefix, refs);
      }
    }

    for (const [k, v] of Object.entries(directives.applyAttrs)) {
      reactProps[k] = v;
    }

    const hasOverriddenShapePaint =
      isShape &&
      (mode === 'override' ||
        Object.hasOwn(directives.applyAttrs, 'fill') ||
        Object.hasOwn(directives.applyAttrs, 'stroke'));

    if (options.cssShapeTransition && hasOverriddenShapePaint) {
      styleObj = { ...(styleObj ?? {}), transition: options.cssShapeTransition };
    }
    if (artwork?.timing && target !== undefined) {
      styleObj = { ...styleObj, transition: artworkShapeTransition(artwork.timing) ?? '' };
    }

    if (styleObj && Object.keys(styleObj).length > 0) {
      reactProps.style = styleObj;
    }

    if (options.onAnimeTarget && (hasOverriddenShapePaint || Object.hasOwn(directives.applyAttrs, 'stopColor'))) {
      const applied = directives.applyAttrs;
      reactProps.ref = (el: SVGElement | null) => {
        if (!el) return;
        options.onAnimeTarget?.({
          el,
          ...(typeof applied.fill === 'string' ? { fill: applied.fill } : {}),
          ...(typeof applied.stroke === 'string' ? { stroke: applied.stroke } : {}),
          ...(typeof applied.strokeWidth === 'number' ? { strokeWidth: applied.strokeWidth } : {}),
          ...(typeof applied.stopColor === 'string' ? { stopColor: applied.stopColor } : {}),
          ...(typeof applied.stopOpacity === 'number' ? { stopOpacity: applied.stopOpacity } : {}),
        });
      };
    }

    const nextChildFilter = filter === 'defs-only' && isDef ? 'all' : filter;
    const children = node.children.length
      ? renderGraphicNodes(
          node.children,
          prefix,
          {
            ...options,
            nodeFilter: nextChildFilter,
            prefixPath: nodePath,
            lookups,
            inDefinition,
          },
          inheritedFillNone,
          refs,
        )
      : node.text;

    const MotionComp =
      options.animateShapes && options.motionTransition && hasOverriddenShapePaint
        ? MOTION_SHAPE_COMPONENTS[node.tag]
        : undefined;

    if (MotionComp) {
      const animateValues: Record<string, string | number> = {};
      if (typeof directives.applyAttrs.fill === 'string') {
        animateValues.fill = directives.applyAttrs.fill;
      } else if (typeof reactProps.fill === 'string') {
        animateValues.fill = reactProps.fill;
      }
      if (typeof directives.applyAttrs.stroke === 'string') {
        animateValues.stroke = directives.applyAttrs.stroke;
      } else if (typeof reactProps.stroke === 'string') {
        animateValues.stroke = reactProps.stroke;
      }
      if (typeof directives.applyAttrs.strokeWidth === 'number') {
        animateValues.strokeWidth = directives.applyAttrs.strokeWidth;
      }
      rendered.push(
        React.createElement(
          MotionComp,
          {
            ...reactProps,
            initial: false,
            animate: animateValues,
            transition: options.motionTransition,
          },
          children,
        ),
      );
      return;
    }

    rendered.push(React.createElement(node.tag, reactProps, children));
  });

  return rendered;
}
