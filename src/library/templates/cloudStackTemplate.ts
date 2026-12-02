import { createIconDefaults } from '../../playground/defaults';
import { createDefaultTransition } from '../../playground/motionMath';
import { extractSvgPaintSlots } from '../../playground/svgPaint';
import type { ComponentProject, ComponentState, LayerBase, LayerProps, MotionEngine, StateInteraction, SvgGraphic, TransitionConfig } from '../../playground/types';

export const CLOUD_STACK_LIMITATIONS: readonly string[] = [
  'The editable template uses Playground hover, focus and click rules. The reference combines hover, focus and a click latch independently, and also supports Escape reset.',
  'Framer Motion and Anime.js use spring physics. CSS approximates the spring with a sampled curve.',
  'The provider marks and card artwork remain SVG layers with editable transforms and Selection Colors.',
];

const AZURE_PATHS = [
  'M193.649 39.7711C193.487 38.8849 192.778 38.2014 191.888 38.0722L177.29 35.9554L177.357 35.965C178.247 36.0942 178.956 36.7778 179.119 37.6639L186.305 76.9009C186.563 78.3138 185.36 79.5644 183.94 79.3585L183.718 79.3262L198.471 81.4656C199.891 81.6715 201.094 80.4209 200.835 79.0081L193.649 39.7711Z',
  'M184.037 64.5192L186.305 76.9009C186.563 78.3138 185.36 79.5644 183.94 79.3585L183.498 79.295C182.972 79.2187 182.496 78.945 182.163 78.5301L170.746 64.2753C170.201 63.594 170.771 62.5956 171.635 62.7207L184.037 64.5192Z',
  'M177.381 35.969C178.26 36.1069 178.958 36.7861 179.119 37.6639L182.1 53.9416L177.238 63.5337L171.635 62.7207C170.771 62.5956 170.201 63.594 170.746 64.2753L174.491 68.9513L170.907 76.0257C170.499 76.829 169.625 77.2825 168.735 77.1535L158.586 75.6818C157.166 75.4759 156.368 73.9349 157.017 72.6538L175.052 37.0749C175.459 36.2717 176.333 35.8172 177.224 35.9462L177.381 35.969Z',
];

const AWS_PATHS = [
  'M92.928 67.12C91.4134 67.12 90.2027 66.688 89.296 65.824C88.3894 64.96 87.936 63.8027 87.936 62.352C87.936 60.7947 88.4907 59.552 89.6 58.624C90.7094 57.696 92.2027 57.232 94.08 57.232C95.2747 57.232 96.6187 57.4133 98.112 57.776V55.664C98.112 54.512 97.8507 53.7013 97.328 53.232C96.8054 52.7627 95.9147 52.528 94.656 52.528C93.184 52.528 91.744 52.7413 90.336 53.168C89.8454 53.3173 89.536 53.392 89.408 53.392C89.152 53.392 89.024 53.2 89.024 52.816V51.952C89.024 51.6747 89.0667 51.472 89.152 51.344C89.2374 51.216 89.408 51.0987 89.664 50.992C90.3254 50.6933 91.1627 50.4533 92.176 50.272C93.1894 50.0907 94.1974 50 95.2 50C97.2267 50 98.72 50.4213 99.68 51.264C100.64 52.1067 101.12 53.392 101.12 55.12V66.064C101.12 66.4907 100.907 66.704 100.48 66.704H99.104C98.6987 66.704 98.464 66.5013 98.4 66.096L98.24 65.04C97.472 65.7013 96.624 66.2133 95.696 66.576C94.768 66.9387 93.8454 67.12 92.928 67.12ZM93.696 64.72C94.4 64.72 95.136 64.5813 95.904 64.304C96.672 64.0267 97.408 63.6213 98.112 63.088V59.824C96.96 59.5467 95.8294 59.408 94.72 59.408C92.3094 59.408 91.104 60.336 91.104 62.192C91.104 63.0027 91.328 63.6267 91.776 64.064C92.224 64.5013 92.864 64.72 93.696 64.72Z',
  'M109.376 66.704C109.056 66.704 108.827 66.6453 108.688 66.528C108.549 66.4106 108.416 66.1706 108.288 65.808L103.552 51.664C103.424 51.28 103.36 51.0346 103.36 50.928C103.36 50.6293 103.52 50.48 103.84 50.48H105.664C106.005 50.48 106.245 50.5386 106.384 50.656C106.523 50.7733 106.645 51.0133 106.752 51.376L110.24 63.472L113.44 51.376C113.547 51.0133 113.675 50.7733 113.824 50.656C113.973 50.5386 114.208 50.48 114.528 50.48H116C116.32 50.48 116.555 50.5386 116.704 50.656C116.853 50.7733 116.981 51.0133 117.088 51.376L120.32 63.632L123.904 51.376C124.011 51.0133 124.133 50.7733 124.272 50.656C124.411 50.5386 124.651 50.48 124.992 50.48H126.72C127.04 50.48 127.2 50.6293 127.2 50.928C127.2 51.0346 127.136 51.28 127.008 51.664L122.144 65.808C122.016 66.1706 121.883 66.4106 121.744 66.528C121.605 66.6453 121.376 66.704 121.056 66.704H119.488C119.168 66.704 118.933 66.64 118.784 66.512C118.635 66.384 118.507 66.1386 118.4 65.776L115.2 54L112.032 65.776C111.925 66.1386 111.797 66.384 111.648 66.512C111.499 66.64 111.264 66.704 110.944 66.704H109.376Z',
  'M134.304 67.184C132.512 67.184 130.901 66.8853 129.472 66.288C129.216 66.1813 129.04 66.064 128.944 65.936C128.848 65.808 128.8 65.6053 128.8 65.328V64.432C128.8 64.048 128.928 63.856 129.184 63.856C129.333 63.856 129.6 63.92 129.984 64.048C131.392 64.496 132.853 64.72 134.368 64.72C135.413 64.72 136.208 64.5173 136.752 64.112C137.296 63.7067 137.568 63.12 137.568 62.352C137.568 61.84 137.402 61.424 137.072 61.104C136.741 60.784 136.138 60.464 135.264 60.144L132.544 59.12C130.176 58.2453 128.992 56.752 128.992 54.64C128.992 53.2533 129.53 52.1333 130.608 51.28C131.685 50.4267 133.098 50 134.848 50C136.234 50 137.589 50.2453 138.912 50.736C139.168 50.8213 139.349 50.9333 139.456 51.072C139.562 51.2107 139.616 51.4187 139.616 51.696V52.56C139.616 52.944 139.477 53.136 139.2 53.136C139.05 53.136 138.805 53.0827 138.464 52.976C137.333 52.6347 136.181 52.464 135.008 52.464C132.96 52.464 131.936 53.1573 131.936 54.544C131.936 55.0987 132.106 55.536 132.448 55.856C132.789 56.176 133.461 56.528 134.464 56.912L136.96 57.872C138.218 58.3627 139.125 58.944 139.68 59.616C140.234 60.288 140.512 61.1573 140.512 62.224C140.512 63.7387 139.946 64.944 138.816 65.84C137.685 66.736 136.181 67.184 134.304 67.184Z',
  'M140.689 69.7057C138.634 69.7353 136.209 70.2008 134.374 71.5092C133.807 71.9248 133.905 72.4797 134.53 72.4006C136.62 72.1431 141.224 71.5883 142.045 72.658C142.865 73.7076 141.129 78.1269 140.347 80.0895C140.113 80.6826 140.62 80.9221 141.147 80.466C144.582 77.5335 145.481 71.4099 144.778 70.518C144.427 70.0827 142.743 69.6756 140.689 69.7057ZM83.4583 70.7089C83.0007 70.7669 82.7933 71.3268 83.2766 71.7693C91.4263 79.2195 102.214 83.7041 114.187 83.7041C122.73 83.7041 132.666 80.9894 139.504 75.8749C140.626 75.0309 139.65 73.7481 138.506 74.273C130.838 77.5577 122.501 79.1575 114.915 79.1575C103.67 79.1575 92.7977 76.0213 83.9841 70.8419C83.7916 70.7264 83.6109 70.6899 83.4583 70.7089Z',
];

const GCP_PATHS = [
  'M38.0007 70.9447C38.7786 71.1517 39.6013 71.2496 40.3978 71.1204L51.6633 69.2912L53.1184 78.2529L41.8567 80.0815L41.8523 80.0783C38.6561 80.581 35.3834 80.0297 32.5288 78.5073L32.5285 78.5054L32.5328 78.5076L38.0007 70.9447Z',
  'M37.1299 50.968C34.0884 51.4748 31.2807 52.9173 29.0977 55.0946C26.9147 57.2719 25.4652 60.0756 24.9509 63.1152C24.4468 66.1514 24.907 69.2691 26.2669 72.03C27.6269 74.791 29.8183 77.0564 32.5328 78.5076L38.0068 70.9382C36.8168 70.6236 35.7617 69.9299 35.0016 68.962C34.2414 67.994 33.8175 66.8047 33.7941 65.5743C33.7707 64.3438 34.1492 63.1392 34.872 62.1431C35.5949 61.1469 36.6228 60.4134 37.8001 60.0538C38.9761 59.6856 40.2398 59.7079 41.4021 60.1175C42.5644 60.527 43.5628 61.3018 44.248 62.3258L49.7256 54.7772C48.0599 53.2164 46.0566 52.0608 43.8714 51.4002C41.6863 50.7397 39.3815 50.5914 37.1299 50.968Z',
  'M40.6924 38.5911C43.8445 37.0727 47.3296 36.3752 50.8234 36.5623C54.3169 36.7495 57.7066 37.8154 60.678 39.6616L62.0574 40.9059L56.3787 47.1467L55.3885 46.9889C50.1567 44.0158 43.4555 45.6918 40.1572 50.7165C40.1446 50.7356 40.1297 50.7543 40.1161 50.7746C39.1203 50.7383 38.1199 50.8024 37.1299 50.968C34.153 51.4641 31.4011 52.8573 29.2387 54.9577C29.2386 54.9501 29.2368 54.942 29.2377 54.9332C29.6075 51.4626 30.8526 48.1424 32.8562 45.2842C34.8597 42.4261 37.5558 40.1229 40.6924 38.5911Z',
  'M60.6871 39.6704C64.0559 41.7923 66.7309 44.8526 68.3832 48.4746L68.3793 48.4752C71.2626 49.7928 73.6428 52.0071 75.1643 54.7877C76.6858 57.5685 77.2671 60.7673 76.8219 63.9056C76.3652 67.0498 74.9102 69.9647 72.671 72.2193C70.4316 74.4739 67.5265 75.9494 64.3849 76.4279L53.1299 78.2554L51.9772 78.2546L50.5708 69.5926L51.6742 69.2898L62.9308 67.4729C66.0409 66.968 68.1568 64.0497 67.6558 60.9645C67.1538 57.8725 64.2239 55.7776 61.1139 56.2826L60.9326 55.1663C60.6886 53.4689 60.0615 51.8492 59.0981 50.4304C58.139 49.018 56.8716 47.8417 55.3923 46.9896L56.3787 47.1467L62.0574 40.9059L60.6871 39.6704Z',
];

const AZURE_NODES: SvgGraphic['nodes'] = [
  {
    tag: 'defs',
    attrs: {},
    children: [
      {
        tag: 'linearGradient',
        attrs: {
          id: 'cloud-az-g0',
          x1: '160.659',
          y1: '3.99934',
          x2: '196.019',
          y2: '118.99',
          gradientUnits: 'userSpaceOnUse',
        },
        children: [
          { tag: 'stop', attrs: { stopColor: '#3CCBF4' }, children: [] },
          { tag: 'stop', attrs: { offset: '1', stopColor: '#2892DF' }, children: [] },
        ],
      },
      {
        tag: 'linearGradient',
        attrs: {
          id: 'cloud-az-g1',
          x1: '176.927',
          y1: '37.3717',
          x2: '157.552',
          y2: '75.4427',
          gradientUnits: 'userSpaceOnUse',
        },
        children: [
          { tag: 'stop', attrs: { stopColor: '#114A8B' }, children: [] },
          { tag: 'stop', attrs: { offset: '1', stopColor: '#0669BC' }, children: [] },
        ],
      },
    ],
  },
  { tag: 'path', attrs: { d: AZURE_PATHS[0], fill: 'url(#cloud-az-g0)' }, children: [] },
  { tag: 'path', attrs: { d: AZURE_PATHS[1], fill: '#0078D4' }, children: [] },
  { tag: 'path', attrs: { d: AZURE_PATHS[2], fill: 'url(#cloud-az-g1)' }, children: [] },
];

const AZURE_GRAPHIC: SvgGraphic = {
  name: 'Azure icon',
  style: 'outlined',
  filled: true,
  sourceKind: 'svg',
  viewBox: '156.5 35.5 45 46.5',
  rawWidth: 45,
  rawHeight: 46.5,
  preserveColors: true,
  preserveAspectRatio: 'xMidYMid meet',
  paths: AZURE_PATHS,
  nodes: AZURE_NODES,
  paintSlots: extractSvgPaintSlots(AZURE_NODES),
};

const AWS_NODES: SvgGraphic['nodes'] = [
  { tag: 'path', attrs: { d: AWS_PATHS[0], fill: '#434343' }, children: [] },
  { tag: 'path', attrs: { d: AWS_PATHS[1], fill: '#434343' }, children: [] },
  { tag: 'path', attrs: { d: AWS_PATHS[2], fill: '#434343' }, children: [] },
  { tag: 'path', attrs: { d: AWS_PATHS[3], fill: '#FFFFFF' }, children: [] },
];

const AWS_GRAPHIC: SvgGraphic = {
  name: 'AWS icon',
  style: 'outlined',
  filled: true,
  sourceKind: 'svg',
  viewBox: '82.5 49.5 63 34.5',
  rawWidth: 63,
  rawHeight: 34.5,
  preserveColors: true,
  preserveAspectRatio: 'xMidYMid meet',
  paths: AWS_PATHS,
  nodes: AWS_NODES,
  paintSlots: extractSvgPaintSlots(AWS_NODES),
};

const GCP_NODES: SvgGraphic['nodes'] = [
  { tag: 'path', attrs: { d: GCP_PATHS[0], fill: '#34A853' }, children: [] },
  { tag: 'path', attrs: { d: GCP_PATHS[1], fill: '#FBBC05' }, children: [] },
  { tag: 'path', attrs: { d: GCP_PATHS[2], fill: '#EA4335' }, children: [] },
  { tag: 'path', attrs: { d: GCP_PATHS[3], fill: '#4285F4' }, children: [] },
];

const GCP_GRAPHIC: SvgGraphic = {
  name: 'GCP icon',
  style: 'outlined',
  filled: true,
  sourceKind: 'svg',
  viewBox: '24.4 36.4 53 44.5',
  rawWidth: 53,
  rawHeight: 44.5,
  preserveColors: true,
  preserveAspectRatio: 'xMidYMid meet',
  paths: GCP_PATHS,
  nodes: GCP_NODES,
  paintSlots: extractSvgPaintSlots(GCP_NODES),
};

type Frame = 'collapsed' | 'expanded';
type Bounds = readonly [x: number, y: number, width: number, height: number];
type Pose = readonly [x: number, y: number, rotation: number, scale: number];

const PROVIDERS = [
  {
    id: 'azure', name: 'Azure', mark: AZURE_GRAPHIC, delayMs: 100,
    outline: [147, 7.5, 89, 108],
    cover: [131.995743, -0.004395, 99.586517, 115.663651],
    icon: [156.788345, 35.924484, 44.081985, 45.563423],
    coverPath: "M143.347 12.8449C144.536 4.64636 152.146 -1.03607 160.344 0.152827L218.733 8.62003C226.932 9.80893 232.614 17.4189 231.425 25.6174L220.232 102.81C219.043 111.009 211.433 116.691 203.234 115.502L144.845 107.035C136.646 105.846 130.964 98.236 132.153 90.0375L143.347 12.8449Z",
    color: '#b6ddff',
    cardPose: { collapsed: [-40, 1, 11.4, 0.95], expanded: [1, 2, -0.4, 1] },
    iconPose: { collapsed: [14, 0, -7.5, 1.05], expanded: [0, 0, 0, 1] },
  },
  {
    id: 'aws', name: 'AWS', mark: AWS_GRAPHIC, delayMs: 50,
    outline: [73.5, 7.5, 89, 108],
    cover: [70, 13, 89, 108],
    icon: [82.999985, 50, 62.000366, 33.704102],
    coverPath: "M70 28C70 19.7157 76.7157 13 85 13H144C152.284 13 159 19.7157 159 28V106C159 114.284 152.284 121 144 121H85C76.7157 121 70 114.284 70 106V28Z",
    color: '#f59e0b',
    cardPose: { collapsed: [2, -7, 0.4, 0.95], expanded: [8, 0, 0, 1] },
    iconPose: { collapsed: [3, -4, 0.2, 0.95], expanded: [0, 0, 0, 1] },
  },
  {
    id: 'gcp', name: 'GCP', mark: GCP_GRAPHIC, delayMs: 0,
    outline: [0, 7.5, 89, 108],
    cover: [0.208008, 2.208011, 100.743217, 116.452217],
    icon: [24.752087, 36.532547, 52.215519, 43.726715],
    coverPath: "M0.404176 29.0703C-0.923549 20.8931 4.62903 13.1879 12.8062 11.8601L71.0435 2.40418C79.2207 1.07645 86.926 6.62903 88.2537 14.8062L100.755 91.7979C102.083 99.9751 96.5299 107.68 88.3527 109.008L30.1154 118.464C21.9383 119.792 14.233 114.239 12.9053 106.062L0.404176 29.0703Z",
    color: '#ffffff',
    cardPose: { collapsed: [44, 2, -12.5, 0.95], expanded: [5, 1, -2, 1] },
    iconPose: { collapsed: [-6, 2, 7.3, 1], expanded: [0, 0, 0, 1] },
  },
] satisfies {
  id: string; name: string; mark: SvgGraphic; delayMs: number;
  outline: Bounds; cover: Bounds; icon: Bounds; coverPath: string; color: string;
  cardPose: Record<Frame, Pose>; iconPose: Record<Frame, Pose>;
}[];

type Provider = (typeof PROVIDERS)[number];
const SCENES = [
  { id: 'cs-outline', name: 'Collapsed artwork', frame: 'collapsed' },
  { id: 'cs-brand', name: 'Expanded artwork', frame: 'expanded' },
] as const;

function graphic(name: string, bounds: Bounds, nodes: NonNullable<SvgGraphic['nodes']>, paths: string[]): SvgGraphic {
  return {
    name, style: 'outlined', filled: true, sourceKind: 'svg',
    viewBox: bounds.join(' '), rawWidth: bounds[2], rawHeight: bounds[3],
    preserveAspectRatio: 'xMidYMid meet', preserveColors: true, nodes, paths,
    paintSlots: extractSvgPaintSlots(nodes),
  };
}

function providerArtwork(provider: Provider, frame: Frame) {
  if (frame === 'expanded') {
    const nodes = [{ tag: 'path', attrs: { d: provider.coverPath, fill: provider.color }, children: [] }];
    return [
      graphic(provider.name + ' Card', provider.cover, nodes, [provider.coverPath]),
      graphic(provider.name + ' Icon', provider.icon, structuredClone(provider.mark.nodes!), [...provider.mark.paths]),
    ];
  }
  const [x, y, w, h] = provider.outline;
  const outline = { fill: '#131317', stroke: '#5a5d7b', strokeWidth: '1' };
  const rect = { tag: 'rect', attrs: { x: String(x), y: String(y), width: String(w), height: String(h), rx: '15', ...outline }, children: [] };
  const paths = provider.mark.paths.map((d, i) => provider.id === 'azure' && i === 0
    ? d.replace('C193.487 38.8849 192.778 38.2014 191.888 38.0722L177.29', 'L193.487 38.8849C192.778 38.2014 191.888 38.0722 191.002 38.2343L177.29') : d);
  return [
    graphic(provider.name + ' Outline Card', provider.outline, [rect], []),
    graphic(provider.name + ' Outline Icon', provider.icon, paths.map(d => ({ tag: 'path', attrs: { d, ...outline }, children: [] })), paths),
  ];
}

function layerIds(scene: typeof SCENES[number], provider: Provider) {
  const base = scene.frame === 'collapsed' ? 'cs-' + provider.id + '-outline' : 'cs-' + provider.id;
  return { group: base + '-group', card: base + '-card', icon: base + '-icon' };
}

function transitionTo(frame: Frame): TransitionConfig {
  const layerTiming: NonNullable<TransitionConfig['layerTiming']> = {};
  for (const scene of SCENES) {
    const entering = scene.frame === frame;
    layerTiming[scene.id] = { opacity: { easing: 'ease-out', durationMs: entering ? 400 : 100, delayMs: entering ? 100 : 0 } };
    for (const provider of PROVIDERS) {
      layerTiming[layerIds(scene, provider).group] = { delayMs: provider.delayMs };
    }
  }
  return createDefaultTransition({
    animation: 'smart-animate', easing: 'custom-spring',
    spring: { stiffness: 400, damping: 35, mass: 1 }, durationMs: 380, layerTiming,
  });
}

function state(frame: Frame): ComponentState {
  const isBase = frame === 'collapsed';
  const next: Frame = isBase ? 'expanded' : 'collapsed';
  const triggers: StateInteraction['trigger'][] = isBase ? ['while-hovering', 'on-click'] : ['on-click', 'mouse-leave'];
  const layers: Record<string, Partial<LayerProps>> = {};
  for (const scene of SCENES) {
    layers[scene.id] = { width: 236, height: 123, opacity: frame === scene.frame ? 1 : 0 };
    for (const provider of PROVIDERS) {
      const ids = layerIds(scene, provider);
      const [left, top, width, height] = scene.frame === 'collapsed' ? provider.outline : provider.cover;
      const [x, y, rotation, scale] = provider.cardPose[frame];
      const [iconLeft, iconTop, iconWidth, iconHeight] = provider.icon;
      const [iconX, iconY, iconRotation, iconScale] = provider.iconPose[frame];
      const cx = left + width / 2;
      const cy = top + height / 2;
      layers[ids.group] = { width, height, x: cx + x - 118, y: 61.5 - cy - y, rotation, scale };
      layers[ids.card] = { ...createIconDefaults(), width, height, fill: scene.frame === 'collapsed' ? '#131317' : provider.color, svgEditMode: 'preserve' };
      layers[ids.icon] = {
        ...createIconDefaults(), width: iconWidth, height: iconHeight,
        x: iconLeft + iconWidth / 2 - cx + iconX, y: cy - iconTop - iconHeight / 2 - iconY,
        rotation: iconRotation, scale: iconScale,
        ...(scene.frame === 'collapsed'
          ? {
            fill: '#131317', fillPaint: { kind: 'solid' as const, color: '#131317', opacity: 1 },
            stroke: '#5a5d7b', strokePaint: { kind: 'solid' as const, color: '#5a5d7b', opacity: 1 },
            strokeWidth: 1, strokeLinecap: 'butt' as const, strokeLinejoin: 'miter' as const, svgEditMode: 'override' as const,
          }
          : { svgEditMode: 'preserve' as const }),
      };
    }
  }
  return {
    id: 'state-' + frame, name: isBase ? 'Collapsed' : 'Expanded', isBase, root: {}, layers,
    interactions: triggers.map(trigger => ({
      id: 'int-cs-' + frame + '-' + trigger, trigger, action: 'change-to',
      destinationStateId: 'state-' + next, transition: transitionTo(next),
    })),
  };
}

export function createCloudStackProject(engine: MotionEngine = 'framer-motion'): ComponentProject {
  const layers: LayerBase[] = [];
  for (const scene of SCENES) {
    layers.push({ id: scene.id, name: scene.name, kind: 'group', visible: true, childrenIds: PROVIDERS.map(provider => layerIds(scene, provider).group) });
    for (const provider of PROVIDERS) {
      const { group, card, icon } = layerIds(scene, provider);
      const [cover, mark] = providerArtwork(provider, scene.frame);
      layers.push(
        { id: group, name: provider.name + (scene.frame === 'collapsed' ? ' Outline Group' : ' Group'), kind: 'group', visible: true, parentId: scene.id, childrenIds: [card, icon] },
        { id: card, name: cover.name, kind: 'icon', visible: true, parentId: group, graphic: cover },
        { id: icon, name: mark.name, kind: 'icon', visible: true, parentId: group, graphic: mark },
      );
    }
  }
  return { schemaVersion: 2, fileName: 'CloudStack', motionEngine: engine, layers, states: [state('collapsed'), state('expanded')] };
}
