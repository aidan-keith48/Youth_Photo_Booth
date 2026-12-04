'use strict';

// Artwork coordinates reference the complete 483 × 720 scans. Keep the ribbon
// silhouettes separate from the fill sampled under them, so a relocated
// banner carries its original lettering and never carries a rectangular patch.
const FRAME_BANNERS = {
  sparkle: {
    bounds: [123, 620, 237, 63], top: 183, sampleY: 535,
    path: 'M123 643 L144 639 L144 632 Q239 615 340 629 L340 642 L358 644 L348 661 L359 679 L313 676 L314 668 Q241 652 169 668 L169 676 L123 680 L134 660 Z',
    removal: 'M115 639 L137 632 L138 623 Q240 605 347 622 L347 636 L353 641 L350 659 L358 680 L304 684 Q241 674 176 684 L116 687 L127 659 Z'
  },
  classic: {
    bounds: [126, 590, 230, 70], top: 194, sampleY: 521,
    path: 'M127 628 Q139 627 148 621 L147 611 Q231 573 336 610 L334 622 Q346 628 355 627 L340 639 L347 657 Q330 651 311 651 Q298 651 301 641 Q244 616 180 641 Q185 650 161 651 Q144 653 136 657 L140 639 Z'
  },
  glitter: {
    bounds: [122, 610, 239, 57], top: 173, sampleY: 541,
    path: 'M123 625 Q181 606 220 616 Q302 633 360 615 L347 641 L360 657 Q334 669 295 661 Q194 645 122 665 L135 643 Z',
    removal: 'M117 619 Q183 599 228 611 Q309 630 366 609 L352 641 L365 661 Q330 674 298 667 Q224 653 172 660 L157 658 L117 670 L129 642 Z'
  },
  timeless: {
    bounds: [112, 604, 260, 78], top: 244, sampleY: 498,
    path: 'M112 640 L137 631 L137 621 Q239 592 347 620 L347 633 L371 639 L356 656 L371 682 Q343 673 319 669 L319 657 Q240 636 164 654 L164 668 Q138 674 112 682 L125 656 Z',
    removal: 'M108 598 H376 V685 H108 Z'
  },
  deco: {
    bounds: [136, 559, 211, 59], top: 366, sampleY: 490,
    path: 'M136 588 Q239 537 347 587 L332 598 L333 617 Q239 570 151 617 L151 599 Z'
  }
};
const BANNER_PLACEMENTS = {
  original: 'Original Position', 'top-center': 'Top Centre', 'bottom-center': 'Bottom Centre',
  'top-left': 'Top Left', 'top-right': 'Top Right', 'bottom-left': 'Bottom Left',
  'bottom-right': 'Bottom Right', custom: 'Custom Position'
};

function measureBanner(theme, settings) {
  const spec = FRAME_BANNERS[theme.style];
  const [x, y, width, height] = spec.bounds;
  const native = width * WIDTH / 483;
  const w = settings.width ?? native;
  const h = w / width * height * (HEIGHT / 720) / (WIDTH / 483);
  const placement = settings.placement;
  if (placement === 'custom') return { x: settings.x - w / 2, y: settings.y - h / 2, w, h, native };
  const centerX = placement.endsWith('left') ? 78 + w / 2
    : placement.endsWith('right') ? WIDTH - 78 - w / 2 : WIDTH / 2;
  const centerY = placement.startsWith('top') ? spec.top
    : placement === 'original' ? (y + height / 2) * HEIGHT / 720
    : HEIGHT - 76 - h / 2;
  return { x: (placement === 'original' ? (x + width / 2) * WIDTH / 483 : centerX) - w / 2,
    y: centerY - h / 2, w, h, native };
}

function bannerHitPolygon(theme, rect) {
  const { x, y, w, h } = rect;
  // The solid centre of the curved ribbon. The transparent corners don't
  // count as coverage when evaluating photo concealment.
  return [[.10,.33],[.23,.20],[.77,.20],[.90,.33],[.90,.69],[.77,.74],[.23,.74],[.10,.69]]
    .map(([u, v]) => [x + u * w, y + v * h]);
}

function fallbackBanner(theme) {
  const canvas = makeCanvas(700, 190);
  const ctx = canvas.getContext('2d');
  const classic = theme.style === 'classic';
  const outline = theme.style === 'sparkle' ? '#d1b5de' : '#c9a568';
  ctx.fillStyle = classic ? '#fcf0d5' : '#221923';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 4;
  const ribbon = new Path2D('M16 61 L65 51 L65 35 Q350 -6 635 35 L635 51 L684 61 L658 97 L684 140 L615 127 Q350 99 85 127 L16 140 L41 97 Z');
  ctx.fill(ribbon);
  ctx.stroke(ribbon);
  ctx.fillStyle = classic ? '#25324c' : '#fae6bd';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('TPC YOUTH FORMAL 2026', 350, 92, 535);
  // Match the logical aspect ratio of the corresponding original ribbon.
  const measured = measureBanner(theme, defaultBanner('stack'));
  const fitted = makeCanvas(Math.round(measured.w), Math.round(measured.h));
  fitted.getContext('2d').drawImage(canvas, 0, 0, fitted.width, fitted.height);
  return fitted;
}

function splitFrameBranding(canvas, theme, bounds) {
  const spec = FRAME_BANNERS[theme.style];
  const path = new Path2D(spec.path);
  const [left, top, width, height] = spec.bounds;
  const scaleX = bounds.w / 483, scaleY = bounds.h / 720;
  const x = bounds.x + left * scaleX, y = bounds.y + top * scaleY;
  const w = width * scaleX, h = height * scaleY;
  const banner = makeCanvas(Math.ceil(w), Math.ceil(h));
  const ribbon = banner.getContext('2d');
  ribbon.scale(banner.width / w, banner.height / h);
  ribbon.save();
  ribbon.transform(scaleX, 0, 0, scaleY, -left * scaleX, -top * scaleY);
  ribbon.clip(path);
  ribbon.setTransform(banner.width / w, 0, 0, banner.height / h, 0, 0);
  ribbon.drawImage(canvas, -x, -y);
  ribbon.restore();

  const margin = spec.removal ? 37 : 8;
  const patch = makeCanvas(Math.ceil(w) + 2 * margin, Math.ceil(h) + 2 * margin);
  const ctx = patch.getContext('2d');
  ctx.drawImage(canvas, x - margin, bounds.y + spec.sampleY * scaleY, patch.width, patch.height,
    0, 0, patch.width, patch.height);
  const mask = makeCanvas(patch.width, patch.height);
  const matte = mask.getContext('2d');
  matte.setTransform(scaleX, 0, 0, scaleY, margin - left * scaleX, margin - top * scaleY);
  const removal = spec.removal ? new Path2D(spec.removal) : path;
  matte.fill(removal);
  matte.lineWidth = spec.removal ? 1.3 : 2.5;
  matte.lineJoin = 'round';
  matte.stroke(removal);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  const image = canvas.getContext('2d');
  image.drawImage(patch, x - margin, y - margin);
  if (theme.style === 'timeless') {
    // The ribbon was painted over a deliberate break in the inner gold
    // rule. Span the whole break with the exact adjacent horizontal rule.
    const lineY = bounds.y + 665 * scaleY;
    const rows = 7 * scaleY;
    image.drawImage(canvas, bounds.x + 96 * scaleX, lineY, 2 * scaleX, rows,
      bounds.x + 115 * scaleX, lineY, 253 * scaleX, rows);
  }
  return banner;
}

function drawBranding(ctx, drawing, measured) {
  ctx.drawImage(drawing, measured.x, measured.y, measured.w, measured.h);
}

// Timeless Gold has ink-only rectangular rules, so its trim can safely be
// restored over photos. Other baked designs remain background art.
function drawForeground(ctx, frame, thumbnail) {
  if (thumbnail || !frame.trim) return;
  if (!frame.foreground) {
    const layer = makeCanvas();
    const ink = layer.getContext('2d');
    for (const [x, y, w, h] of [
      [64,69,1072,18],[64,1713,1072,19],[64,69,18,1663],[1118,69,18,1663],
      [122,119,956,17],[122,1654,956,32],[122,119,17,1567],[1061,119,17,1567]
    ]) {
      ink.drawImage(frame.trim, x, y, w, h, x, y, w, h);
    }
    const pixels = ink.getImageData(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
      pixels.data[i + 3] *= Math.min(1, Math.max(0, (Math.max(r,g,b) - Math.min(r,g,b) - 9) / 34));
    }
    ink.putImageData(pixels, 0, 0);
    frame.foreground = layer;
    frame.trim = null;
  }
  ctx.drawImage(frame.foreground, 0, 0);
}
