'use strict';

const loadedLayouts = loadLayoutSettings();
let layoutSettings = loadedLayouts.settings;
let layoutLoadError = loadedLayouts.error;
let admin = null;
let adminPreviewFrame = 0;
const adminMetrics = [];

function adminOptions(select, choices) {
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
}

function roundLayout(value) {
  return Math.round(value * 100000) / 100000;
}

function addAdminMetric(parent, label, limits, step, read, write, fine = false) {
  const group = document.createElement('div');
  const caption = document.createElement('span');
  caption.textContent = label;
  const row = document.createElement('span');
  row.className = 'admin-metric';
  const range = document.createElement('input');
  range.type = 'range';
  range.setAttribute('aria-label', label + ' slider');
  const number = document.createElement('input');
  number.type = 'number';
  number.setAttribute('aria-label', label);
  [range.min, range.max] = [number.min, number.max] = limits;
  range.step = step;
  number.step = 'any';
  range.oninput = () => write(range.valueAsNumber);
  number.oninput = () => {
    if (Number.isFinite(number.valueAsNumber) && number.validity.valid) write(number.valueAsNumber);
  };
  number.onblur = () => { number.value = roundLayout(read()); };
  row.append(range, number);
  group.append(caption, row);
  $(parent).append(group);
  if (fine) {
    const adjust = document.createElement('div');
    adjust.className = 'actions';
    for (const delta of [-1, 1]) {
      const control = button((delta < 0 ? '−' : '+') + '1%', 'Adjust master size by ' + delta + ' percent',
        () => write(clamp(roundLayout(read() + delta), ...limits)));
      adjust.append(control);
    }
    $(parent).append(adjust);
  }
  adminMetrics.push({ range, number, read });
}

const operatorSamples = samplePhotos(true).map(photo => ({ photo }));

function initializeGuestLayouts() {
  const host = $('guest-layouts');
  for (const [preset, { name, cells }] of Object.entries(PRESETS)) {
    const card = button('', name, () => {
      if (printing || output?.sharing) return;
      state.layout = preset;
      syncGuestLayouts();
      requestComposition();
    });
    card.classList.add('layout-card');
    card.dataset.preset = preset;
    const thumb = makeCanvas(46, 66);
    thumb.setAttribute('aria-hidden', 'true');
    const ctx = thumb.getContext('2d');
    ctx.fillStyle = '#19151c';
    ctx.fillRect(0, 0, 46, 66);
    ctx.strokeStyle = '#ba9766';
    ctx.strokeRect(.5, .5, 45, 65);
    for (const [i, [x, y, w, h]] of cells.entries()) {
      const size = fitPhoto({ width: 3, height: 4 }, w * 39, h * 53);
      const left = 3.5 + x * 39 - size.w / 2, top = 7 + y * 53 - size.h / 2;
      ctx.fillStyle = ['#b68c83','#80669a','#746d8d'][i];
      ctx.fillRect(left, top, size.w, size.h);
      ctx.strokeRect(left, top, size.w, size.h);
    }
    const label = document.createElement('span');
    label.textContent = name;
    card.append(thumb, label);
    host.append(card);
  }
  state.layout = layoutSettings.guest.default;
  syncGuestLayouts();
}

function syncGuestLayouts() {
  const { enabled, default: fallback } = layoutSettings.guest;
  if (!enabled.includes(state.layout)) state.layout = fallback;
  for (const card of all('[data-preset]', $('guest-layouts'))) {
    card.hidden = !enabled.includes(card.dataset.preset);
    card.setAttribute('aria-pressed', card.dataset.preset === state.layout);
  }
}

function adminKey() {
  return frameLayoutKey(admin.theme, admin.paper, admin.preset);
}

function savedLayout(key) {
  return layoutSettings.layouts[key] ?? defaultLayout(key.split('/')[2]);
}

function adminLayout() {
  const key = adminKey();
  return admin.drafts.get(key) ?? savedLayout(key);
}

function adminSlots() {
  return state.slots.every(slot => slot.photo) ? state.slots : operatorSamples;
}

function adminMeasurement(layout = adminLayout()) {
  return measureLayout(THEMES[admin.theme], adminSlots(), layout, admin.preset);
}

function adminSet(fields) {
  const key = adminKey();
  const value = { ...adminLayout(), ...fields };
  if (JSON.stringify(value) === JSON.stringify(savedLayout(key))) admin.drafts.delete(key);
  else admin.drafts.set(key, value);
  syncAdminControls();
  scheduleAdminPreview();
}

function editableLayout() {
  const layout = adminLayout();
  if (!layout.legacy) return layout;
  const fixed = { ...layout, legacy: false, alignX: 'center', alignY: 'center' };
  const legacy = adminMeasurement({ ...layout, alignX: 'center', alignY: 'center' });
  const modern = adminMeasurement(fixed);
  const photos = layout.photos.map((photo, i) => ({ ...photo,
    y: photo.y + (legacy.rects[i].y - modern.rects[i].y) }));
  return { ...layout, legacy: false, photos };
}

function setIndividual(fields) {
  const layout = editableLayout();
  const photos = layout.photos.map((photo, index) => index === admin.photo ? { ...photo, ...fields } : photo);
  adminSet({ photos, legacy: false });
}

function adminPerson() {
  return adminLayout().photos[admin.photo];
}

function setBanner(fields) {
  adminSet({ banner: { ...adminLayout().banner, ...fields } });
}

function adminBannerRect() {
  return measureBanner(THEMES[admin.theme], adminLayout().banner);
}

function bannerCenter() {
  const { x, y, w, h } = adminBannerRect();
  return { x: x + w / 2, y: y + h / 2 };
}

function customBanner(fields) {
  setBanner({ ...bannerCenter(), ...fields, placement: 'custom' });
}

function selectAdminLayer(selection, reveal = false) {
  admin.selection = selection;
  if (/^[0-2]$/.test(selection)) {
    admin.photo = Number(selection);
    if (reveal) $('admin-photo-section').open = true;
  }
  if (reveal && selection === 'banner') $('admin-banner-section').open = true;
  syncAdminControls();
  scheduleAdminPreview();
}

function syncAdminControls() {
  const layout = adminLayout();
  const person = adminPerson();
  const measured = adminMeasurement(layout);
  const rect = measured.rects[admin.photo];
  $('admin-selection-control').value = admin.selection;
  $('admin-individual-fields').hidden = !/^[0-2]$/.test(admin.selection);
  $('admin-gap-controls').hidden = admin.preset !== 'stack';
  $('admin-foreground-option').hidden = THEMES[admin.theme].style !== 'timeless' || !art[admin.theme].source;
  $('admin-foreground').checked = layout.foreground;
  $('admin-align-x').value = layout.alignX;
  $('admin-align-y').value = layout.alignY;
  $('admin-border-visible').checked = layout.visible;
  $('admin-color').value = layout.color ?? THEMES[admin.theme].ink;
  $('admin-photo-visible').value = person.visible === null ? 'inherit' : person.visible ? 'show' : 'hide';
  $('admin-photo-color').value = person.color ?? layout.color ?? THEMES[admin.theme].ink;
  $('admin-banner-placement').value = layout.banner.placement;
  for (const { range, number, read } of adminMetrics) {
    const value = roundLayout(read());
    range.value = value;
    if (document.activeElement !== number) number.value = value;
  }
  for (const [id, value] of [['admin-width', rect.w], ['admin-height', rect.h]]) {
    const input = $(id);
    input.disabled = admin.selection === 'banner';
    if (document.activeElement !== input) input.value = value.toFixed(1);
  }
  $('admin-measurements').textContent = 'Photo ' + (admin.photo + 1) + ' · '
    + rect.w.toFixed(0) + ' × ' + rect.h.toFixed(0) + ' px · Layer ' + (person.layer + 1) + ' of 3';
}

function scheduleAdminPreview() {
  if (admin && !adminPreviewFrame) adminPreviewFrame = requestAnimationFrame(paintAdminPreview);
}

function paintAdminOverlay(measured) {
  const ctx = $('admin-overlay').getContext('2d');
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  if ($('admin-clean').checked) return;
  if ($('admin-guides').checked) {
    ctx.strokeStyle = '#d4eee1a0';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.strokeRect(36, 54, WIDTH - 72, HEIGHT - 108);
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, 54);
    ctx.lineTo(WIDTH / 2, HEIGHT - 54);
    ctx.moveTo(36, HEIGHT / 2);
    ctx.lineTo(WIDTH - 36, HEIGHT / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const shapes = admin.selection === 'banner' ? [rectPolygon(measured.banner)]
    : measured.rects.filter(rect => admin.selection === 'all' || rect.index === admin.photo)
      .map(rect => rectPolygon(rect, rect.border + 5));
  ctx.strokeStyle = '#70edcd';
  ctx.lineWidth = 7;
  for (const shape of shapes) {
    ctx.beginPath();
    shape.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.stroke();
  }
}

function paintAdminPreview() {
  adminPreviewFrame = 0;
  if (!admin) return;
  const slots = adminSlots();
  const measured = adminMeasurement();
  drawPrint($('admin-preview').getContext('2d'), admin.theme, admin.paper, slots, false, measured);
  paintAdminOverlay(measured);
  const { errors, decoration, overlap } = checkLayout(THEMES[admin.theme], measured);
  const warning = $('admin-warning');
  const hints = $('admin-show-warnings').checked && !$('admin-clean').checked ? [...overlap, ...decoration] : [];
  const message = [...errors, ...hints].join('\n');
  if (warning.textContent !== message) warning.textContent = message;
  warning.hidden = !message;
  warning.dataset.invalid = Boolean(errors.length);
  for (const id of ['admin-save', 'admin-apply-all', 'admin-copy-frame', 'admin-banner-all']) $(id).disabled = Boolean(errors.length);
  $('admin-source').textContent = (slots === operatorSamples ? 'Portrait sample photos' : 'Current session photos') + ' · 4 × 6 in';
  $('admin-selection').textContent = 'Selected · ' + (admin.selection === 'all' ? 'All photos'
    : admin.selection === 'banner' ? 'Event banner' : 'Photo ' + (admin.photo + 1));
}

function chooseAdminFrame(index, paper, preset = admin.preset) {
  Object.assign(admin, { theme: index, paper, preset });
  $('admin-theme').value = index;
  $('admin-paper').value = paper;
  $('admin-preset').value = preset;
  const entries = THEMES.flatMap((theme, destination) => LAYOUT_PAPERS.map(background => [
    frameLayoutKey(destination, background, preset), theme.name + ' · ' + (background === 'white' ? 'White' : 'Original')
  ]));
  adminOptions($('admin-destination'), entries.filter(([key]) => key !== adminKey()));
  syncAdminControls();
  scheduleAdminPreview();
}

function syncGuestSettings(enabled = layoutSettings.guest.enabled, selected = layoutSettings.guest.default) {
  for (const choice of all('[data-enable-layout]')) choice.checked = enabled.includes(choice.dataset.enableLayout);
  adminOptions($('admin-guest-default'), enabled.map(id => [id, PRESETS[id].name]));
  $('admin-guest-default').value = enabled.includes(selected) ? selected : enabled[0] ?? '';
}

function openAdmin() {
  if (printing || output?.sharing || state.slots.some(slot => slot.busy)
      || (state.screen !== 'welcome' && state.screen !== 'customize') || !confirm('Open operator frame settings?')) return;
  const dialog = $('admin-dialog');
  const { editor } = layoutSettings;
  const guestScreen = state.screen === 'customize';
  const index = guestScreen ? state.theme : THEMES.findIndex(theme => theme.style === editor.theme);
  const paper = guestScreen ? state.paper : editor.paper;
  const preset = guestScreen ? state.layout : editor.preset;
  admin = { theme: index, paper, preset, selection: 'all', photo: editor.photo, drafts: new Map(), drag: null };
  for (const id of ['admin-status', 'admin-manage-status', 'admin-feedback', 'admin-guest-status']) status(id);
  if (layoutLoadError) status('admin-status', layoutLoadError);
  $('admin-json').value = '';
  syncGuestSettings();
  chooseAdminFrame(index, paper, preset);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function closeAdmin() {
  if (admin?.drafts.size && !confirm('Discard unsaved layout changes?')) return;
  $('admin-dialog').close();
}

function centerAdminGroup(axis) {
  const outer = boundsOf(adminMeasurement().rects.flatMap(rect => rectPolygon(rect, rect.border)));
  const size = axis === 'x' ? 'w' : 'h';
  const extent = axis === 'x' ? WIDTH : HEIGHT;
  adminSet({ [axis]: clamp(roundLayout(adminLayout()[axis] + extent / 2 - outer[axis] - outer[size] / 2),
    ...LAYOUT_LIMITS[axis]) });
}

function currentEditor() {
  return { theme: THEMES[admin.theme].style, paper: admin.paper, preset: admin.preset, photo: admin.photo };
}

function storeLayouts(layouts, channel, message, editor = currentEditor(), guest = layoutSettings.guest) {
  const next = { version: LAYOUT_VERSION, layouts, editor, guest };
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    status(channel, 'Settings could not be saved on this device. The previous settings are still active.');
    return false;
  }
  layoutSettings = next;
  layoutLoadError = '';
  status(channel, message);
  syncGuestLayouts();
  if (state.screen === 'customize') requestComposition();
  return true;
}

function validateDestinations(destinations, channel) {
  const errors = [], warnings = [];
  const slots = adminSlots();
  for (const [key, layout] of Object.entries(destinations)) {
    const [style, paper, preset] = key.split('/');
    const theme = THEMES.find(candidate => candidate.style === style);
    const result = checkLayout(theme, measureLayout(theme, slots, layout, preset));
    const label = theme.name + ' · ' + paper + ' · ' + PRESETS[preset].name;
    if (result.errors.length) errors.push(label + ' — ' + result.errors.join(' '));
    if (result.overlap.length || result.decoration.length) warnings.push(label + ' — ' + [...result.overlap, ...result.decoration].join(' '));
  }
  if (errors.length) {
    status(channel, errors.join('\n'));
    return false;
  }
  if (warnings.length && !confirm(warnings.slice(0, 5).join('\n') + (warnings.length > 5 ? '\nAnd ' + (warnings.length - 5) + ' other destinations.' : '')
      + '\n\nSave this intentional overlap or artwork coverage?')) {
    status(channel, 'No settings were changed.');
    return false;
  }
  return true;
}

function saveAdminLayout() {
  const key = adminKey();
  const destinations = { [key]: adminLayout() };
  if (!validateDestinations(destinations, 'admin-status')) return;
  if (storeLayouts({ ...layoutSettings.layouts, ...destinations }, 'admin-status', 'Layout saved on this device.')) admin.drafts.delete(key);
}

function copyAdminLayout(destination, bannerOnly = false) {
  const source = adminKey();
  const layout = adminLayout();
  const targets = destination ? [destination] : THEMES.flatMap((_, index) => LAYOUT_PAPERS.map(paper => frameLayoutKey(index, paper, admin.preset)));
  const copies = Object.fromEntries(targets.map(key => {
    const previous = savedLayout(key);
    if (bannerOnly) return [key, { ...previous, banner: { ...layout.banner, width: previous.banner.width } }];
    if (key === source) return [key, layout];
    return [key, { ...layout, color: previous.color,
      foreground: key.startsWith('timeless/') && previous.foreground,
      photos: layout.photos.map((photo, index) => ({ ...photo, color: previous.photos[index].color })) }];
  }));
  const channel = 'admin-manage-status';
  if (!validateDestinations(copies, channel)) return;
  if (!confirm(bannerOnly ? 'Apply this banner placement to all frames and backgrounds for this preset?'
    : 'Replace the saved layout in the selected destinations?')) return;
  if (storeLayouts({ ...layoutSettings.layouts, ...copies }, channel, bannerOnly ? 'Banner position copied.' : 'Layout copied.')) {
    // When applying banner positions, retain other unsaved edits.
    for (const key of targets) {
      if (bannerOnly && admin.drafts.has(key)) admin.drafts.set(key, { ...admin.drafts.get(key), banner: copies[key].banner });
      else admin.drafts.delete(key);
    }
    syncAdminControls();
    scheduleAdminPreview();
  }
}

function resetAdminLayouts(scope) {
  const key = adminKey();
  const style = THEMES[admin.theme].style + '/';
  const matches = candidate => scope === 'all' || (scope === 'frame' ? candidate.startsWith(style) : candidate === key);
  const description = { all: 'all settings and guest choices', frame: 'every layout for this frame', layout: 'this frame, background and layout' };
  if (!confirm('Reset ' + description[scope] + '?')) return;
  const next = Object.fromEntries(Object.entries(layoutSettings.layouts).filter(([candidate]) => !matches(candidate)));
  const guest = scope === 'all' ? emptyLayoutSettings().guest : layoutSettings.guest;
  if (storeLayouts(next, 'admin-manage-status', 'Built-in settings restored.', currentEditor(), guest)) {
    for (const candidate of admin.drafts.keys()) if (matches(candidate)) admin.drafts.delete(candidate);
    syncGuestSettings();
    syncAdminControls();
    scheduleAdminPreview();
  }
}

function changePhotoLayer(action) {
  const layout = adminLayout();
  const ordered = layout.photos.map((photo, index) => ({ index, layer: photo.layer })).sort((a, b) => a.layer - b.layer);
  const from = ordered.findIndex(item => item.index === admin.photo);
  const targets = { forward: from + 1, backward: from - 1, front: 2, back: 0 };
  const to = clamp(targets[action], 0, 2);
  ordered.splice(to, 0, ordered.splice(from, 1)[0]);
  const photos = layout.photos.map((photo, index) => ({ ...photo, layer: ordered.findIndex(item => item.index === index) }));
  adminSet({ photos });
}

function previewPoint(event) {
  const bounds = $('admin-preview').getBoundingClientRect();
  return [(event.clientX - bounds.left) / bounds.width * WIDTH, (event.clientY - bounds.top) / bounds.height * HEIGHT];
}

function containsPoint(polygon, [x, y]) {
  return polygon.every(([ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });
}

function initializeAdminDrag() {
  const preview = $('admin-preview');
  preview.onpointerdown = event => {
    if (!admin || !event.isPrimary || event.button !== 0 || $('admin-clean').checked) return;
    const [x, y] = previewPoint(event);
    const measured = adminMeasurement();
    const banner = containsPoint(bannerHitPolygon(THEMES[admin.theme], measured.banner), [x, y]);
    const photo = orderedPhotos(measured).reverse().find(rect => containsPoint(rectPolygon(rect, rect.border), [x, y]));
    if (banner) selectAdminLayer('banner');
    else if (photo && admin.selection !== 'all') selectAdminLayer(String(photo.index));
    else if (!photo) return;
    const source = admin.selection === 'banner' ? bannerCenter() : admin.selection === 'all' ? adminLayout() : adminPerson();
    admin.drag = { id: event.pointerId, x, y, startX: source.x, startY: source.y };
    preview.setPointerCapture(event.pointerId);
  };
  preview.onpointermove = event => {
    const drag = admin?.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const [x, y] = previewPoint(event);
    const banner = admin.selection === 'banner';
    const dx = roundLayout(clamp(drag.startX + x - drag.x, ...LAYOUT_LIMITS[banner ? 'bannerX' : 'x']));
    const dy = roundLayout(clamp(drag.startY + y - drag.y, ...LAYOUT_LIMITS[banner ? 'bannerY' : 'y']));
    if (banner) customBanner({ x: dx, y: dy });
    else if (admin.selection === 'all') adminSet({ x: dx, y: dy });
    else setIndividual({ x: dx, y: dy });
  };
  preview.onlostpointercapture = () => { if (admin) admin.drag = null; };
}
function settingsJSON() {
  return JSON.stringify(layoutSettings, null, 2);
}

function exportAdminSettings() {
  const url = URL.createObjectURL(new Blob([settingsJSON()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'TPC-Youth-Formal-2026-frame-layouts.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status('admin-feedback', 'Settings JSON exported.');
}

async function copyAdminSettings() {
  const text = settingsJSON();
  $('admin-json').value = text;
  try {
    await navigator.clipboard.writeText(text);
    status('admin-feedback', 'Settings copied to the clipboard.');
  } catch {
    $('admin-json').select();
    status('admin-feedback', 'Select and copy the settings from the JSON field.');
  }
}

async function pasteAdminSettings() {
  const current = admin;
  let text;
  try { text = await navigator.clipboard.readText(); }
  catch {
    if (admin === current) {
      $('admin-json').focus();
      status('admin-feedback', 'Paste into Settings JSON, then choose Import Settings from Text.');
    }
    return;
  }
  if (admin !== current) return;
  $('admin-json').value = text;
  importAdminSettings(text);
}


function importAdminSettings(text) {
  const channel = 'admin-feedback';
  try {
    if (text.length > 300000) throw new Error('This settings file is too large.');
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { throw new Error('Enter a valid settings JSON document.'); }
    const { layouts, editor, guest } = validateLayoutSettings(parsed);
    // Layouts are aspect-ratio dependent. Validate their schema here and
    // use the same render-time geometry checks as settings loaded from disk.
    if (!confirm('Replace all saved layouts and discard unsaved changes with these imported settings?')) return;
    if (storeLayouts(layouts, channel, 'Settings imported and saved on this device.', editor, guest)) {
      admin.drafts.clear();
      admin.photo = editor.photo;
      admin.selection = 'all';
      syncGuestSettings();
      chooseAdminFrame(THEMES.findIndex(theme => theme.style === editor.theme), editor.paper, editor.preset);
    }
  } catch (error) {
    status(channel, error.message);
  }
}

function applyMeasuredPhotoSize(axis, value) {
  const layout = adminLayout();
  const current = adminMeasurement(layout).rects[admin.photo][axis];
  const individual = admin.selection !== 'all';
  const limits = LAYOUT_LIMITS[individual ? 'photoScale' : 'scale'];
  const factor = roundLayout((individual ? adminPerson().scale : layout.scale) * value / current);
  if (factor < limits[0] || factor > limits[1]) return;
  if (individual) setIndividual({ scale: factor });
  else adminSet({ scale: factor });
}

function initializeLayoutMetrics() {
  addAdminMetric('admin-size-controls', 'Group size (%)', LAYOUT_LIMITS.scale, 1,
    () => adminLayout().scale, scale => adminSet({ scale }), true);
  addAdminMetric('admin-position-controls', 'Photo spacing (px)', LAYOUT_LIMITS.gap, 1,
    () => adminLayout().gap ?? (admin.preset === 'stack' ? effectiveGaps(THEMES[admin.theme], adminLayout())[0] : THEMES[admin.theme].interior.gap),
    gap => adminSet({ gap, gaps: [null, null] }));
  for (const [axis, label] of [['x', 'Horizontal'], ['y', 'Vertical']]) {
    addAdminMetric('admin-position-controls', label + ' group offset (px)', LAYOUT_LIMITS[axis], 1,
      () => adminLayout()[axis], value => adminSet({ [axis]: value }));
    addAdminMetric('admin-photo-controls', label + ' photo offset (px)', LAYOUT_LIMITS[axis], 1,
      () => adminPerson()[axis], value => setIndividual({ [axis]: value }));
  }
  addAdminMetric('admin-photo-controls', 'Selected photo size (%)', LAYOUT_LIMITS.photoScale, 1,
    () => adminPerson().scale, scale => setIndividual({ scale }));
  addAdminMetric('admin-photo-controls', 'Photo rotation (°)', LAYOUT_LIMITS.rotation, 1,
    () => adminPerson().rotation, rotation => setIndividual({ rotation }));
  for (const index of [0, 1]) {
    addAdminMetric('admin-gap-controls', 'Gap ' + (index + 1) + '–' + (index + 2) + ' (px)', LAYOUT_LIMITS.gap, 1,
      () => effectiveGaps(THEMES[admin.theme], adminLayout())[index], value => {
        const gaps = [...adminLayout().gaps];
        gaps[index] = value;
        adminSet({ gaps });
      });
  }
  addAdminMetric('admin-border-controls', 'Group border thickness (px)', LAYOUT_LIMITS.border, 1,
    () => adminLayout().border ?? THEMES[admin.theme].stroke, border => adminSet({ border }));
  addAdminMetric('admin-photo-controls', 'Photo border thickness (px)', LAYOUT_LIMITS.border, 1,
    () => adminPerson().border ?? adminLayout().border ?? THEMES[admin.theme].stroke, border => setIndividual({ border }));
  for (const [id, axis] of [['admin-width', 'w'], ['admin-height', 'h']]) {
    const input = $(id);
    input.oninput = () => {
      if (input.validity.valid && input.valueAsNumber > 0) applyMeasuredPhotoSize(axis, input.valueAsNumber);
    };
    input.onblur = () => {
      if (admin) input.value = adminMeasurement().rects[admin.photo][axis].toFixed(1);
    };
  }
  for (const [axis, label, limit] of [['x', 'Banner horizontal centre (px)', 'bannerX'], ['y', 'Banner vertical centre (px)', 'bannerY']]) {
    addAdminMetric('admin-banner-controls', label, LAYOUT_LIMITS[limit], 1,
      () => bannerCenter()[axis], value => customBanner({ [axis]: value }));
  }
  addAdminMetric('admin-banner-controls', 'Banner width (px)', LAYOUT_LIMITS.bannerWidth, 5,
    () => adminBannerRect().w, width => setBanner({ width }));
  for (const [label, measure, conversion, limits] of [
    ['Banner height (px)', banner => banner.h, (value, banner) => value * banner.w / banner.h, [48, 285]],
    ['Banner scale (%)', banner => banner.w * 100 / banner.native, (value, banner) => value * banner.native / 100, [60, 180]]
  ]) {
    addAdminMetric('admin-banner-controls', label, limits, 1, () => measure(adminBannerRect()),
      value => setBanner({ width: clamp(roundLayout(conversion(value, adminBannerRect())), ...LAYOUT_LIMITS.bannerWidth) }));
  }
}

function initializeGuestSettings() {
  const host = $('admin-enabled-controls');
  for (const [preset, { name }] of Object.entries(PRESETS)) {
    const label = document.createElement('label');
    label.className = 'admin-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.enableLayout = preset;
    input.onchange = () => syncGuestSettings(all('[data-enable-layout]:checked').map(control => control.dataset.enableLayout),
      $('admin-guest-default').value);
    label.append(input, name);
    host.append(label);
  }
  $('admin-save-guest').onclick = () => {
    const enabled = all('[data-enable-layout]:checked').map(input => input.dataset.enableLayout);
    if (!enabled.length) {
      status('admin-guest-status', 'Enable at least one layout.');
      return;
    }
    storeLayouts(layoutSettings.layouts, 'admin-guest-status', 'Guest choices saved.', currentEditor(),
      { enabled, default: $('admin-guest-default').value });
  };
}

function initializeFrameEditor() {
  adminOptions($('admin-theme'), THEMES.map(({ name }, index) => [index, name]));
  adminOptions($('admin-preset'), Object.entries(PRESETS).map(([key, preset]) => [key, preset.name]));
  adminOptions($('admin-selection-control'), [['all', 'All photos'], [0, 'Photo 1'], [1, 'Photo 2'], [2, 'Photo 3'], ['banner', 'Event banner']]);
  adminOptions($('admin-banner-placement'), Object.entries(BANNER_PLACEMENTS));
  initializeLayoutMetrics();
  initializeAdminDrag();
  initializeGuestSettings();
  $('admin-open').onclick = openAdmin;
  $('admin-done').onclick = closeAdmin;
  $('admin-dialog').oncancel = event => { event.preventDefault(); closeAdmin(); };
  $('admin-dialog').onclose = () => {
    admin = null;
    for (const id of ['admin-preview', 'admin-overlay']) $(id).getContext('2d').clearRect(0, 0, WIDTH, HEIGHT);
    $('admin-open').focus();
  };
  $('admin-theme').onchange = () => {
    const index = Number($('admin-theme').value);
    chooseAdminFrame(index, THEMES[index].defaultPaper);
  };
  $('admin-paper').onchange = () => chooseAdminFrame(admin.theme, $('admin-paper').value);
  $('admin-preset').onchange = () => chooseAdminFrame(admin.theme, admin.paper, $('admin-preset').value);
  $('admin-selection-control').onchange = () => selectAdminLayer($('admin-selection-control').value, true);
  $('admin-center-x').onclick = () => centerAdminGroup('x');
  $('admin-center-y').onclick = () => centerAdminGroup('y');
  $('admin-align-x').onchange = () => adminSet({ alignX: $('admin-align-x').value });
  $('admin-align-y').onchange = () => adminSet({ alignY: $('admin-align-y').value });
  $('admin-border-visible').onchange = () => adminSet({ visible: $('admin-border-visible').checked });
  $('admin-color').oninput = () => adminSet({ color: $('admin-color').value });
  $('admin-theme-color').onclick = () => adminSet({ color: null });
  $('admin-photo-visible').onchange = () => {
    const value = $('admin-photo-visible').value;
    setIndividual({ visible: value === 'inherit' ? null : value === 'show' });
  };
  $('admin-photo-color').oninput = () => setIndividual({ color: $('admin-photo-color').value });
  $('admin-photo-border-reset').onclick = () => setIndividual({ visible: null, border: null, color: null });
  $('admin-foreground').onchange = () => adminSet({ foreground: $('admin-foreground').checked });
  all('[data-layer]').forEach(control => { control.onclick = () => changePhotoLayer(control.dataset.layer); });
  $('admin-reset-photo').onclick = () => setIndividual({ ...defaultPhotoLayout(admin.photo), layer: adminPerson().layer });
  $('admin-banner-placement').onchange = () => {
    const { value } = $('admin-banner-placement');
    if (value === 'custom') customBanner({});
    else setBanner({ placement: value });
  };
  $('admin-banner-reset').onclick = () => setBanner({ ...defaultBanner(admin.preset), width: adminLayout().banner.width });
  $('admin-banner-center').onclick = () => customBanner({ x: WIDTH / 2 });
  $('admin-banner-size').onclick = () => setBanner({ width: null });
  for (const id of ['admin-guides', 'admin-clean', 'admin-show-warnings']) $(id).onchange = scheduleAdminPreview;
  $('admin-save').onclick = saveAdminLayout;
  $('admin-cancel').onclick = () => {
    admin.drafts.clear();
    syncAdminControls();
    scheduleAdminPreview();
    status('admin-status', 'Unsaved layout changes discarded.');
  };
  $('admin-apply-all').onclick = () => copyAdminLayout();
  $('admin-copy-frame').onclick = () => copyAdminLayout($('admin-destination').value);
  $('admin-banner-all').onclick = () => copyAdminLayout(null, true);
  $('admin-reset-layout').onclick = () => resetAdminLayouts('layout');
  $('admin-reset-frame').onclick = () => resetAdminLayouts('frame');
  $('admin-reset-all').onclick = () => resetAdminLayouts('all');
  $('admin-export').onclick = exportAdminSettings;
  $('admin-import').onclick = () => $('admin-file').click();
  $('admin-file').onchange = async () => {
    const current = admin;
    const file = $('admin-file').files[0];
    $('admin-file').value = '';
    if (!file) return;
    if (file.size > 300000) {
      status('admin-feedback', 'This settings file is too large.');
      return;
    }
    try {
      const text = await file.text();
      if (admin === current) importAdminSettings(text);
    } catch {
      if (admin === current) status('admin-feedback', 'The settings file could not be read.');
    }
  };
  $('admin-clipboard-copy').onclick = copyAdminSettings;
  $('admin-clipboard-paste').onclick = pasteAdminSettings;
  $('admin-text-import').onclick = () => importAdminSettings($('admin-json').value);
}

initializeFrameEditor();
initialize();
