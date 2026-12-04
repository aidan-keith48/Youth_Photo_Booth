'use strict';

const LAYOUT_KEY = 'tpc-youth-formal-2026.frame-layout';
const LAYOUT_VERSION = 2;
const LAYOUT_PAPERS = ['original', 'white'];
const LAYOUT_LIMITS = {
  scale: [10, 300], gap: [0, 400], x: [-1200, 1200], y: [-1800, 1800],
  border: [0, 40], photoScale: [10, 300], rotation: [-20, 20], bannerWidth: [460, 920],
  bannerX: [0, 1200], bannerY: [0, 1800]
};
// Creative cells are [center X, center Y, maximum width, maximum height] as
// fractions of the theme's creative area. Each source is fitted independently.
const PRESETS = {
  stack: { name: 'Classic Stack', cells: [[.5,.18,.53,.29],[.5,.5,.53,.29],[.5,.82,.53,.29]] },
  staggered: { name: 'Staggered', cells: [[.33,.19,.60,.37],[.68,.50,.60,.38],[.33,.81,.60,.37]] },
  triangle: { name: 'Triangle', cells: [[.50,.23,.78,.46],[.25,.74,.47,.48],[.75,.74,.47,.48]] },
  'hero-left': { name: 'Hero Left', cells: [[.27,.50,.53,.92],[.77,.25,.43,.46],[.77,.75,.43,.46]] },
  'hero-right': { name: 'Hero Right', cells: [[.73,.50,.53,.92],[.23,.25,.43,.46],[.23,.75,.43,.46]] },
  collage: { name: 'Creative Collage', cells: [[.33,.25,.61,.48],[.66,.49,.62,.49],[.38,.75,.64,.48]] }
};
const PRESET_IDS = Object.keys(PRESETS);
const CREATIVE_AREAS = {
  sparkle: [936, 290, 1510], classic: [948, 287, 1510],
  glitter: [910, 256, 1530], timeless: [920, 350, 1570], deco: [795, 445, 1480]
};

function defaultPhotoLayout(index = 0) {
  return { scale: 100, x: 0, y: 0, rotation: 0, border: null, color: null, visible: null, layer: index };
}

function defaultBanner(preset) {
  return { placement: preset === 'stack' ? 'original' : 'top-center', x: 600, y: 220, width: null };
}

function defaultLayout(preset = 'stack') {
  return {
    scale: 100, gap: null, gaps: [null, null], x: 0, y: 0, alignX: 'center', alignY: 'center',
    border: null, color: null, visible: true, foreground: false, legacy: false,
    photos: Array.from({ length: 3 }, (_, index) => defaultPhotoLayout(index)), banner: defaultBanner(preset)
  };
}

function frameLayoutKey(index, paper, preset = 'stack') {
  return THEMES[index].style + '/' + paper + '/' + preset;
}

function emptyLayoutSettings() {
  return {
    version: LAYOUT_VERSION, layouts: {},
    editor: { theme: THEMES[0].style, paper: THEMES[0].defaultPaper, preset: 'stack', photo: 0 },
    guest: { enabled: [...PRESET_IDS], default: 'stack' }
  };
}

function layoutNumber(value, key, nullable = false) {
  if (nullable && value === null) return null;
  const [min, max] = LAYOUT_LIMITS[key];
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Invalid layout value for ' + key + '.');
  return value;
}

function layoutColor(value) {
  if (value !== null && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) throw new Error('Invalid border colour.');
  return value;
}

function validateLayout(value) {
  if (!value || typeof value !== 'object' || typeof value.visible !== 'boolean'
      || typeof value.foreground !== 'boolean' || typeof value.legacy !== 'boolean'
      || !['left','center','right'].includes(value.alignX) || !['top','center','bottom'].includes(value.alignY)
      || !Array.isArray(value.gaps) || value.gaps.length !== 2
      || !Array.isArray(value.photos) || value.photos.length !== 3) {
    throw new Error('A frame layout is incomplete or invalid.');
  }
  const layers = value.photos.map(photo => photo?.layer).sort();
  if (!layers.every((layer, index) => layer === index)) throw new Error('The photo layer order is invalid.');
  const banner = value.banner;
  if (!banner || !Object.hasOwn(BANNER_PLACEMENTS, banner.placement)) throw new Error('Invalid banner placement.');
  return {
    scale: layoutNumber(value.scale, 'scale'), gap: layoutNumber(value.gap, 'gap', true),
    gaps: value.gaps.map(gap => layoutNumber(gap, 'gap', true)),
    x: layoutNumber(value.x, 'x'), y: layoutNumber(value.y, 'y'), alignX: value.alignX, alignY: value.alignY,
    border: layoutNumber(value.border, 'border', true), color: layoutColor(value.color), visible: value.visible,
    foreground: value.foreground, legacy: value.legacy,
    photos: value.photos.map(photo => {
      if (photo.visible !== null && typeof photo.visible !== 'boolean') throw new Error('Invalid photo border visibility.');
      return {
        scale: layoutNumber(photo.scale, 'photoScale'), x: layoutNumber(photo.x, 'x'), y: layoutNumber(photo.y, 'y'),
        rotation: layoutNumber(photo.rotation, 'rotation'), border: layoutNumber(photo.border, 'border', true),
        color: layoutColor(photo.color), visible: photo.visible, layer: photo.layer
      };
    }),
    banner: {
      placement: banner.placement, width: layoutNumber(banner.width, 'bannerWidth', true),
      x: layoutNumber(banner.x, 'bannerX'), y: layoutNumber(banner.y, 'bannerY')
    }
  };
}

function validateLayoutSettings(value) {
  const migrate = value?.version === 1;
  if (!migrate && value?.version !== LAYOUT_VERSION) throw new Error('This settings version is unsupported.');
  const { layouts, editor } = value;
  if (!layouts || typeof layouts !== 'object' || Array.isArray(layouts) || !editor
      || !THEMES.some(theme => theme.style === editor.theme) || !LAYOUT_PAPERS.includes(editor.paper)
      || !Number.isInteger(editor.photo) || editor.photo < 0 || editor.photo > 2
      || (!migrate && !PRESET_IDS.includes(editor.preset))) throw new Error('The settings file is incomplete or invalid.');
  const known = THEMES.flatMap((_, index) => LAYOUT_PAPERS.flatMap(paper =>
    PRESET_IDS.map(preset => frameLayoutKey(index, paper, preset))));
  const settings = emptyLayoutSettings();
  for (const [key, layout] of Object.entries(layouts)) {
    const destination = migrate ? key + '/stack' : key;
    if (!known.includes(destination)) throw new Error('Unknown frame, background or layout in settings.');
    const converted = migrate && layout && Array.isArray(layout.photos) ? {
      ...defaultLayout(), ...layout, legacy: true,
      photos: layout.photos.map((photo, index) => {
        if (!photo || typeof photo !== 'object') throw new Error('Invalid legacy photo settings.');
        return { ...defaultPhotoLayout(index), ...photo };
      })
    } : layout;
    settings.layouts[destination] = validateLayout(converted);
  }
  settings.editor = { theme: editor.theme, paper: editor.paper, photo: editor.photo, preset: migrate ? 'stack' : editor.preset };
  if (!migrate) {
    const { guest } = value;
    if (!guest || !Array.isArray(guest.enabled) || !guest.enabled.length
        || new Set(guest.enabled).size !== guest.enabled.length || guest.enabled.some(id => !PRESET_IDS.includes(id))
        || !guest.enabled.includes(guest.default)) throw new Error('Choose at least one guest layout and an enabled default.');
    settings.guest = { enabled: [...guest.enabled], default: guest.default };
  }
  return settings;
}

function loadLayoutSettings() {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    return { settings: saved ? validateLayoutSettings(JSON.parse(saved)) : emptyLayoutSettings(), error: '' };
  } catch {
    return { settings: emptyLayoutSettings(), error: 'Saved layouts could not be loaded. The recommended layouts are active.' };
  }
}

function effectiveGaps(theme, layout) {
  return layout.gaps.map(gap => gap ?? layout.gap ?? Math.max(0, theme.interior.gap - 4));
}

function recommendedPhotoSizes(theme, slots) {
  const baseline = layoutPhotos(theme, slots);
  if (!baseline.length) return baseline;
  const { width, top, bottom, gap } = theme.interior;
  const photoWidth = width - 2 * theme.stroke;
  const photoHeight = bottom - top - 2 * theme.stroke * baseline.length
    - Math.max(0, gap - 4) * (baseline.length - 1);
  const growth = Math.min(1.10, photoWidth / Math.max(...baseline.map(rect => rect.w)),
    photoHeight / baseline.reduce((total, rect) => total + rect.h, 0));
  return baseline.map(({ photo, w, h }) => ({ photo, w: w * growth, h: h * growth }));
}

function photoStyle(theme, layout, individual) {
  return {
    border: (individual.visible ?? layout.visible) ? individual.border ?? layout.border ?? theme.stroke : 0,
    color: individual.color ?? layout.color ?? theme.ink, rotation: individual.rotation, layer: individual.layer
  };
}

function stackRects(theme, slots, layout) {
  const sizes = recommendedPhotoSizes(theme, slots).map((size, index) => {
    const individual = layout.photos[index];
    const style = photoStyle(theme, layout, individual);
    const scale = layout.scale * (layout.legacy ? individual.scale : 100) / 10000;
    return { ...size, ...style, w: size.w * scale, h: size.h * scale, index };
  });
  const gaps = effectiveGaps(theme, layout);
  const total = sizes.reduce((sum, item, i) => sum + item.h + 2 * item.border + (gaps[i - 1] ?? 0), 0);
  let y = (theme.interior.top + theme.interior.bottom - total) / 2;
  return sizes.map(rect => {
    const individual = layout.photos[rect.index];
    const centerY = y + rect.border + rect.h / 2;
    y += rect.h + 2 * rect.border + (gaps[rect.index] ?? 0);
    const factor = layout.legacy ? 1 : individual.scale / 100;
    const w = rect.w * factor, h = rect.h * factor;
    return { ...rect, w, h, x: (WIDTH - w) / 2 + individual.x, y: centerY - h / 2 + individual.y };
  });
}

function creativeRects(theme, slots, layout, preset) {
  const [width, top, bottom] = CREATIVE_AREAS[theme.style];
  const height = bottom - top;
  const centerY = (top + bottom) / 2;
  const scale = layout.scale / 100;
  const spacing = 1 + ((layout.gap ?? theme.interior.gap) - theme.interior.gap) / 220;
  return PRESETS[preset].cells.flatMap(([cx, cy, maxWidth, maxHeight], index) => {
    const photo = slots[index]?.photo;
    if (!photo) return [];
    const individual = layout.photos[index];
    const style = photoStyle(theme, layout, individual);
    const size = fitPhoto(photo, width * maxWidth - 2 * theme.stroke, height * maxHeight - 2 * theme.stroke);
    const factor = scale * individual.scale / 100;
    const w = size.w * factor, h = size.h * factor;
    return [{
      photo, ...style, index, w, h,
      x: WIDTH / 2 + (cx - .5) * width * spacing * scale - w / 2 + individual.x,
      y: centerY + (cy - .5) * height * spacing * scale - h / 2 + individual.y
    }];
  });
}

function measureLayout(theme, slots, layout, preset = 'stack') {
  const rects = preset === 'stack' ? stackRects(theme, slots, layout) : creativeRects(theme, slots, layout, preset);
  const target = preset === 'stack'
    ? [theme.interior.width, theme.interior.top, theme.interior.bottom] : CREATIVE_AREAS[theme.style];
  const bounds = boundsOf(rects.flatMap(rect => rectPolygon(rect, rect.border)));
  const [width, top, bottom] = target;
  const alignX = { left: (WIDTH - width) / 2 - bounds.x, center: 0, right: (WIDTH + width) / 2 - bounds.x - bounds.w };
  const alignY = { top: top - bounds.y, center: 0, bottom: bottom - bounds.y - bounds.h };
  for (const rect of rects) {
    rect.x += layout.x + alignX[layout.alignX];
    rect.y += layout.y + alignY[layout.alignY];
  }
  return { rects, banner: measureBanner(theme, layout.banner), foreground: layout.foreground };
}

function rectPolygon(rect, border = 0) {
  const centerX = rect.x + rect.w / 2, centerY = rect.y + rect.h / 2;
  const w = rect.w / 2 + border, h = rect.h / 2 + border;
  const angle = (rect.rotation ?? 0) * Math.PI / 180;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return [[-w,-h],[w,-h],[w,h],[-w,h]].map(([x, y]) =>
    [centerX + x * cosine - y * sine, centerY + x * sine + y * cosine]);
}

function boundsOf(points) {
  if (!points.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function polygonArea(points) {
  return Math.abs(points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - y * nx;
  }, 0)) / 2;
}

// Clip convex polygons against each other's true rotated edges.
function intersectPolygons(points, clip) {
  for (const [index, [x, y]] of clip.entries()) {
    if (!points.length) break;
    const [nx, ny] = clip[(index + 1) % clip.length];
    const signed = ([px, py]) => (nx - x) * (py - y) - (ny - y) * (px - x);
    const output = [];
    for (const [i, point] of points.entries()) {
      const previous = points[(i + points.length - 1) % points.length];
      const after = signed(point), before = signed(previous);
      if ((after >= 0) !== (before >= 0)) {
        const t = before / (before - after);
        output.push([previous[0] + t * (point[0] - previous[0]), previous[1] + t * (point[1] - previous[1])]);
      }
      if (after >= 0) output.push(point);
    }
    points = output;
  }
  return points;
}

// Inclusion-exclusion gives the union covered by higher layers, including
// photos obscured by multiple layers where no one layer covers the entire image.
function coveredArea(polygon, layers) {
  return layers.reduce((total, layer, index) => {
    const overlap = intersectPolygons(polygon, layer);
    return total + polygonArea(overlap) - coveredArea(overlap, layers.slice(index + 1));
  }, 0);
}

function orderedPhotos({ rects }) {
  return [...rects].sort((a, b) => a.layer - b.layer || a.index - b.index);
}

function checkLayout(theme, measured) {
  const epsilon = .001;
  const errors = [], decoration = [], overlap = [];
  const fits = (rect, left, top, right, bottom) => rect.x >= left - epsilon && rect.y >= top - epsilon
    && rect.x + rect.w <= right + epsilon && rect.y + rect.h <= bottom + epsilon;
  if (!fits(measured.banner, 20, 20, WIDTH - 20, HEIGHT - 20)) errors.push('The event banner extends outside the safe canvas area.');
  const sorted = orderedPhotos(measured);
  const outlines = sorted.map(rect => rectPolygon(rect, rect.border));
  const banner = bannerHitPolygon(theme, measured.banner);
  const { width, top, bottom } = theme.interior;
  sorted.forEach((rect, index) => {
    const label = 'Photo ' + (rect.index + 1);
    const bounds = boundsOf(outlines[index]);
    if (!fits(bounds, 0, 0, WIDTH, HEIGHT)) errors.push(label + ' extends beyond the print canvas, including rotation and border.');
    if (!fits(bounds, (WIDTH - width) / 2, top, (WIDTH + width) / 2, bottom)) decoration.push(label + ' reaches the decorative artwork area.');
    const photo = rectPolygon(rect);
    const fraction = coveredArea(photo, [...outlines.slice(index + 1), banner]) / (rect.w * rect.h);
    if (fraction >= .999) errors.push(label + ' is concealed by higher layers.');
    else if (fraction > .001) overlap.push(label + ' is ' + Math.round(fraction * 100) + '% covered' + (fraction >= .18 ? ' (substantial overlap).' : '.'));
    else if (outlines.slice(index + 1).some(other => polygonArea(intersectPolygons(outlines[index], other)) > .5)) {
      overlap.push(label + ' has overlapping borders.');
    }
    if (polygonArea(intersectPolygons(photo, banner)) > .5) overlap.push('The event banner overlaps ' + label.toLowerCase() + '.');
  });
  return { errors, decoration, overlap };
}

function resolveLayout(index, paper, slots, preset = state.layout) {
  const theme = THEMES[index];
  const saved = layoutSettings.layouts[frameLayoutKey(index, paper, preset)];
  const measured = measureLayout(theme, slots, saved ?? defaultLayout(preset), preset);
  const incompatible = Boolean(saved && checkLayout(theme, measured).errors.length);
  return { measured: incompatible ? measureLayout(theme, slots, defaultLayout(preset), preset) : measured, incompatible };
}
