#!/usr/bin/env node
/**
 * Theme drift gate: scripts/tailwind-plugin-preset.mjs must match the host theme
 * in ../readergo/tailwind.config.js. Plugin CSS is compiled with the preset, so a
 * silent difference would give plugin UI different colours, radii, or shadows
 * than the app.
 *
 * CI on this public repo builds without the private host repo checked out, so the
 * check skips when the host is absent. Local builds and any CI job that does
 * check out the host fail on drift.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { darkMode, theme, plugins as presetPlugins } from './tailwind-plugin-preset.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hostConfigPath = path.resolve(root, '../readergo/tailwind.config.js');

if (!fs.existsSync(hostConfigPath)) {
  console.warn('Theme check skipped: sibling host repo not present (../readergo).');
  process.exit(0);
}

const require = createRequire(import.meta.url);
const host = require(hostConfigPath);

const failures = [];

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

if (stableStringify(host.darkMode) !== stableStringify(darkMode)) {
  failures.push(
    `darkMode differs: host ${stableStringify(host.darkMode)} vs preset ${stableStringify(darkMode)}`,
  );
}

if (stableStringify(host.theme) !== stableStringify(theme)) {
  failures.push('theme differs: copy host theme into scripts/tailwind-plugin-preset.mjs');
}

const hostPluginCount = Array.isArray(host.plugins) ? host.plugins.length : 0;
if (hostPluginCount !== presetPlugins.length) {
  failures.push(
    `Tailwind plugin count differs: host ${hostPluginCount} vs preset ${presetPlugins.length}`,
  );
}

if (failures.length > 0) {
  console.error('Theme check failed:');
  for (const line of failures) console.error(`- ${line}`);
  process.exit(1);
}

console.log('Theme check passed (preset matches host tailwind.config.js)');
