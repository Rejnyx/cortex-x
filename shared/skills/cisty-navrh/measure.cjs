#!/usr/bin/env node
/*
 * cisty-navrh / measure.cjs: counts what a person actually sees on each screen and checks it
 * against hard budgets. "Je to přeplácané" becomes a number with a limit.
 *
 *   node measure.cjs <url-or-file> [--slides ".slide"] [--w 1440 --h 900] [--mobile] [--json out.json]
 *                    [--storage key=value]   (e.g. a saved cookie choice, so the first screen is what a returning visitor sees)
 *
 * Without --slides the page is cut into viewport-high screens. With --slides each matching
 * element is one screen (a deck). Exit code 1 when any screen breaks a budget.
 *
 * Playwright is resolved from PLAYWRIGHT_DIR (a node_modules/playwright folder of any project),
 * then from the current project, so the skill does not need its own node_modules.
 */
const path = require('path');
const fs = require('fs');

function loadPlaywright() {
  const fromCwd = () => require.resolve('playwright', { paths: [process.cwd()] });
  const candidates = [process.env.PLAYWRIGHT_DIR, fromCwd, 'playwright'].filter(Boolean);
  for (const c of candidates) { try { return require(typeof c === 'function' ? c() : c); } catch (e) { /* next */ } }
  throw new Error('Playwright nenalezen. Nastav PLAYWRIGHT_DIR na složku node_modules/playwright.');
}

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; };
const has = (name) => args.includes(name);
const VALUE_FLAGS = ['--slides', '--w', '--h', '--json', '--storage'];
let target = args.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
if (!target) { console.error('Použití: node measure.cjs <url-nebo-soubor> [--slides ".slide"] [--mobile] [--json out.json]'); process.exit(2); }
if (!/^https?:|^file:/.test(target)) target = 'file:///' + path.resolve(target).replace(/\\/g, '/');
const mobile = has('--mobile');
const W = +(opt('--w', mobile ? 390 : 1440)), H = +(opt('--h', mobile ? 844 : 900));
const slides = opt('--slides', null);

/* Budgets. Source of each number: SKILL.md, section "Tvrdé limity". Slide = one screen of a deck,
   screen = one viewport of a page. Hero = the first screen of a page. */
const B = {
  slide: { words: 20, elements: 5, sizes: 3 },
  hero: { words: 25, elements: 6, sizes: 4, ctas: 1 },
  screen: { words: 60, elements: 10, sizes: 4 },
  footer: { words: 120, elements: 12, sizes: 3 },
  /* 8 text colours: a page with light AND dark grounds needs text, muted text and accent on each, plus the button label. */
  page: { sizes: 5, colors: 8, families: 2, words: 300, sentence: 25 },
};

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  let result;
  try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const storage = opt('--storage', null);
  if (storage) { const [k, ...v] = storage.split('='); await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} }, [k, v.join('=')]); }
  const page = await ctx.newPage();
  await page.goto(target, { waitUntil: 'networkidle', timeout: 60000 });
  await page.addStyleTag({ content: '*{scroll-behavior:auto!important;transition:none!important;animation:none!important}' });
  await page.waitForTimeout(400);

  result = await page.evaluate(({ slides, H }) => {
    const vis = (el) => { const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const transparent = (c) => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
    /* A "visual element" is anything the eye has to parse as a separate thing: a box with its own
       fill, border or shadow, a button, a field, an image, an icon. Plain text is counted as words. */
    function isElement(el) {
      const tag = el.tagName;
      if (['IMG', 'VIDEO', 'CANVAS', 'INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) return true;
      if (tag === 'svg') { if (el.parentElement && el.parentElement.closest('button, a')) return false; const r = el.getBoundingClientRect(); return r.width >= 14 && r.height >= 14; } /* an icon inside a button is part of that one control */
      if (tag === 'A' && el.getAttribute('href')) { const s = getComputedStyle(el); if (!transparent(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0) return true; }
      const s = getComputedStyle(el);
      const parentBg = el.parentElement ? getComputedStyle(el.parentElement).backgroundColor : '';
      const ownFill = !transparent(s.backgroundColor) && s.backgroundColor !== parentBg;
      const border = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s['border' + k + 'Width']) > 0 && !transparent(s['border' + k + 'Color'])).length >= 3;
      const shadow = s.boxShadow && s.boxShadow !== 'none';
      return ownFill || border || shadow;
    }
    function measure(root, top, bottom) {
      const inBand = (r) => r.bottom > top + 4 && r.top < bottom - 4;
      let words = 0, longest = 0; const sizes = new Set(); const colors = new Set(); const fams = new Set();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const t = walker.currentNode; const p = t.parentElement; if (!p || !vis(p)) continue;
        if (p.closest('script,style,noscript,[aria-hidden="true"]')) continue;
        if (p.closest('details:not([open])') && !p.closest('summary')) continue; /* folded detail is one tap away, not on the screen */
        const txt = t.textContent.trim(); if (!txt) continue;
        const range = document.createRange(); range.selectNodeContents(t); const r = range.getBoundingClientRect();
        if (!inBand({ top: r.top + scrollY, bottom: r.bottom + scrollY })) continue;
        words += txt.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
        for (const sent of txt.split(/[.!?…]+\s/)) longest = Math.max(longest, sent.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length);
        const s = getComputedStyle(p); sizes.add(Math.round(parseFloat(s.fontSize))); colors.add(s.color); fams.add(s.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      }
      let elements = 0, ctas = 0;
      root.querySelectorAll('*').forEach((el) => {
        if (!vis(el) || (el.closest('details:not([open])') && !el.closest('summary'))) return; const r = el.getBoundingClientRect(); const box = { top: r.top + scrollY, bottom: r.bottom + scrollY };
        if (!inBand(box)) return;
        if (box.bottom - box.top > (bottom - top) * 0.92 && r.width > innerWidth * 0.9) return; /* section backgrounds are the ground, not an element */
        if (el.closest('header, nav') && !root.matches('header,nav')) return; /* site chrome counted once, not per screen */
        if (isElement(el)) elements++;
        /* A call to action is a link or button with its OWN fill (differs from what it sits on) and
           button height. White option chips on a white card are choices, not calls to action. */
        const s = getComputedStyle(el); const pb = el.parentElement ? getComputedStyle(el.parentElement).backgroundColor : '';
        if ((el.tagName === 'A' || el.tagName === 'BUTTON') && !transparent(s.backgroundColor) && s.backgroundColor !== pb && s.backgroundColor !== 'rgb(255, 255, 255)' && r.height >= 40) ctas++;
      });
      return { words, longest, elements, sizes: [...sizes].sort((a, b) => a - b), colors: colors.size, families: [...fams], ctas };
    }
    const out = [];
    if (slides) {
      document.querySelectorAll(slides).forEach((el, i) => {
        const r = el.getBoundingClientRect(); const top = r.top + scrollY; const bottom = top + Math.min(r.height, H);
        out.push({ name: el.id || el.dataset.title || 'slide-' + (i + 1), kind: 'slide', ...measure(el, top, bottom) });
      });
    } else {
      /* The footer carries legal data (operator, IČO, disclaimers) and gets its own budget instead of
         being judged as a content screen. Screens stop where the footer starts. */
      const foot = document.querySelector('body > footer, footer.site, body footer:last-of-type');
      const footTop = foot ? foot.getBoundingClientRect().top + scrollY : document.documentElement.scrollHeight;
      for (let y = 0, i = 0; y < footTop - 40; y += H, i++) out.push({ name: 'obrazovka-' + (i + 1), kind: i === 0 ? 'hero' : 'screen', ...measure(document.body, y, Math.min(y + H, footTop)) });
      if (foot) { const r = foot.getBoundingClientRect(); out.push({ name: 'paticka', kind: 'footer', ...measure(foot, r.top + scrollY, r.bottom + scrollY) }); }
    }
    const all = measure(document.body, 0, document.documentElement.scrollHeight);
    const foot = slides ? null : document.querySelector('body > footer, footer.site, body footer:last-of-type');
    const footWords = foot ? measure(foot, 0, document.documentElement.scrollHeight).words : 0;
    return { screens: out, page: { sizes: all.sizes, colors: all.colors, families: all.families, words: all.words - footWords, longest: all.longest } };
  }, { slides, H });
  } finally {
    await browser.close();
  }

  let fails = 0;
  const row = (s) => {
    const b = B[s.kind]; const bad = [];
    if (s.words > b.words) bad.push(`slov ${s.words}/${b.words}`);
    if (s.elements > b.elements) bad.push(`prvků ${s.elements}/${b.elements}`);
    if (s.sizes.length > b.sizes) bad.push(`velikostí písma ${s.sizes.length}/${b.sizes}`);
    if (b.ctas !== undefined && s.ctas > b.ctas) bad.push(`tlačítek ${s.ctas}/${b.ctas}`);
    if (bad.length) fails++;
    console.log(`${bad.length ? 'FAIL' : 'OK  '}  ${s.name.padEnd(18)} slov ${String(s.words).padStart(3)}  prvků ${String(s.elements).padStart(3)}  písmo ${s.sizes.join('/')}${bad.length ? '   ← ' + bad.join(', ') : ''}`);
  };
  console.log(`\n${target}  (${W}×${H}${mobile ? ', mobil' : ''})\n${'='.repeat(74)}`);
  result.screens.forEach(row);
  const p = result.page; const pb = [];
  if (p.sizes.length > B.page.sizes) pb.push(`velikostí písma na stránce ${p.sizes.length}/${B.page.sizes}`);
  if (p.colors > B.page.colors) pb.push(`barev textu ${p.colors}/${B.page.colors}`);
  if (p.families.length > B.page.families) pb.push(`rodin písma ${p.families.length}/${B.page.families} (${p.families.join(', ')})`);
  if (!slides && p.words > B.page.words) pb.push(`slov na stránce bez patičky ${p.words}/${B.page.words}`);
  if (p.longest > B.page.sentence) pb.push(`nejdelší věta ${p.longest}/${B.page.sentence} slov`);
  if (pb.length) fails++;
  console.log(`${'-'.repeat(74)}\n${pb.length ? 'FAIL' : 'OK  '}  celá stránka: ${p.words} slov (bez patičky), nejdelší věta ${p.longest}, písmo ${p.sizes.join('/')}, ${p.colors} barev textu, rodiny ${p.families.join(', ')}${pb.length ? '   ← ' + pb.join(', ') : ''}`);
  console.log(`\n→ ${fails ? fails + '× PŘES LIMIT' : 'V LIMITU'}\n`);
  const jsonOut = opt('--json', null); if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(result, null, 2));
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(2); });
