#!/usr/bin/env node
/**
 * Batch renders App Store & Google Play promotional screenshots from slides.json
 * and raw app captures in tools/storeListing/inputs/.
 *
 * Uses your system Microsoft Edge or Google Chrome in headless mode — zero extra
 * npm packages required.
 *
 * Usage:
 *   node tools/storeListing/build-screenshots.mjs                     # Renders ios-6.9 + contact sheet
 *   node tools/storeListing/build-screenshots.mjs --all               # Renders all presets + feature graphic
 *   node tools/storeListing/build-screenshots.mjs --preset=ios-6.5    # Specific preset(s), comma-separated
 *   node tools/storeListing/build-screenshots.mjs --slide=01-home     # Render a single slide
 *   node tools/storeListing/build-screenshots.mjs --feature           # Also render 1024x500 feature graphic
 *   node tools/storeListing/build-screenshots.mjs --browser="C:\..."  # Custom Edge/Chrome binary path
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  escapeHtml,
  fileToDataUri,
  renderFeatureGraphicHtml,
  renderPhoneSlideHtml,
} from './render-template.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'slides.json');
const inputsDir = path.join(__dirname, 'inputs');
const outputDir = path.join(__dirname, 'output');

function parseArgs(argv) {
  const args = {
    all: false,
    presets: [],
    slide: null,
    feature: false,
    noSheet: false,
    browser: null,
  };
  for (const arg of argv) {
    if (arg === '--all') args.all = true;
    else if (arg === '--feature') args.feature = true;
    else if (arg === '--no-sheet') args.noSheet = true;
    else if (arg.startsWith('--preset=')) {
      args.presets.push(
        ...arg
          .slice('--preset='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (arg.startsWith('--slide=')) {
      args.slide = arg.slice('--slide='.length).trim();
    } else if (arg.startsWith('--browser=')) {
      args.browser = arg.slice('--browser='.length).trim();
    }
  }
  return args;
}

function findBrowser(explicitPath) {
  if (explicitPath) {
    if (fs.existsSync(explicitPath)) return explicitPath;
    throw new Error(`Browser binary not found at: ${explicitPath}`);
  }
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
          ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    'Could not find Microsoft Edge or Google Chrome. Pass --browser="/path/to/chrome-or-edge" or use studio.html in your browser.'
  );
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function renderHtmlToPng({ browser, html, width, height, outPath, tmpDir }) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const stem = `${path.basename(outPath, '.png')}-${Date.now()}`;
  const tmpHtml = path.join(tmpDir, `${stem}.html`);
  const profileDir = path.join(tmpDir, `profile-${stem}`);
  fs.writeFileSync(tmpHtml, html, 'utf8');

  const url = pathToFileURL(tmpHtml).href;
  const flags = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-extensions',
    '--force-device-scale-factor=1',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--screenshot=${outPath}`,
    url,
  ];

  execFileSync(browser, flags, { stdio: 'ignore', timeout: 25000 });
  try {
    fs.unlinkSync(tmpHtml);
    fs.rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }

  if (!fs.existsSync(outPath)) {
    throw new Error(`Screenshot was not written to ${outPath}`);
  }
  return readPngDimensions(outPath);
}

function resolveInputImage(fileName) {
  if (!fileName) return null;
  const direct = path.join(inputsDir, fileName);
  if (fs.existsSync(direct)) return direct;
  // Also allow alternate extensions (.jpg, .jpeg, .webp) with the same basename
  const stem = path.basename(fileName, path.extname(fileName));
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const alt = path.join(inputsDir, `${stem}${ext}`);
    if (fs.existsSync(alt)) return alt;
  }
  return null;
}

function renderContactSheetHtml({ presetKey, presetLabel, items }) {
  const cards = items
    .map(
      (item) => `
      <div class="card">
        <div class="card-meta">
          <span class="id">${escapeHtml(item.id)}</span>
          <span class="badge ${item.hasRealImage ? 'live' : 'ph'}">${item.hasRealImage ? 'APP CAPTURE' : 'TEMPLATE'}</span>
        </div>
        <img src="${item.dataUri}" alt="${escapeHtml(item.id)}" />
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #0a0a0d;
    color: #f5f5f7;
    font-family: 'SF Pro Display', 'Segoe UI', -apple-system, sans-serif;
    padding: 36px 40px 44px;
    width: 2240px;
    height: 920px;
    overflow: hidden;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 26px;
    border-bottom: 1px solid rgba(255,255,255,0.09);
    padding-bottom: 16px;
  }
  .title { font-size: 28px; font-weight: 800; letter-spacing: 0.4px; }
  .sub { font-size: 16px; color: #9a9aa4; }
  .row {
    display: grid;
    grid-template-columns: repeat(${Math.max(1, items.length)}, minmax(0, 1fr));
    gap: 22px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .card-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    color: #b5b5c0;
    font-family: ui-monospace, Consolas, monospace;
  }
  .badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 1px;
    padding: 3px 8px;
    border-radius: 999px;
  }
  .badge.live { background: rgba(61,220,132,0.16); color: #3ddc84; border: 1px solid rgba(61,220,132,0.35); }
  .badge.ph { background: rgba(255,255,255,0.07); color: #a1a1ad; border: 1px solid rgba(255,255,255,0.14); }
  .card img {
    width: 100%;
    height: auto;
    border-radius: 14px;
    border: 1px solid rgba(255,255,255,0.12);
    box-shadow: 0 18px 42px rgba(0,0,0,0.65);
  }
</style>
</head>
<body>
  <div class="header">
    <div class="title">S.RING Store Listing Gallery — ${escapeHtml(presetLabel)} (${escapeHtml(presetKey)})</div>
    <div class="sub">${items.length} slides • Drop raw captures in tools/storeListing/inputs/ and re-run build-screenshots.mjs</div>
  </div>
  <div class="row">${cards}</div>
</body>
</html>`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const browser = findBrowser(args.browser);

  const logoFullPath = config.brand?.logoPath
    ? path.resolve(__dirname, config.brand.logoPath)
    : null;
  const logoUri = fileToDataUri(logoFullPath);

  const presetKeys = args.all
    ? Object.keys(config.presets)
    : args.presets.length > 0
      ? args.presets
      : ['ios-6.9'];

  for (const key of presetKeys) {
    if (!config.presets[key]) {
      throw new Error(`Unknown preset "${key}". Available: ${Object.keys(config.presets).join(', ')}`);
    }
  }

  const slides = args.slide
    ? config.slides.filter((s) => s.id === args.slide)
    : config.slides;

  if (slides.length === 0) {
    throw new Error(`No slide matched --slide=${args.slide}`);
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(outputDir, '.tmp-'));

  try {
    console.log(`\nUsing browser: ${browser}`);

    for (const presetKey of presetKeys) {
      const preset = config.presets[presetKey];
      const presetOutDir = path.join(outputDir, presetKey);
      fs.mkdirSync(presetOutDir, { recursive: true });
      console.log(`\nRendering ${preset.label} (${preset.width}x${preset.height}) -> ${path.relative(process.cwd(), presetOutDir)}`);

      const sheetItems = [];
      for (const slide of slides) {
        const inputPath = resolveInputImage(slide.image);
        const screenshotUri = inputPath ? fileToDataUri(inputPath) : null;
        const html = renderPhoneSlideHtml({
          slide,
          preset,
          brand: config.brand,
          screenshotUri,
          logoUri,
        });
        const outPath = path.join(presetOutDir, `${slide.id}.png`);
        const dims = renderHtmlToPng({
          browser,
          html,
          width: preset.width,
          height: preset.height,
          outPath,
          tmpDir,
        });
        const status = inputPath ? `image: ${path.basename(inputPath)}` : 'template placeholder';
        const dimLabel = dims ? `${dims.width}x${dims.height}` : 'unknown';
        const exact = dims && dims.width === preset.width && dims.height === preset.height ? 'OK' : 'MISMATCH';
        console.log(`  [${exact}] ${slide.id}.png (${dimLabel}, ${status})`);
        sheetItems.push({
          id: slide.id,
          hasRealImage: Boolean(inputPath),
          dataUri: fileToDataUri(outPath),
        });
      }

      if (!args.noSheet && sheetItems.length > 1) {
        const sheetHtml = renderContactSheetHtml({
          presetKey,
          presetLabel: preset.label,
          items: sheetItems,
        });
        const sheetPath = path.join(presetOutDir, '_contact-sheet.png');
        renderHtmlToPng({
          browser,
          html: sheetHtml,
          width: 2240,
          height: 920,
          outPath: sheetPath,
          tmpDir,
        });
        console.log(`  [SHEET] _contact-sheet.png`);
      }
    }

    if ((args.all || args.feature) && config.featureGraphic?.enabled) {
      const fg = config.featureGraphic;
      const inputPath = resolveInputImage(fg.image);
      const screenshotUri = inputPath ? fileToDataUri(inputPath) : null;
      const html = renderFeatureGraphicHtml({
        config: fg,
        brand: config.brand,
        screenshotUri,
        logoUri,
      });
      const outPath = path.join(outputDir, 'google-play-feature-graphic.png');
      const dims = renderHtmlToPng({
        browser,
        html,
        width: fg.width || 1024,
        height: fg.height || 500,
        outPath,
        tmpDir,
      });
      console.log(
        `\nFeature Graphic -> ${path.relative(process.cwd(), outPath)} (${dims?.width}x${dims?.height})`
      );
    }

    console.log('\nDone!');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
