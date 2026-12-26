// Fails the build when the published site names a customer, a third person or the owner's own server.
// The blocked terms are stored as SHA-256 hashes so this public file does not repeat them.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BLOCKED = new Set([
  'e5d79d74b314ed1ee6690b961c79b4d3696527ab61238ea2f2cfb462d5ada1c9',
  '1262ab15de6fcea7352bb21c86ea0c4ca216eb4ca69995844e3316846078d7f5',
  '69867a9d292824cadaea104b03662c47a317119e1f4fd7c73c41903e6d3bd7c2',
  'bd6ed38115863c50aa4767314145db9229db475fd8a79d150b6d18007ea68b1a',
  '86f01fd6eb7b42c4cd4a7a974341b56dd31c85b4f03a610242610c94abed1ce9',
  '357c7c1dbc0cd08e8651eb2217a8952b1b9ab38ab98d2acb0f3a027007d5242d',
]);
const sha = (s) => createHash('sha256').update(s).digest('hex');

// Words (camelCase split apart) plus the last two labels of every host name.
export function blockedTerms(text) {
  const words = text.replace(/([a-zäöü])([A-ZÄÖÜ])/g, '$1 $2').toLowerCase().match(/[a-zäöüß]+/g) ?? [];
  const domains = (text.toLowerCase().match(/(?:[a-z0-9-]+\.)+[a-z]{2,}/g) ?? []).map((h) => h.split('.').slice(-2).join('.'));
  return [...new Set([...words, ...domains])].filter((t) => BLOCKED.has(sha(t)));
}

// Screenshots are images and are not covered; look at new ones before committing them.
export function checkSite(dir) {
  const hits = [];
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    if (!/\.(html|yaml|css|svg)$/.test(f)) continue;
    const found = blockedTerms(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (found.length) hits.push(`${f}: ${found.join(', ')}`);
  }
  return hits;
}
