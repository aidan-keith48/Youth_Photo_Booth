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

function adminKey() {
  return frameLayoutKey(admin.theme, admin.paper);
}

function savedLayout(key) {
  return layoutSettings.layouts[key] ?? defaultLayout();
}

function adminLayout() {
  const key = adminKey();
  return admin.drafts.get(key) ?? savedLayout(key);
}

function adminSlots() {
  return state.slots.every(slot => slot.photo) ? state.slots : heroSlots;
}

function adminSet(fields) {
  const key = adminKey();
  const value = { ...adminLayout(), ...fields };
  if (JSON.stringify(value) === JSON.stringify(savedLayout(key))) admin.drafts.delete(key);
  else admin.drafts.set(key, value);
  syncAdminControls();
  scheduleAdminPreview();
}

function setIndividual(fields) {
  const photos = adminLayout().photos.map((photo, index) => index === admin.photo ? { ...photo, ...fields } : photo);
  adminSet({ photos });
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

function syncAdminControls() {
  const layout = adminLayout();
  $('admin-photo').value = $('admin-individual').value = admin.photo;
  for (const { range, number, read } of adminMetrics) {
    const value = roundLayout(read());
    range.value = value;
    if (document.activeElement !== number) number.value = value;
  }
  $('admin-border-visible').checked = layout.visible;
  $('admin-color').value = layout.color ?? THEMES[admin.theme].ink;
  syncAdminDimensions();
}

function syncAdminDimensions() {
  const { rects, border } = measureLayout(THEMES[admin.theme], adminSlots(), adminLayout());
  const rect = rects[admin.photo];
  for (const [id, value] of [['admin-width', rect.w], ['admin-height', rect.h]]) {
    if (document.activeElement !== $(id)) $(id).value = value.toFixed(1);
  }
  const gaps = rects.slice(1).map((next, index) => {
    const previous = rects[index];
    return (next.y - previous.y - previous.h - 2 * border).toFixed(1);
  });
  $('admin-measurements').textContent = 'Photo ' + (admin.photo + 1) + ' position ' + rect.x.toFixed(1)
    + ', ' + rect.y.toFixed(1) + ' px from the top left. Vertical gaps ' + gaps.join(' / ') + ' px.';
}

function scheduleAdminPreview() {
  if (admin && !adminPreviewFrame) adminPreviewFrame = requestAnimationFrame(paintAdminPreview);
}

function paintAdminPreview() {
  adminPreviewFrame = 0;
  if (!admin) return;
  const slots = adminSlots();
  const measured = measureLayout(THEMES[admin.theme], slots, adminLayout());
  drawPrint($('admin-preview').getContext('2d'), admin.theme, admin.paper, slots, false, measured);
  const { errors, decoration } = checkLayout(THEMES[admin.theme], measured);
  const warning = $('admin-warning');
  const message = errors.length ? [...errors, 'Adjust the layout before saving.'].join('\n') : decoration.join('\n');
  if (warning.textContent !== message) warning.textContent = message;
  warning.hidden = !message;
  warning.dataset.invalid = Boolean(errors.length);
  $('admin-save').disabled = Boolean(errors.length);
  $('admin-apply-all').disabled = Boolean(errors.length);
  $('admin-copy-frame').disabled = Boolean(errors.length);
  $('admin-source').textContent = (slots === heroSlots ? 'Sample photos' : 'Current session photos') + ' · 4 × 6 in';
}

function chooseAdminFrame(index, paper) {
  admin.theme = index;
  admin.paper = paper;
  $('admin-theme').value = index;
  $('admin-paper').value = paper;
  const entries = THEMES.flatMap((theme, destination) => LAYOUT_PAPERS.map(background => [
    frameLayoutKey(destination, background), theme.name + ' · ' + (background === 'white' ? 'White' : 'Original')
  ]));
  adminOptions($('admin-destination'), entries.filter(([key]) => key !== adminKey()));
  syncAdminControls();
  scheduleAdminPreview();
}

function openAdmin() {
  if (printing || output?.sharing || state.slots.some(slot => slot.busy)
      || (state.screen !== 'welcome' && state.screen !== 'customize') || !confirm('Open operator frame settings?')) return;
  const dialog = $('admin-dialog');
  const { editor } = layoutSettings;
  const index = state.screen === 'customize' ? state.theme : THEMES.findIndex(theme => theme.style === editor.theme);
  const paper = state.screen === 'customize' ? state.paper : editor.paper;
  admin = { theme: index, paper, photo: editor.photo, drafts: new Map() };
  for (const id of ['admin-status', 'admin-manage-status', 'admin-feedback']) status(id);
  if (layoutLoadError) status('admin-status', layoutLoadError);
  $('admin-json').value = '';
  chooseAdminFrame(index, paper);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function closeAdmin() {
  if (admin?.drafts.size && !confirm('Discard unsaved layout changes?')) return;
  $('admin-dialog').close();
}

function centerAdminGroup(axis) {
  const { rects, border } = measureLayout(THEMES[admin.theme], adminSlots(), adminLayout());
  const outer = rects.map(rect => outerPhotoRect(rect, border));
  const size = axis === 'x' ? 'w' : 'h';
  const extent = axis === 'x' ? WIDTH : HEIGHT;
  const first = Math.min(...outer.map(rect => rect[axis]));
  const last = Math.max(...outer.map(rect => rect[axis] + rect[size]));
  adminSet({ [axis]: clamp(roundLayout(adminLayout()[axis] + (extent - first - last) / 2), ...LAYOUT_LIMITS[axis]) });
}

function storeLayouts(layouts, channel, message, editor = { theme: THEMES[admin.theme].style, paper: admin.paper, photo: admin.photo }) {
  const next = { version: LAYOUT_VERSION, layouts, editor };
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    status(channel, 'Settings could not be saved on this device. The previous settings are still active.');
    return false;
  }
  layoutSettings = next;
  layoutLoadError = '';
  status(channel, message);
  if (state.screen === 'customize') requestComposition();
  return true;
}

function validateDestinations(destinations, channel) {
  const errors = [];
  const warnings = [];
  const slots = adminSlots();
  for (const [key, layout] of Object.entries(destinations)) {
    const [style, paper] = key.split('/');
    const theme = THEMES.find(candidate => candidate.style === style);
    const result = checkLayout(theme, measureLayout(theme, slots, layout));
    const label = theme.name + ' · ' + (paper === 'white' ? 'White' : 'Original');
    if (result.errors.length) errors.push(label + ' — ' + result.errors.join(' '));
    else if (result.decoration.length) warnings.push(label);
  }
  if (errors.length) {
    status(channel, errors.join('\n'));
    return false;
  }
  if (warnings.length && !confirm('Photos may cover decorative details in ' + warnings.join(', ') + '. Continue?')) {
    status(channel, 'No settings were changed.');
    return false;
  }
  return true;
}

function saveAdminLayout() {
  const key = adminKey();
  const layout = adminLayout();
  const destinations = { [key]: layout };
  if (!validateDestinations(destinations, 'admin-status')) return;
  const previous = layoutSettings.layouts[key];
  if (previous && admin.drafts.has(key) && !confirm('Replace the saved layout for this frame and background?')) return;
  if (storeLayouts({ ...layoutSettings.layouts, ...destinations }, 'admin-status', 'Layout saved on this device.')) admin.drafts.delete(key);
}

function copyAdminLayout(destination) {
  const source = adminKey();
  const layout = adminLayout();
  const targets = destination ? [destination] : THEMES.flatMap((_, index) => LAYOUT_PAPERS.map(paper => frameLayoutKey(index, paper)));
  const copies = Object.fromEntries(targets.map(key => [key, {
    ...layout, color: key === source ? layout.color : savedLayout(key).color
  }]));
  const channel = 'admin-manage-status';
  if (!validateDestinations(copies, channel)) return;
  const question = destination ? 'Save this layout to the destination, replacing its previous adjustments?'
    : 'Save this layout to all frames and backgrounds, replacing previous adjustments?';
  if (!confirm(question)) return;
  if (storeLayouts({ ...layoutSettings.layouts, ...copies }, channel, destination ? 'Layout copied to the destination.' : 'Layout applied to all frames and backgrounds.')) {
    targets.forEach(key => admin.drafts.delete(key));
  }
}

function resetAdminLayouts(allFrames) {
  const key = adminKey();
  const channel = 'admin-manage-status';
  if (!confirm(allFrames ? 'Reset every frame and background to its recommended layout?' : 'Reset this frame and background to its recommended layout?')) return;
  const next = allFrames ? {} : { ...layoutSettings.layouts };
  delete next[key];
  if (storeLayouts(next, channel, allFrames ? 'All recommended layouts restored.' : 'Recommended layout restored.')) {
    if (allFrames) admin.drafts.clear();
    else admin.drafts.delete(key);
    syncAdminControls();
    scheduleAdminPreview();
  }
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

function importAdminSettings(text) {
  const channel = 'admin-feedback';
  try {
    if (text.length > 100000) throw new Error('This settings file is too large.');
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { throw new Error('Enter a valid settings JSON document.'); }
    const { layouts, editor } = validateLayoutSettings(parsed);
    if (!validateDestinations(layouts, channel)) return;
    if (!confirm('Replace all saved layouts and discard unsaved changes with these imported settings?')) return;
    if (storeLayouts(layouts, channel, 'Settings imported and saved on this device.', editor)) {
      admin.drafts.clear();
      admin.photo = editor.photo;
      chooseAdminFrame(THEMES.findIndex(theme => theme.style === editor.theme), editor.paper);
    }
  } catch (error) {
    status(channel, error.message);
  }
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

function initializeFrameEditor() {
  adminOptions($('admin-theme'), THEMES.map(({ name }, index) => [index, name]));
  for (const id of ['admin-photo', 'admin-individual']) {
    adminOptions($(id), [0, 1, 2].map(index => [index, 'Photo ' + (index + 1)]));
    $(id).onchange = () => { admin.photo = Number($(id).value); syncAdminControls(); };
  }
  addAdminMetric('admin-size-controls', 'Master size (%)', LAYOUT_LIMITS.scale, 1,
    () => adminLayout().scale, scale => adminSet({ scale }), true);
  addAdminMetric('admin-position-controls', 'Vertical spacing (px)', LAYOUT_LIMITS.gap, 1,
    () => adminLayout().gap ?? THEMES[admin.theme].interior.gap - 4, gap => adminSet({ gap, gaps: [null, null] }));
  for (const [axis, label] of [['x', 'Horizontal'], ['y', 'Vertical']]) {
    addAdminMetric('admin-position-controls', label + ' offset (px)', LAYOUT_LIMITS[axis], 1,
      () => adminLayout()[axis], value => adminSet({ [axis]: value }));
    addAdminMetric('admin-photo-controls', 'Photo ' + label.toLowerCase() + ' offset (px)', LAYOUT_LIMITS[axis], 1,
      () => adminLayout().photos[admin.photo][axis], value => setIndividual({ [axis]: value }));
  }
  addAdminMetric('admin-photo-controls', 'Selected photo size (%)', LAYOUT_LIMITS.photoScale, 1,
    () => adminLayout().photos[admin.photo].scale, scale => setIndividual({ scale }));
  for (const index of [0, 1]) {
    addAdminMetric('admin-gap-controls', 'Gap ' + (index + 1) + '–' + (index + 2) + ' (px)', LAYOUT_LIMITS.gap, 1,
      () => effectiveGaps(THEMES[admin.theme], adminLayout())[index], value => {
        const gaps = [...adminLayout().gaps];
        gaps[index] = value;
        adminSet({ gaps });
      });
  }
  addAdminMetric('admin-border-controls', 'Border thickness (px)', LAYOUT_LIMITS.border, 1,
    () => adminLayout().border ?? THEMES[admin.theme].stroke, border => adminSet({ border }));
  for (const [id, axis] of [['admin-width', 'w'], ['admin-height', 'h']]) {
    const input = $(id);
    input.oninput = () => {
      if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) return;
      const layout = adminLayout();
      const current = measureLayout(THEMES[admin.theme], adminSlots(), layout).rects[admin.photo][axis];
      const scale = roundLayout(layout.scale * input.valueAsNumber / current);
      if (scale >= LAYOUT_LIMITS.scale[0] && scale <= LAYOUT_LIMITS.scale[1]) adminSet({ scale });
    };
    input.onblur = () => {
      input.value = measureLayout(THEMES[admin.theme], adminSlots(), adminLayout()).rects[admin.photo][axis].toFixed(1);
    };
  }
  $('admin-open').onclick = openAdmin;
  $('admin-done').onclick = closeAdmin;
  $('admin-dialog').oncancel = event => { event.preventDefault(); closeAdmin(); };
  $('admin-dialog').onclose = () => {
    admin = null;
    $('admin-preview').getContext('2d').clearRect(0, 0, WIDTH, HEIGHT);
    $('admin-open').focus();
  };
  $('admin-theme').onchange = () => {
    const index = Number($('admin-theme').value);
    chooseAdminFrame(index, THEMES[index].defaultPaper);
  };
  $('admin-paper').onchange = () => chooseAdminFrame(admin.theme, $('admin-paper').value);
  $('admin-center-x').onclick = () => centerAdminGroup('x');
  $('admin-center-y').onclick = () => centerAdminGroup('y');
  $('admin-border-visible').onchange = () => adminSet({ visible: $('admin-border-visible').checked });
  $('admin-color').oninput = () => adminSet({ color: $('admin-color').value });
  $('admin-theme-color').onclick = () => adminSet({ color: null });
  $('admin-reset-photo').onclick = () => setIndividual(defaultPhotoLayout());
  $('admin-save').onclick = saveAdminLayout;
  $('admin-cancel').onclick = () => {
    admin.drafts.clear();
    syncAdminControls();
    scheduleAdminPreview();
    status('admin-status', 'Unsaved layout changes discarded.');
  };
  $('admin-apply-all').onclick = () => copyAdminLayout();
  $('admin-copy-frame').onclick = () => copyAdminLayout($('admin-destination').value);
  $('admin-reset-frame').onclick = () => resetAdminLayouts(false);
  $('admin-reset-all').onclick = () => resetAdminLayouts(true);
  $('admin-export').onclick = exportAdminSettings;
  $('admin-import').onclick = () => $('admin-file').click();
  $('admin-file').onchange = async () => {
    const current = admin;
    const file = $('admin-file').files[0];
    $('admin-file').value = '';
    if (!file) return;
    if (file.size > 100000) {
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
