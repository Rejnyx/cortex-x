#!/usr/bin/env node
/*
 * designer / side-by-side.cjs: reference on the left, build on the right, one image per shot.
 * The pairs are what the fresh-context critics score (references/reference-critic.md).
 *
 *   node side-by-side.cjs --ref <url|page.html|image|dir> [--ref ...] --build <url|page.html> --out <dir>
 *                         [--shots 4] [--mobile] [--w 1440 --h 900]
 *
 * A page (reference or build) is shot at --shots evenly spaced scroll positions, top to bottom.
 * Images given as --ref (files, or a directory of them) are used as they are, picked evenly.
 * Shot i of the reference pairs with shot i of the build. Pages load with reduced motion, so
 * scroll reveals are already shown. Writes <out>/pair-01.png ... and the raw shots in <out>/shots/.
 *
 * Playwright is resolved from PLAYWRIGHT_DIR, then from the current project, like cisty-navrh/measure.cjs.
 */
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

function loadPlaywright() {
  const fromCwd = () => require.resolve('playwright', { paths: [process.cwd()] });
  const candidates = [process.env.PLAYWRIGHT_DIR, fromCwd, 'playwright'].filter(Boolean);
  for (const c of candidates) { try { return require(typeof c === 'function' ? c() : c); } catch (e) { /* next */ } }
  throw new Error('Playwright not found. Set PLAYWRIGHT_DIR to a node_modules/playwright folder.');
}

const args = process.argv.slice(2);
const all = (name) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []));
const opt = (name, def) => all(name)[0] ?? def;
const refs = all('--ref'), build = opt('--build'), out = opt('--out');
if (!refs.length || !build || !out) {
  console.error('Usage: node side-by-side.cjs --ref <url|page|image|dir> --build <url|page> --out <dir> [--shots 4] [--mobile]');
  process.exit(2);
}
const mobile = args.includes('--mobile');
const W = +opt('--w', mobile ? 390 : 1440), H = +opt('--h', mobile ? 844 : 900);
const SHOTS = Math.max(1, +opt('--shots', 4));
const IMG = /\.(png|jpe?g|webp)$/i;

const toUrl = (t) => (/^(https?|file):/.test(t) ? t : pathToFileURL(path.resolve(t)).href);
const pickEven = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, n - 1))]));

async function shootPage(ctx, target, prefix, dir) {
  const page = await ctx.newPage();
  // a page that never goes network-idle (analytics, polling) is still shot once loaded; a failed load is an error
  await page.goto(toUrl(target), { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => {
    if (e.name !== 'TimeoutError') throw e;
    return page.waitForLoadState('load');
  });
  await page.waitForTimeout(800);
  // walk the page once so lazy images and scroll-driven states load before the shots
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += H) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(120); }
  const max = Math.max(0, (await page.evaluate(() => document.documentElement.scrollHeight)) - H);
  const files = [];
  for (let i = 0; i < SHOTS; i++) {
    const y = SHOTS === 1 ? 0 : Math.round((i * max) / (SHOTS - 1));
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(700);
    const f = path.join(dir, `${prefix}-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: f });
    files.push(f);
  }
  await page.close();
  return files;
}

(async () => {
  const shotsDir = path.join(out, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const pairs = [];
  try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: 'reduce', isMobile: mobile, hasTouch: mobile });

  let refShots;
  const images = refs.flatMap((r) => (fs.existsSync(r) && fs.statSync(r).isDirectory()
    ? fs.readdirSync(r).filter((f) => IMG.test(f)).sort().map((f) => path.join(r, f))
    : IMG.test(r) ? [r] : []));
  if (images.length) refShots = pickEven(images, SHOTS);
  else refShots = await shootPage(ctx, refs[0], 'ref', shotsDir);
  const buildShots = await shootPage(ctx, build, 'build', shotsDir);

  // compose: a plain page with both shots at the same width, labels above, then one screenshot
  const colW = mobile ? 390 : 800;
  const page = await ctx.newPage();
  await page.setViewportSize({ width: colW * 2 + 72, height: 900 });
  for (let i = 0; i < Math.min(refShots.length, buildShots.length); i++) {
    const html = `<!doctype html><meta charset="utf-8"><style>
      body{margin:0;background:#16181d;font:600 15px/1.2 system-ui,sans-serif;color:#cfd3dc}
      .row{display:flex;gap:24px;padding:24px;width:max-content}
      figure{margin:0;width:${colW}px} figcaption{margin:0 0 8px;letter-spacing:.04em}
      img{display:block;width:100%;border-radius:6px}</style>
      <div class="row"><figure><figcaption>REFERENCE</figcaption><img src="${toUrl(refShots[i])}"></figure>
      <figure><figcaption>BUILD</figcaption><img src="${toUrl(buildShots[i])}"></figure></div>`;
    const tmp = path.join(out, '_pair.html');
    fs.writeFileSync(tmp, html);
    try {
      await page.goto(toUrl(tmp));
      await page.waitForFunction(() => [...document.images].every((im) => im.complete));
      // `complete` is also true for an image that failed to load
      if (await page.evaluate(() => [...document.images].some((im) => !im.naturalWidth))) throw new Error(`a shot failed to load in pair ${i + 1}`);
      const f = path.join(out, `pair-${String(i + 1).padStart(2, '0')}.png`);
      await page.locator('.row').screenshot({ path: f });
      pairs.push(f);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  } finally {
    await browser.close();
  }
  console.log(`${pairs.length} pairs (${mobile ? 'mobile' : 'desktop'} ${W}x${H}) in ${path.resolve(out)}`);
  pairs.forEach((p) => console.log('  ' + path.resolve(p)));
})().catch((e) => { console.error(e.message || e); process.exit(1); });
