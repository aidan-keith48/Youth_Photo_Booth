'use strict';

const LAYOUT_KEY = 'tpc-youth-formal-2026.frame-layout';
const LAYOUT_VERSION = 1;
const LAYOUT_PAPERS = ['original', 'white'];
const LAYOUT_LIMITS = {
  scale: [10, 300], gap: [0, 400], x: [-1200, 1200], y: [-1800, 1800],
  border: [0, 40], photoScale: [10, 300]
};

// Bounding rectangles for the event lettering and year in the original art,
// measured in the 1200 × 1800 print. The safe interiors also protect the trim.
const BRANDING = {
  sparkle: [285, 1540, 630, 155],
  classic: [295, 1458, 610, 155],
  glitter: [310, 1535, 580, 165],
  timeless: [317, 1518, 566, 160],
  deco: [326, 1380, 548, 165]
};

function defaultPhotoLayout() {
  return { scale: 100, x: 0, y: 0 };
}

function defaultLayout() {
  return {
    scale: 100, gap: null, gaps: [null, null], x: 0, y: 0,
    border: null, color: null, visible: true, photos: Array.from({ length: 3 }, defaultPhotoLayout)
  };
}

function frameLayoutKey(index, paper) {
  return THEMES[index].style + '/' + paper;
}

function emptyLayoutSettings() {
  return { version: LAYOUT_VERSION, layouts: {}, editor: { theme: THEMES[0].style, paper: THEMES[0].defaultPaper, photo: 0 } };
}

function layoutNumber(value, key, nullable = false) {
  if (nullable && value === null) return null;
  const [min, max] = LAYOUT_LIMITS[key];
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Invalid layout value for ' + key + '.');
  return value;
}

function validateLayout(value) {
  if (!value || typeof value !== 'object' || typeof value.visible !== 'boolean'
      || (value.color !== null && (typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)))
      || !Array.isArray(value.gaps) || value.gaps.length !== 2
      || !Array.isArray(value.photos) || value.photos.length !== 3) {
    throw new Error('A frame layout is incomplete or invalid.');
  }
  return {
    scale: layoutNumber(value.scale, 'scale'),
    gap: layoutNumber(value.gap, 'gap', true),
    gaps: value.gaps.map(gap => layoutNumber(gap, 'gap', true)),
    x: layoutNumber(value.x, 'x'), y: layoutNumber(value.y, 'y'),
    border: layoutNumber(value.border, 'border', true),
    color: value.color, visible: value.visible,
    photos: value.photos.map(photo => {
      if (!photo || typeof photo !== 'object') throw new Error('An individual photo layout is invalid.');
      return { scale: layoutNumber(photo.scale, 'photoScale'), x: layoutNumber(photo.x, 'x'), y: layoutNumber(photo.y, 'y') };
    })
  };
}

function validateLayoutSettings(value) {
  if (value?.version !== LAYOUT_VERSION) throw new Error('This settings version is unsupported.');
  const { layouts, editor } = value;
  if (!layouts || typeof layouts !== 'object' || Array.isArray(layouts) || !editor
      || !THEMES.some(theme => theme.style === editor.theme) || !LAYOUT_PAPERS.includes(editor.paper)
      || !Number.isInteger(editor.photo) || editor.photo < 0 || editor.photo > 2) {
    throw new Error('The settings file is incomplete or invalid.');
  }
  const knownKeys = THEMES.flatMap((_, index) => LAYOUT_PAPERS.map(paper => frameLayoutKey(index, paper)));
  const settings = emptyLayoutSettings();
  for (const [key, layout] of Object.entries(layouts)) {
    if (!knownKeys.includes(key)) throw new Error('Unknown frame or background in settings.');
    settings.layouts[key] = validateLayout(layout);
  }
  settings.editor = { theme: editor.theme, paper: editor.paper, photo: editor.photo };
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
  const growth = Math.min(1.1, photoWidth / Math.max(...baseline.map(rect => rect.w)),
    photoHeight / baseline.reduce((total, rect) => total + rect.h, 0));
  return baseline.map(({ photo, w, h }) => ({ photo, w: w * growth, h: h * growth }));
}

function measureLayout(theme, slots, layout) {
  const border = layout.visible ? layout.border ?? theme.stroke : 0;
  const gaps = effectiveGaps(theme, layout);
  const sizes = recommendedPhotoSizes(theme, slots).map(({ photo, w, h }, index) => {
    const scale = layout.scale * layout.photos[index].scale / 10000;
    return { photo, w: w * scale, h: h * scale };
  });
  const height = sizes.reduce((total, { h }, index) => total + h + 2 * border + (gaps[index - 1] ?? 0), 0);
  let y = (theme.interior.top + theme.interior.bottom - height) / 2 + layout.y + border;
  const rects = sizes.map(({ photo, w, h }, index) => {
    const offset = layout.photos[index];
    const rect = { photo, x: (WIDTH - w) / 2 + layout.x + offset.x, y: y + offset.y, w, h };
    y += h + 2 * border + (gaps[index] ?? 0);
    return rect;
  });
  return { rects, border, color: layout.color ?? theme.ink };
}

function outerPhotoRect({ x, y, w, h }, border) {
  return { x: x - border, y: y - border, w: w + 2 * border, h: h + 2 * border };
}

function checkLayout(theme, { rects, border }) {
  const epsilon = .00001;
  const overlap = (a, b) => a.x + a.w > b.x + epsilon && b.x + b.w > a.x + epsilon
    && a.y + a.h > b.y + epsilon && b.y + b.h > a.y + epsilon;
  const [x, y, w, h] = BRANDING[theme.style];
  const branding = { x, y, w, h };
  const fallbackBranding = { x: 265, y: 1510, w: 670, h: 185 };
  const photos = rects.map(rect => outerPhotoRect(rect, border));
  const { width, top, bottom } = theme.interior;
  const left = (WIDTH - width) / 2;
  const errors = [];
  const decoration = [];
  photos.forEach((rect, index) => {
    const label = 'Photo ' + (index + 1);
    if (rect.x < -epsilon || rect.y < -epsilon || rect.x + rect.w > WIDTH + epsilon || rect.y + rect.h > HEIGHT + epsilon) {
      errors.push(label + ' extends beyond the print canvas.');
    }
    if (overlap(rect, branding) || overlap(rect, fallbackBranding)) errors.push(label + ' covers protected event branding.');
    photos.slice(0, index).forEach((other, previous) => {
      if (overlap(rect, other)) errors.push('Photos ' + (previous + 1) + ' and ' + (index + 1) + ' overlap, including borders.');
    });
    if (rect.x < left - epsilon || rect.x + rect.w > WIDTH - left + epsilon
        || rect.y < top - epsilon || rect.y + rect.h > bottom + epsilon) {
      decoration.push(label + ' reaches the decorative artwork area.');
    }
  });
  return { errors, decoration };
}

function resolveLayout(index, paper, slots) {
  const theme = THEMES[index];
  const saved = layoutSettings.layouts[frameLayoutKey(index, paper)];
  const measured = measureLayout(theme, slots, saved ?? defaultLayout());
  const incompatible = Boolean(saved && checkLayout(theme, measured).errors.length);
  return { measured: incompatible ? measureLayout(theme, slots, defaultLayout()) : measured, incompatible };
}
