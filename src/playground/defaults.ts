import { createDefaultTransition } from './motionMath';
import type { ComponentProject, LayerProps, SvgGraphic } from './types';

export const DEFAULT_BOARD_BACKGROUND = '#eeede7';

export const BUILTIN_ICONS: Record<string, SvgGraphic> = {
  interests: {
    name: 'interests',
    style: 'outlined',
    filled: false,
    sourceKind: 'symbol',
    viewBox: '0 -960 960 960',
    paths: [
      'm80-520 200-360 200 360H80Zm87 353q-47-47-47-113 0-67 47-113.5T280-440q66 0 113 47t47 113q0 66-47 113t-113 47q-66 0-113-47Zm169.5-56.5Q360-247 360-280t-23.5-56.5Q313-360 280-360t-56.5 23.5Q200-313 200-280t23.5 56.5Q247-200 280-200t56.5-23.5ZM216-600h128l-64-115-64 115Zm304 480v-320h320v320H520Zm80-80h160v-160H600v160Zm80-320q-57-48-95.5-81T523-659q-23-25-33-47t-10-47q0-45 31.5-76t78.5-31q27 0 50.5 12.5T680-813q16-22 39.5-34.5T770-860q47 0 78.5 31t31.5 76q0 25-10 47t-33 47q-23 25-61.5 58T680-520Zm0-105q72-60 96-85t24-41q0-13-7.5-21t-20.5-8q-10 0-19.5 5.5T729-755l-49 47-49-47q-14-14-23.5-19.5T588-780q-13 0-20.5 8t-7.5 21q0 16 24 41t96 85Zm0-78Zm-400 45Zm0 378Zm400 0Z',
    ],
  },
  home: {
    name: 'home',
    style: 'outlined',
    filled: false,
    sourceKind: 'symbol',
    viewBox: '0 -960 960 960',
    paths: [
      'M240-200h120v-240h240v240h120v-360L480-740 240-560v360Zm-80 80v-480l320-240 320 240v480H520v-240h-80v240H160Zm320-350Z',
    ],
  },
  favorite: {
    name: 'favorite',
    style: 'outlined',
    filled: false,
    sourceKind: 'symbol',
    viewBox: '0 -960 960 960',
    paths: [
      'm480-120-58-52q-101-91-167-157T150-447.5Q111-500 95.5-544T80-634q0-94 63-157t157-63q52 0 99 22t81 62q34-40 81-62t99-22q94 0 157 63t63 157q0 46-15.5 90T810-447.5Q771-395 705-329T538-172l-58 52Zm0-108q96-86 158-147.5t98-107q36-45.5 50-81t14-70.5q0-60-40-100t-100-40q-47 0-87 26.5T518-680h-76q-15-41-55-67.5T300-774q-60 0-100 40t-40 100q0 35 14 70.5t50 81q36 45.5 98 107T480-228Zm0-273Z',
    ],
  },
  star: {
    name: 'star',
    style: 'outlined',
    filled: false,
    sourceKind: 'symbol',
    viewBox: '0 -960 960 960',
    paths: [
      'm354-287 126-76 126 77-33-144 111-96-146-13-58-136-58 135-146 13 111 97-33 143ZM233-120l65-281L80-590l288-25 112-265 112 265 288 25-218 189 65 281-247-149-247 149Zm247-350Z',
    ],
  },
  bolt: {
    name: 'bolt',
    style: 'outlined',
    filled: false,
    sourceKind: 'symbol',
    viewBox: '0 -960 960 960',
    paths: [
      'm422-232 207-248H469l29-227-185 267h139l-30 208ZM320-80l40-280H160l360-520h80l-40 320h240L400-80h-80Zm151-390Z',
    ],
  },
};

export function createShapeDefaults(): LayerProps {
  return {
    x: 0,
    y: 0,
    width: 148,
    height: 134,
    rotation: 0,
    scale: 1,
    opacity: 1,
    fill: '#fffaf1',
    fillOpacity: 1,
    fillPaint: { kind: 'solid', color: '#fffaf1', opacity: 1 },
    stroke: '#9c543b',
    strokeOpacity: 1,
    strokePaint: { kind: 'solid', color: '#9c543b', opacity: 1 },
    strokeWidth: 0,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    cornerRadius: 28,
  };
}

export function createIconDefaults(): LayerProps {
  return {
    x: 0,
    y: 0,
    width: 68,
    height: 68,
    rotation: 0,
    scale: 1,
    opacity: 1,
    fill: '#df5936',
    fillOpacity: 1,
    fillPaint: { kind: 'solid', color: '#df5936', opacity: 1 },
    stroke: '#22231e',
    strokeOpacity: 1,
    strokePaint: { kind: 'none' },
    strokeWidth: 0,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    cornerRadius: 0,
    svgEditMode: 'override',
  };
}

export function createInitialProject(): ComponentProject {
  return {
    fileName: 'Untitled',
    motionEngine: 'framer-motion',
    layers: [],
    states: [
      {
        id: 'state-default',
        name: 'Default',
        isBase: true,
        interactions: [],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {},
      },
    ],
  };
}

export function createTiltCardFixture(): ComponentProject {
  return {
    fileName: 'Untitled',
    motionEngine: 'framer-motion',
    layers: [
      {
        id: 'layer-card',
        name: 'Card',
        kind: 'shape',
        visible: true,
      },
      {
        id: 'layer-icon',
        name: 'Icon',
        kind: 'icon',
        visible: true,
        graphic: BUILTIN_ICONS.interests,
      },
    ],
    states: [
      {
        id: 'state-default',
        name: 'Default',
        isBase: true,
        interactions: [
          {
            id: 'int-default-hover',
            trigger: 'while-hovering',
            action: 'change-to',
            destinationStateId: 'state-hover',
            transition: createDefaultTransition({ easing: 'quick' }),
          },
          {
            id: 'int-default-click',
            trigger: 'on-click',
            action: 'change-to',
            destinationStateId: 'state-selected',
            transition: createDefaultTransition({ easing: 'quick' }),
          },
        ],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {
          'layer-card': createShapeDefaults(),
          'layer-icon': createIconDefaults(),
        },
      },
      {
        id: 'state-hover',
        name: 'Hover',
        interactions: [
          {
            id: 'int-hover-click',
            trigger: 'on-click',
            action: 'change-to',
            destinationStateId: 'state-selected',
            transition: createDefaultTransition({ easing: 'quick' }),
          },
        ],
        root: { rotation: 30, scale: 1.05 },
        layers: {},
      },
      {
        id: 'state-selected',
        name: 'Selected',
        interactions: [
          {
            id: 'int-selected-click',
            trigger: 'on-click',
            action: 'change-to',
            destinationStateId: 'state-default',
            transition: createDefaultTransition({ easing: 'quick' }),
          },
        ],
        root: { rotation: 0, scale: 1 },
        layers: {
          'layer-card': { fill: '#abcfab' },
        },
      },
    ],
  };
}
