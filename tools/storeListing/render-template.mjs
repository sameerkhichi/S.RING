/**
 * HTML/CSS template renderer for S.RING App Store & Google Play screenshots.
 * Produces standalone, self-contained HTML strings that render identically in
 * headless Edge/Chrome (CLI batch export) and in the interactive Studio preview.
 */

import fs from 'node:fs';
import path from 'node:path';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function hexToRgba(hex, alpha) {
  const clean = String(hex || '#e9e9ef').replace('#', '').trim();
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(233, 233, 239, ${alpha})`;
}

export function formatHeadline(text, accent) {
  const escaped = escapeHtml(text);
  // Highlight text wrapped in {{...}} with a crisp metallic/accent gradient
  return escaped.replace(/\{\{([^}]+)\}\}/g, (_match, inner) => {
    return `<span class="hl" style="--hl:${escapeHtml(accent)}">${inner}</span>`;
  });
}

export function fileToDataUri(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.svg'
          ? 'image/svg+xml'
          : 'image/png';
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function renderPlaceholderScreen(slide, logoUri) {
  const accent = slide.accent || '#e9e9ef';
  const metrics = Array.isArray(slide.placeholderMetrics) ? slide.placeholderMetrics : [];
  const cardsHtml = metrics
    .map(
      (m) => `
      <div class="ph-metric" style="border-color:${hexToRgba(m.color || accent, 0.25)};background:linear-gradient(180deg, ${hexToRgba(m.color || accent, 0.11)} 0%, rgba(16,16,19,0.95) 100%)">
        <span class="ph-metric-label">${escapeHtml(m.label)}</span>
        <span class="ph-metric-val" style="color:${escapeHtml(m.color || '#f5f5f7')}">${escapeHtml(m.value)}</span>
      </div>`
    )
    .join('');

  return `
    <div class="ph-screen">
      <div class="ph-statusbar">
        <span>9:41</span>
        <span class="ph-status-right">5G &nbsp; 100%</span>
      </div>
      <div class="ph-center">
        ${logoUri ? `<img class="ph-logo" src="${logoUri}" alt="S.RING" />` : ''}
        <div class="ph-badge" style="color:${escapeHtml(accent)};border-color:${hexToRgba(accent, 0.35)};background:${hexToRgba(accent, 0.12)}">
          SCREENSHOT SLOT
        </div>
        <div class="ph-title">${escapeHtml(slide.placeholderTitle || slide.id)}</div>
        <div class="ph-sub">${escapeHtml(slide.placeholderSubtitle || 'Drop your raw app screenshot into inputs/')}</div>
        <div class="ph-file">tools/storeListing/inputs/${escapeHtml(slide.image || `${slide.id}.png`)}</div>
      </div>
      ${cardsHtml ? `<div class="ph-metrics">${cardsHtml}</div>` : ''}
      <div class="ph-homebar"></div>
    </div>
  `;
}

export function renderPhoneSlideHtml({ slide, preset, brand, screenshotUri, logoUri }) {
  const W = preset.width;
  const H = preset.height;
  // Scale factor relative to our 1320px reference width
  const s = W / 1320;
  const aspect = H / W; // ~2.17 on iPhone 6.9", ~1.78 on Android 16:9
  const isShort = aspect < 1.9;

  const accent = slide.accent || '#e9e9ef';
  const glow = slide.glow || accent;
  const layout = slide.layout || 'hero-center';
  const frameType = preset.frame || 'iphone';
  const showIsland = Boolean(preset.dynamicIsland) && frameType === 'iphone';
  const pills = Array.isArray(slide.pills) ? slide.pills : [];

  // Responsive vertical rhythm so both tall iPhone (1320x2868) and 16:9 Android (1080x1920) stay perfectly balanced
  const padX = Math.round(92 * s);
  const padTop = Math.round((isShort ? 82 : 112) * s);
  const headlineSize = Math.round((isShort ? 92 : 108) * s);
  const subtextSize = Math.round((isShort ? 38 : 42) * s);
  const eyebrowSize = Math.round((isShort ? 23 : 26) * s);
  const pillSize = Math.round((isShort ? 24 : 27) * s);

  // Phone shell sizing
  const phoneWidth = Math.round(W * (layout === 'bottom-caption' ? 0.72 : isShort ? 0.75 : 0.805));
  const phoneHeight = Math.round(phoneWidth * (frameType === 'android' ? 2.05 : 2.13));
  const bezel = Math.round(24 * s);
  const outerRadius = Math.round((frameType === 'android' ? 92 : 126) * s);
  const innerRadius = Math.max(20, outerRadius - bezel);

  const isBottomCaption = layout === 'bottom-caption';
  const isAngledRight = layout === 'angled-right';
  const isAngledLeft = layout === 'angled-left';
  const textAlign = isAngledRight ? 'left' : isAngledLeft ? 'right' : 'center';
  const pillsJustify = isAngledRight ? 'flex-start' : isAngledLeft ? 'flex-end' : 'center';

  const phoneTransform = isAngledRight
    ? `translateX(${Math.round(52 * s)}px) rotate(-3.2deg)`
    : isAngledLeft
      ? `translateX(${Math.round(-52 * s)}px) rotate(3.2deg)`
      : 'none';

  const screenContent = screenshotUri
    ? `<img class="screen-img" src="${screenshotUri}" alt="" style="object-fit:${escapeHtml(slide.imageFit || 'cover')};object-position:${escapeHtml(slide.imagePosition || 'top center')}" />`
    : renderPlaceholderScreen(slide, logoUri);

  const brandHeaderHtml =
    slide.showBrand && logoUri
      ? `<div class="brand-lockup">
          <img class="brand-icon" src="${logoUri}" alt="${escapeHtml(brand.name)}" />
          <span class="brand-name">${escapeHtml(brand.name)}</span>
        </div>`
      : '';

  const pillsHtml = pills.length
    ? `<div class="pills" style="justify-content:${pillsJustify}">
        ${pills.map((p) => `<span class="pill">${escapeHtml(p)}</span>`).join('')}
      </div>`
    : '';

  const copyBlockHtml = `
    <div class="copy-block" style="text-align:${textAlign}">
      ${brandHeaderHtml}
      ${
        slide.eyebrow
          ? `<div class="eyebrow-wrap" style="justify-content:${pillsJustify}">
              <span class="eyebrow">
                <span class="eyebrow-dot"></span>
                ${escapeHtml(slide.eyebrow)}
              </span>
            </div>`
          : ''
      }
      <h1 class="headline">${formatHeadline(slide.headline, accent)}</h1>
      <p class="subtext">${escapeHtml(slide.subtext)}</p>
      ${pillsHtml}
    </div>
  `;

  const phoneBlockHtml = `
    <div class="phone-stage ${isBottomCaption ? 'phone-stage-top' : 'phone-stage-bottom'}">
      <div class="phone-glow"></div>
      <div class="phone-frame" style="transform:${phoneTransform}">
        <div class="btn-left-1"></div>
        <div class="btn-left-2"></div>
        <div class="btn-left-3"></div>
        <div class="btn-right-1"></div>
        <div class="phone-inner">
          ${screenContent}
          ${showIsland ? '<div class="dynamic-island"></div>' : ''}
          <div class="screen-glare"></div>
        </div>
      </div>
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    background: ${brand.bg || '#050506'};
    color: ${brand.text || '#f5f5f7'};
    font-family: 'SF Pro Display', 'Segoe UI Variable Display', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .canvas {
    position: relative;
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: ${isBottomCaption ? 'flex-end' : 'flex-start'};
    background:
      radial-gradient(circle at ${isAngledRight ? '80% 72%' : isAngledLeft ? '20% 72%' : '50% 62%'}, ${hexToRgba(glow, 0.28)} 0%, ${hexToRgba(glow, 0.09)} 36%, transparent 68%),
      radial-gradient(circle at ${isAngledRight ? '18% 14%' : isAngledLeft ? '82% 14%' : '50% 10%'}, ${hexToRgba(accent, 0.16)} 0%, transparent 48%),
      linear-gradient(180deg, #0b0b0f 0%, #050506 48%, #07070a 100%);
  }
  /* Subtle architectural rings echoing the S.RING titanium hardware */
  .bg-rings {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .bg-ring {
    position: absolute;
    border-radius: 9999px;
    border: ${Math.max(1, Math.round(2 * s))}px solid rgba(255,255,255,0.045);
    left: 50%;
    top: ${isBottomCaption ? '34%' : '62%'};
    transform: translate(-50%, -50%);
  }
  .bg-ring.r1 { width: ${Math.round(1150 * s)}px; height: ${Math.round(1150 * s)}px; border-color: ${hexToRgba(accent, 0.12)}; }
  .bg-ring.r2 { width: ${Math.round(1560 * s)}px; height: ${Math.round(1560 * s)}px; }
  .bg-ring.r3 { width: ${Math.round(1980 * s)}px; height: ${Math.round(1980 * s)}px; border-color: rgba(255,255,255,0.025); }

  /* Subtle top metallic sheen */
  .top-sheen {
    position: absolute;
    top: 0;
    left: ${Math.round(120 * s)}px;
    right: ${Math.round(120 * s)}px;
    height: ${Math.max(1, Math.round(2 * s))}px;
    background: linear-gradient(90deg, transparent 0%, ${hexToRgba(accent, 0.45)} 50%, transparent 100%);
    opacity: 0.7;
  }

  .copy-block {
    position: relative;
    z-index: 5;
    padding: ${isBottomCaption ? `${Math.round(44 * s)}px ${padX}px ${Math.round((isShort ? 68 : 104) * s)}px` : `${padTop}px ${padX}px ${Math.round((isShort ? 40 : 62) * s)}px`};
    display: flex;
    flex-direction: column;
    gap: ${Math.round((isShort ? 22 : 28) * s)}px;
  }

  .brand-lockup {
    display: inline-flex;
    align-items: center;
    justify-content: ${pillsJustify};
    gap: ${Math.round(18 * s)}px;
    margin-bottom: ${Math.round(6 * s)}px;
  }
  .brand-icon {
    width: ${Math.round(64 * s)}px;
    height: ${Math.round(64 * s)}px;
    border-radius: 999px;
    filter: drop-shadow(0 ${Math.round(8 * s)}px ${Math.round(20 * s)}px rgba(0,0,0,0.65));
  }
  .brand-name {
    font-size: ${Math.round(38 * s)}px;
    font-weight: 800;
    letter-spacing: ${Math.round(6 * s)}px;
    color: #f5f5f7;
  }

  .eyebrow-wrap {
    display: flex;
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: ${Math.round(14 * s)}px;
    padding: ${Math.round(12 * s)}px ${Math.round(26 * s)}px;
    border-radius: 999px;
    font-size: ${eyebrowSize}px;
    font-weight: 700;
    letter-spacing: ${Math.round(3.2 * s)}px;
    text-transform: uppercase;
    color: ${accent === '#e9e9ef' ? '#e9e9ef' : accent};
    background: ${hexToRgba(accent, 0.12)};
    border: ${Math.max(1, Math.round(1.5 * s))}px solid ${hexToRgba(accent, 0.34)};
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.12);
  }
  .eyebrow-dot {
    width: ${Math.round(12 * s)}px;
    height: ${Math.round(12 * s)}px;
    border-radius: 999px;
    background: ${accent};
    box-shadow: 0 0 ${Math.round(16 * s)}px ${accent};
  }

  .headline {
    font-size: ${headlineSize}px;
    font-weight: 800;
    line-height: 1.05;
    letter-spacing: ${(-3.2 * s).toFixed(1)}px;
    color: #f5f5f7;
  }
  .headline .hl {
    background: linear-gradient(135deg, #ffffff 0%, var(--hl) 52%, ${hexToRgba(accent, 0.88)} 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .subtext {
    font-size: ${subtextSize}px;
    font-weight: 400;
    line-height: 1.38;
    letter-spacing: ${(-0.4 * s).toFixed(1)}px;
    color: ${brand.muted || '#a1a1ad'};
    max-width: ${Math.round(1080 * s)}px;
    ${textAlign === 'center' ? 'margin: 0 auto;' : textAlign === 'right' ? 'margin-left: auto;' : ''}
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: ${Math.round(16 * s)}px;
    margin-top: ${Math.round(6 * s)}px;
  }
  .pill {
    padding: ${Math.round(13 * s)}px ${Math.round(26 * s)}px;
    border-radius: 999px;
    font-size: ${pillSize}px;
    font-weight: 600;
    color: #e9e9ef;
    background: rgba(24, 24, 30, 0.85);
    border: ${Math.max(1, Math.round(1.5 * s))}px solid rgba(255, 255, 255, 0.12);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 ${Math.round(8 * s)}px ${Math.round(24 * s)}px rgba(0,0,0,0.4);
  }

  .phone-stage {
    position: relative;
    flex: 1;
    display: flex;
    justify-content: center;
    z-index: 4;
  }
  .phone-stage-bottom {
    align-items: flex-start;
    padding-top: ${Math.round((isShort ? 14 : 24) * s)}px;
  }
  .phone-stage-top {
    align-items: flex-end;
    padding-top: ${Math.round(36 * s)}px;
    padding-bottom: ${Math.round(16 * s)}px;
    overflow: hidden;
  }

  .phone-glow {
    position: absolute;
    width: ${Math.round(phoneWidth * 1.15)}px;
    height: ${Math.round(phoneWidth * 1.15)}px;
    border-radius: 999px;
    top: ${isBottomCaption ? 'auto' : Math.round(40 * s) + 'px'};
    bottom: ${isBottomCaption ? Math.round(-120 * s) + 'px' : 'auto'};
    background: radial-gradient(circle, ${hexToRgba(glow, 0.34)} 0%, ${hexToRgba(glow, 0.08)} 48%, transparent 72%);
    filter: blur(${Math.round(32 * s)}px);
    pointer-events: none;
  }

  .phone-frame {
    position: relative;
    width: ${phoneWidth}px;
    height: ${phoneHeight}px;
    padding: ${bezel}px;
    border-radius: ${outerRadius}px;
    background: linear-gradient(155deg, #646470 0%, #23232a 18%, #474752 46%, #1b1b21 75%, #52525e 100%);
    box-shadow:
      0 ${Math.round(44 * s)}px ${Math.round(110 * s)}px rgba(0,0,0,0.85),
      0 ${Math.round(14 * s)}px ${Math.round(40 * s)}px ${hexToRgba(glow, 0.22)},
      inset 0 0 0 ${Math.max(2, Math.round(3 * s))}px rgba(255,255,255,0.22),
      inset 0 0 0 ${Math.round(9 * s)}px #0b0b0e;
    flex-shrink: 0;
    ${isBottomCaption ? `margin-top: 0;` : ''}
  }

  /* Titanium side buttons */
  .btn-left-1, .btn-left-2, .btn-left-3, .btn-right-1 {
    position: absolute;
    background: linear-gradient(180deg, #5c5c68, #282830);
    border-radius: ${Math.round(4 * s)}px;
  }
  .btn-left-1 { left: ${Math.round(-6 * s)}px; top: ${Math.round(280 * s)}px; width: ${Math.round(7 * s)}px; height: ${Math.round(66 * s)}px; }
  .btn-left-2 { left: ${Math.round(-6 * s)}px; top: ${Math.round(388 * s)}px; width: ${Math.round(7 * s)}px; height: ${Math.round(122 * s)}px; }
  .btn-left-3 { left: ${Math.round(-6 * s)}px; top: ${Math.round(538 * s)}px; width: ${Math.round(7 * s)}px; height: ${Math.round(122 * s)}px; }
  .btn-right-1 { right: ${Math.round(-6 * s)}px; top: ${Math.round(420 * s)}px; width: ${Math.round(7 * s)}px; height: ${Math.round(176 * s)}px; }

  .phone-inner {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: ${innerRadius}px;
    overflow: hidden;
    background: #050506;
    box-shadow: inset 0 0 0 ${Math.max(1, Math.round(2 * s))}px rgba(255,255,255,0.06);
  }

  .screen-img {
    width: 100%;
    height: 100%;
    display: block;
  }

  .dynamic-island {
    position: absolute;
    top: ${Math.round(24 * s)}px;
    left: 50%;
    transform: translateX(-50%);
    width: ${Math.round(244 * s)}px;
    height: ${Math.round(68 * s)}px;
    border-radius: 999px;
    background: #000000;
    box-shadow: inset 0 0 0 ${Math.max(1, Math.round(1.5 * s))}px rgba(255,255,255,0.07);
    z-index: 6;
  }

  .screen-glare {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(128deg, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.015) 26%, transparent 48%);
    z-index: 5;
  }

  /* Rich Placeholder Screen when raw app screenshot has not been dropped in yet */
  .ph-screen {
    width: 100%;
    height: 100%;
    background:
      radial-gradient(circle at 50% 24%, ${hexToRgba(accent, 0.16)} 0%, transparent 56%),
      linear-gradient(180deg, #0b0b0f 0%, #050506 100%);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: ${Math.round(34 * s)}px ${Math.round(46 * s)}px ${Math.round(38 * s)}px;
  }
  .ph-statusbar {
    display: flex;
    justify-content: space-between;
    font-size: ${Math.round(28 * s)}px;
    font-weight: 700;
    color: rgba(245,245,247,0.88);
    padding: ${Math.round(10 * s)}px ${Math.round(18 * s)}px 0;
  }
  .ph-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: ${Math.round(22 * s)}px;
    margin-top: ${Math.round(50 * s)}px;
  }
  .ph-logo {
    width: ${Math.round(180 * s)}px;
    height: ${Math.round(180 * s)}px;
    opacity: 0.94;
    filter: drop-shadow(0 ${Math.round(16 * s)}px ${Math.round(36 * s)}px rgba(0,0,0,0.8));
  }
  .ph-badge {
    font-size: ${Math.round(22 * s)}px;
    font-weight: 700;
    letter-spacing: ${Math.round(3 * s)}px;
    padding: ${Math.round(10 * s)}px ${Math.round(24 * s)}px;
    border-radius: 999px;
    border: ${Math.max(1, Math.round(2 * s))}px solid;
  }
  .ph-title {
    font-size: ${Math.round(52 * s)}px;
    font-weight: 800;
    color: #f5f5f7;
    letter-spacing: ${(-1.2 * s).toFixed(1)}px;
  }
  .ph-sub {
    font-size: ${Math.round(30 * s)}px;
    color: #9a9aa4;
    line-height: 1.38;
    max-width: 90%;
  }
  .ph-file {
    margin-top: ${Math.round(8 * s)}px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: ${Math.round(23 * s)}px;
    color: #d4d4dc;
    background: rgba(255,255,255,0.05);
    border: ${Math.max(1, Math.round(1.5 * s))}px dashed rgba(255,255,255,0.18);
    padding: ${Math.round(14 * s)}px ${Math.round(22 * s)}px;
    border-radius: ${Math.round(16 * s)}px;
  }
  .ph-metrics {
    display: flex;
    flex-direction: column;
    gap: ${Math.round(20 * s)}px;
    margin-bottom: ${Math.round(60 * s)}px;
  }
  .ph-metric {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: ${Math.round(32 * s)}px ${Math.round(36 * s)}px;
    border-radius: ${Math.round(30 * s)}px;
    border: ${Math.max(1, Math.round(2 * s))}px solid;
  }
  .ph-metric-label {
    font-size: ${Math.round(30 * s)}px;
    font-weight: 600;
    color: #a1a1ad;
  }
  .ph-metric-val {
    font-size: ${Math.round(44 * s)}px;
    font-weight: 800;
    letter-spacing: ${(-1 * s).toFixed(1)}px;
  }
  .ph-homebar {
    width: ${Math.round(310 * s)}px;
    height: ${Math.round(11 * s)}px;
    border-radius: 999px;
    background: rgba(255,255,255,0.28);
    margin: 0 auto;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="bg-rings">
      <div class="bg-ring r1"></div>
      <div class="bg-ring r2"></div>
      <div class="bg-ring r3"></div>
    </div>
    <div class="top-sheen"></div>
    ${isBottomCaption ? phoneBlockHtml + copyBlockHtml : copyBlockHtml + phoneBlockHtml}
  </div>
</body>
</html>`;
}

export function renderFeatureGraphicHtml({ config, brand, screenshotUri, logoUri }) {
  const W = config.width || 1024;
  const H = config.height || 500;
  const accent = config.accent || '#e9e9ef';
  const pills = Array.isArray(config.pills) ? config.pills : [];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    background: #050506;
    color: #f5f5f7;
    font-family: 'SF Pro Display', 'Segoe UI Variable Display', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .banner {
    position: relative;
    width: ${W}px;
    height: ${H}px;
    display: flex;
    align-items: center;
    padding: 0 58px;
    overflow: hidden;
    background:
      radial-gradient(circle at 78% 58%, rgba(127, 140, 255, 0.25) 0%, transparent 56%),
      radial-gradient(circle at 18% 22%, rgba(233, 233, 239, 0.12) 0%, transparent 45%),
      linear-gradient(135deg, #0c0c10 0%, #050506 60%, #09090d 100%);
  }
  .ring-bg {
    position: absolute;
    right: -60px;
    top: 50%;
    transform: translateY(-50%);
    width: 560px;
    height: 560px;
    border-radius: 999px;
    border: 1.5px solid rgba(255,255,255,0.06);
  }
  .left {
    position: relative;
    z-index: 3;
    max-width: 590px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .logo {
    width: 44px;
    height: 44px;
    border-radius: 999px;
  }
  .brand-text {
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 3.5px;
  }
  .eyebrow {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 2px;
    color: #a1a1ad;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.14);
    background: rgba(255,255,255,0.05);
  }
  .headline {
    font-size: 54px;
    font-weight: 800;
    line-height: 1.04;
    letter-spacing: -1.6px;
  }
  .headline .hl {
    background: linear-gradient(135deg, #ffffff 0%, #7f8cff 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .subtext {
    font-size: 19px;
    line-height: 1.4;
    color: #a1a1ad;
    max-width: 500px;
  }
  .pills {
    display: flex;
    gap: 10px;
    margin-top: 4px;
  }
  .pill {
    font-size: 13px;
    font-weight: 600;
    color: #e9e9ef;
    padding: 7px 14px;
    border-radius: 999px;
    background: rgba(24,24,30,0.9);
    border: 1px solid rgba(255,255,255,0.12);
  }
  .phone-wrap {
    position: absolute;
    right: 54px;
    top: 42px;
    z-index: 2;
    width: 268px;
    height: 540px;
    padding: 9px;
    border-radius: 42px;
    transform: rotate(-5deg);
    background: linear-gradient(155deg, #646470 0%, #23232a 24%, #474752 55%, #1b1b21 100%);
    box-shadow: 0 28px 64px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(255,255,255,0.22);
  }
  .phone-screen {
    width: 100%;
    height: 100%;
    border-radius: 34px;
    overflow: hidden;
    background: #050506;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 12px;
  }
  .phone-screen img.shot {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
  }
  .phone-screen img.ph-logo {
    width: 96px;
    height: 96px;
  }
  .phone-screen .ph-label {
    font-size: 14px;
    font-weight: 700;
    color: #f5f5f7;
  }
  .phone-screen .ph-hint {
    font-size: 11px;
    color: #9a9aa4;
  }
</style>
</head>
<body>
  <div class="banner">
    <div class="ring-bg"></div>
    <div class="left">
      <div class="brand-row">
        ${logoUri ? `<img class="logo" src="${logoUri}" alt="S.RING" />` : ''}
        <span class="brand-text">${escapeHtml(brand.name)}</span>
        <span class="eyebrow">${escapeHtml(config.eyebrow)}</span>
      </div>
      <h1 class="headline">${formatHeadline(config.headline, accent)}</h1>
      <p class="subtext">${escapeHtml(config.subtext)}</p>
      <div class="pills">
        ${pills.map((p) => `<span class="pill">${escapeHtml(p)}</span>`).join('')}
      </div>
    </div>
    <div class="phone-wrap">
      <div class="phone-screen">
        ${
          screenshotUri
            ? `<img class="shot" src="${screenshotUri}" alt="" />`
            : `${logoUri ? `<img class="ph-logo" src="${logoUri}" alt="S.RING" />` : ''}
               <div class="ph-label">${escapeHtml(config.placeholderTitle || 'App Preview')}</div>
               <div class="ph-hint">${escapeHtml(config.placeholderHint || 'inputs/01-home.png')}</div>`
        }
      </div>
    </div>
  </div>
</body>
</html>`;
}
