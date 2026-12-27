// Browser test of the built site (docs-site/dist): start page and one documentation page in every engine, width and
// colour scheme, plus all internal links and anchors. Usage: node build.mjs && node check.mjs
//   PLAYWRIGHT=<path to playwright/index.mjs> if the package is not installed here, ENGINES=chromium,
//   SHOTS=<folder> for full page screenshots, SITE_URL=https://…/ to test the published site.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const playwright = await import(process.env.PLAYWRIGHT || 'playwright');
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const failures = [];
const report = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}: ${error.message.slice(0, 600)}`);
  }
};

await report('internal links and anchors', () => {
  const pages = fs.readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
  const ids = new Map(pages.map((f) => [f, new Set([...fs.readFileSync(path.join(dist, f), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  const dead = [];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(dist, page), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      if (/^(https?:|mailto:|data:|\/todo\/)/.test(url)) continue;
      if (url === '#' || url === '') { if (page === 'index.html') dead.push(`${page} -> "${url}"`); continue; }
      const [file, anchor] = url.split('?')[0].split('#');
      const target = file ? path.posix.normalize(path.posix.join(path.posix.dirname(page), file)) : page;
      if (!fs.existsSync(path.join(dist, target))) dead.push(`${page} -> ${url}`);
      else if (page === 'index.html' && anchor && !ids.get(target)?.has(anchor)) dead.push(`${page} -> ${url}`);
    }
  }
  assert.deepEqual(dead, []);
});

let base = process.env.SITE_URL;
let server;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  server = http.createServer((req, res) => {
    const file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(dist) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
}

const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

// Nothing sticks out of the window or is cut off inside its own box.
const cutOff = () => [...document.querySelectorAll('h1,h2,h3,p,a,button,b,li,span,label,small,strong')]
  .filter((el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || el.closest('pre,.tablewrap,.skip,.nav:not(.open)')) return false;
    const spills = el.clientWidth && el.scrollWidth > el.clientWidth + 1;
    return box.right > innerWidth + 1 || box.left < -1 || spills;
  })
  .map((el) => `${el.tagName} ${el.textContent.trim().slice(0, 40)}`);

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

async function check(browser, engine, width, scheme) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`script: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()}: ${r.url()}`));
  page.on('request', (r) => !r.url().startsWith('data:') && !r.url().startsWith(base) && problems.push(`foreign: ${r.url()}`));

  await page.goto(base, { waitUntil: 'load' });
  await settle(page);
  assert.equal(await page.title(), 'Todolino');
  assert.equal(await page.locator('h1').innerText(), 'Agenten bauen. Du entscheidest.');
  assert.match(await page.locator('body').innerText(), /Noch nicht für den Echtbetrieb freigegeben/);
  assert.equal(await page.locator('#p.d').count(), scheme === 'dark' ? 1 : 0, 'colour scheme');
  await page.locator('#a').click();
  assert.match(await page.locator('#who').innerText(), /Deine Antwort/);
  await page.getByRole('button', { name: 'Lesen' }).click();
  assert.equal(await page.locator('#can .on').count(), 1, 'rights switch');
  assert.deepEqual(await page.evaluate(cutOff), [], 'start page cut off');
  if (shots) {
    await page.reload({ waitUntil: 'load' });
    await settle(page);
    await page.screenshot({ path: path.join(shots, `todolino-${engine}-${width}-${scheme}.png`), fullPage: true });
  }

  await page.getByRole('link', { name: 'Dokumentation' }).click();
  await page.waitForLoadState('load');
  await settle(page);
  assert.equal(await page.locator('h1').first().innerText(), 'Schnellstart');
  const font = await page.evaluate(() => [...document.fonts].some((f) => f.family.replaceAll('"', '') === 'G' && f.status === 'loaded'));
  assert.ok(font, 'documentation uses the font of the start page');
  assert.deepEqual(await page.evaluate(cutOff), [], 'documentation cut off');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'documentation scrolls sideways');
  const small = await page.locator('.top a, .top button, summary, .foot a').evaluateAll((els) => els
    .filter((el) => el.getBoundingClientRect().height && el.getBoundingClientRect().height < 43.5)
    .map((el) => `${el.textContent.trim()}: ${Math.round(el.getBoundingClientRect().height)}px`));
  assert.deepEqual(small, [], 'touch targets below 44px');
  if (width < 1280) {
    const tight = await page.locator('.toc a').evaluateAll((els) => els
      .filter((el) => el.getBoundingClientRect().height < 43.5)
      .map((el) => `${el.textContent.trim()}: ${Math.round(el.getBoundingClientRect().height)}px`));
    assert.deepEqual(tight, [], 'contents links below 44px on phone and tablet');
  }
  if (shots) await page.screenshot({ path: path.join(shots, `todolinodocs-${engine}-${width}-${scheme}.png`) });

  assert.deepEqual(problems, []);
  await context.close();
}

for (const engine of (process.env.ENGINES || 'chromium,firefox,webkit').split(',')) {
  const browser = await playwright[engine].launch();
  for (const width of [360, 728, 1280]) {
    for (const scheme of ['light', 'dark']) await report(`${engine} ${width} ${scheme}`, () => check(browser, engine, width, scheme));
  }
  await browser.close();
}
server?.close();
if (failures.length) process.exit(1);
