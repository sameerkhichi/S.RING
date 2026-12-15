#!/usr/bin/env node
/**
 * Validates App Store & Google Play metadata character limits in listing.json
 * and generates a clean, copy-paste-ready listing.md reference sheet.
 *
 * Usage:
 *   node tools/storeListing/check-copy.mjs
 *   node tools/storeListing/check-copy.mjs --no-write
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const listingPath = path.join(__dirname, 'listing.json');
const mdPath = path.join(__dirname, 'listing.md');
const noWrite = process.argv.includes('--no-write');

const data = JSON.parse(fs.readFileSync(listingPath, 'utf8'));

const checks = [
  { label: 'App Name (iOS / Play)', value: data.appName, max: 30, store: 'iOS & Android' },
  { label: 'Subtitle (iOS)', value: data.subtitle, max: 30, store: 'iOS' },
  { label: 'Promotional Text (iOS)', value: data.promotionalText, max: 170, store: 'iOS' },
  { label: 'Keywords (iOS)', value: data.keywords, max: 100, store: 'iOS' },
  { label: 'Short Description (Play)', value: data.googlePlayShortDescription, max: 80, store: 'Android' },
  { label: 'Full Description (iOS / Play)', value: data.description, max: 4000, store: 'iOS & Android' },
  { label: "What's New (iOS)", value: data.whatsNew, max: 4000, store: 'iOS' },
];

let failed = false;
console.log('\nS.RING Store Listing Character Audit');
console.log('====================================');

const rows = [];
for (const item of checks) {
  const len = [...String(item.value ?? '')].length;
  const remaining = item.max - len;
  const ok = len > 0 && len <= item.max;
  if (!ok) failed = true;
  const status = ok ? 'OK' : len === 0 ? 'EMPTY' : 'OVER';
  const pct = Math.round((len / item.max) * 100);
  console.log(
    `[${status.padEnd(4)}] ${item.label.padEnd(32)} ${String(len).padStart(4)} / ${String(item.max).padEnd(4)} (${String(pct).padStart(3)}%, ${remaining >= 0 ? `${remaining} left` : `${-remaining} over`})`
  );
  rows.push({ ...item, len, remaining, ok, status, pct });
}

// Check keyword hygiene (spaces after commas waste characters, duplicate words with title/subtitle)
const keywordList = String(data.keywords || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);
const titleWords = new Set(
  `${data.appName} ${data.subtitle}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
);
const warnings = [];
if (/,\s+/.test(data.keywords || '')) {
  warnings.push('Keywords contain spaces after commas — remove spaces after commas to maximize the 100-char budget.');
}
for (const kw of keywordList) {
  if (titleWords.has(kw.toLowerCase())) {
    warnings.push(`Keyword "${kw}" already appears in App Name or Subtitle (Apple indexes those automatically).`);
  }
}

if (warnings.length > 0) {
  console.log('\nASO Suggestions:');
  for (const w of warnings) console.log(`  - ${w}`);
} else {
  console.log('\nASO Hygiene: No duplicate keywords or wasted comma spaces detected.');
}

if (!noWrite) {
  const tableRows = rows
    .map(
      (r) =>
        `| ${r.label} | ${r.store} | ${r.len} / ${r.max} | ${r.remaining >= 0 ? `${r.remaining} left` : `**${-r.remaining} OVER**`} | ${r.ok ? 'PASS' : 'FAIL'} |`
    )
    .join('\n');

  const md = `# S.RING — App Store & Google Play Listing Copy

> Auto-generated from \`tools/storeListing/listing.json\` via \`node tools/storeListing/check-copy.mjs\`.
> Edit \`listing.json\` and re-run the script to verify limits and refresh this sheet.

## Character Budget Summary

| Field | Store | Length | Margin | Status |
| --- | --- | --- | --- | --- |
${tableRows}

---

## Core Metadata

### App Name (\`${[...data.appName].length}/30\`)
\`\`\`text
${data.appName}
\`\`\`

### Subtitle — iOS (\`${[...data.subtitle].length}/30\`)
\`\`\`text
${data.subtitle}
\`\`\`

### Promotional Text — iOS (\`${[...data.promotionalText].length}/170\`)
*Can be updated in App Store Connect at any time without submitting a new binary.*
\`\`\`text
${data.promotionalText}
\`\`\`

### Keywords — iOS (\`${[...data.keywords].length}/100\`)
*Comma-separated with no spaces after commas; words already in App Name and Subtitle are intentionally omitted.*
\`\`\`text
${data.keywords}
\`\`\`

### Short Description — Google Play (\`${[...data.googlePlayShortDescription].length}/80\`)
\`\`\`text
${data.googlePlayShortDescription}
\`\`\`

### Categories & Links
- **Primary Category:** ${data.category.primary}
- **Secondary Category:** ${data.category.secondary}
- **Support URL:** ${data.urls.support}
- **Marketing URL:** ${data.urls.marketing}
- **Privacy Policy URL:** ${data.urls.privacyPolicy}
- **Copyright:** ${data.copyright}

---

## Full Description (\`${[...data.description].length}/4000\`)

\`\`\`text
${data.description}
\`\`\`

---

## What's New — Version ${data.version} (\`${[...data.whatsNew].length}/4000\`)

\`\`\`text
${data.whatsNew}
\`\`\`

---

## App Review Notes (App Store Connect)

\`\`\`text
${data.appReviewNotes}
\`\`\`

## App Privacy Nutrition Label Guidance

- **Data Collected:** ${data.privacyLabels.dataCollected}
- **Data Linked to You:** ${data.privacyLabels.dataLinkedToYou}
- **Data Used to Track You:** ${data.privacyLabels.dataUsedToTrackYou}
- **Notes:** ${data.privacyLabels.notes}
`;

  fs.writeFileSync(mdPath, md, 'utf8');
  console.log(`\nUpdated ${path.relative(process.cwd(), mdPath)}`);
}

if (failed) {
  console.error('\nERROR: One or more store fields exceed their character limit.');
  process.exit(1);
}
