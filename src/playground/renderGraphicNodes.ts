import React from 'react';
import {
  collectReferencedIds,
  parseInlineStyleString,
  resolveNodeFillNone,
  scopedSvgAttribute,
} from './svgToReact';
import type { SvgNode } from './types';

const SHAPE_TAGS = new Set([
  'path',
  'circle',
  'rect',
  'ellipse',
  'polygon',
  'polyline',
  'line',
]);

export function renderGraphicNodes(
  nodes: SvgNode[],
  prefix: string,
  overrideColors?: { fill: string; stroke: string; strokeWidth: number },
  inheritedFillNone = false,
  referencedIds?: Set<string>,
): React.ReactNode {
  const refs = referencedIds ?? collectReferencedIds(nodes);

  return nodes.map((node, index) => {
    if (node.tag === '#text') {
      return node.text ?? null;
    }

    const fillNone = resolveNodeFillNone(node, inheritedFillNone);
    const isShape = SHAPE_TAGS.has(node.tag);
    const reactProps: Record<string, unknown> = { key: index };

    for (const [k, v] of Object.entries(node.attrs)) {
      if (k === 'style') {
        const scoped = scopedSvgAttribute(k, v, prefix, refs);
        const parsed = parseInlineStyleString(
          scoped,
          Boolean(overrideColors && isShape) ? (fillNone ? 'stroke' : 'fill') : false,
        );
        if (Object.keys(parsed).length > 0) {
          reactProps.style = parsed;
        }
      } else {
        reactProps[k] = scopedSvgAttribute(k, v, prefix, refs);
      }
    }

    if (overrideColors && isShape) {
      if (fillNone) {
        reactProps.fill = 'none';
        reactProps.stroke =
          overrideColors.strokeWidth > 0 ? overrideColors.stroke : overrideColors.fill;
        if (overrideColors.strokeWidth > 0) {
          reactProps.strokeWidth = overrideColors.strokeWidth;
        }
      } else {
        reactProps.fill = overrideColors.fill;
        reactProps.stroke = overrideColors.stroke;
        reactProps.strokeWidth = overrideColors.strokeWidth;
      }
    }

    const children = node.children.length
      ? renderGraphicNodes(node.children, prefix, overrideColors, fillNone, refs)
      : node.text;

    return React.createElement(node.tag, reactProps, children);
  });
}
