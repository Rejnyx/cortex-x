'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { check, format, isProseFile } = require('../../shared/hooks/_lib/slop.cjs');

const ids = (text) => check(text).map((h) => h.id);

test('catches the contrast framings, Czech and English', () => {
  assert.ok(ids('Nejde jen o školení. Jde o změnu práce.').includes('nejde-jen-o'));
  assert.ok(ids('AI je nejen nástroj, ale partner.').includes('nejen-ale'));
  assert.ok(ids('Katalog variant, žádná šablona přes kopírák, jen čistý kód.').includes('zadne-jen'));
  assert.ok(ids("It's not a price increase. It's a betrayal.").includes('its-not-its'));
  assert.ok(ids('This is not just a tool but a partner.').includes('not-just-but'));
});

test('catches the onboarding map texts David called slop (31. 10. 2026)', () => {
  assert.ok(ids('Onboarding klienta: celá pipeline na jednom místě').includes('cz-buzz'));
  assert.ok(ids('Tohle je uzavřený kruh celé automatizace.').includes('cz-buzz'));
});

test('catches openers, epiphanies, buzzwords and chat phrases', () => {
  assert.ok(ids('V dnešní době je AI všude.').includes('cz-filler'));
  assert.ok(ids('Hotovo. Samozřejmě, funguje to.').includes('cz-starter'));
  assert.ok(ids('Potvrdilo mi to jednu věc.').includes('cz-epiphany'));
  assert.ok(ids('Posuneme vaši práci na další úroveň.').includes('cz-buzz'));
  assert.ok(ids('Let me know if you need more. I hope this helps.').includes('en-chat'));
  assert.ok(ids("Let's delve into the vibrant tapestry.").includes('en-vocab'));
  assert.ok(ids('Moreover, it works.').includes('en-transition'));
});

test('catches punctuation and format tells', () => {
  assert.ok(ids('Pipeline jede\u2014a rychle.').includes('em-dash'));
  assert.ok(ids('Výsledek? Rychlost.').includes('qa-trick'));
  assert.ok(ids('- \u{1F680} rychlejší start').includes('emoji-bullet'));
  assert.ok(ids('Zkusili jsme to. Brutální. Tečka. Konec.').includes('one-word'));
});

test('stays quiet on plain, specific Czech and on legit dashes', () => {
  const clean = [
    'Bannery 1920×600, 400×500 a 1024×500 z fotky klienta.',
    'Otevřeno Po–Pá 11:00–20:45, rozvoz do 2–3 dnů.',
    'Screeny pro Google Play v orientaci landscape.',
    'Volá podpora nebo obchod, ne Claude.',
    'Hotovo.',
    'Klient vybere návrh a připíše připomínky k fotkám.',
  ].join('\n');
  assert.deepStrictEqual(check(clean), []);
});

test('ignores code, URLs and opted-out files; keeps UI strings in scripts', () => {
  assert.deepStrictEqual(check('```\nconst a = b \u2014 c;\n```\nhttps://x.cz/v-dnesni-dobe'), []);
  assert.deepStrictEqual(check('<!-- slop-check: off -->\nNejde jen o školení.'), []);
  const html = '<script>const T = { t: "Žádná šablona přes kopírák, jen kód.", who: "Automaticky" };</script>';
  assert.deepStrictEqual(ids(html), ['zadne-jen']);
  assert.deepStrictEqual(check('<script>const a = ["Automaticky", "David", "Podpora"];</script>'), []);
});

test('reports lines and a capped list', () => {
  const hits = check('ok\nNejde jen o to.');
  assert.strictEqual(hits[0].line, 2);
  const out = format(check(Array(12).fill('Nejde jen o to.').join('\n')), 'a.md');
  assert.match(out, /^12 nálezů AI slopu v a\.md/);
  assert.match(out, /a 4 dalších/);
});

test('knows which files are prose', () => {
  assert.ok(isProseFile('C:/x/README.md'));
  assert.ok(isProseFile('/x/index.html'));
  assert.ok(isProseFile('/x/src/admin/cs.json'));
  assert.ok(isProseFile('/x/locales/de/common.json'));
  assert.ok(!isProseFile('/x/src/app.ts'));
  assert.ok(!isProseFile('/x/package.json'));
  assert.ok(!isProseFile('/x/node_modules/a/README.md'));
  assert.ok(!isProseFile('C:/Users/d/.claude/projects/p/memory/MEMORY.md'));
  assert.ok(isProseFile('C:/Users/d/.claude/projects/p/memory/feedback-x.md'));
});

test('a markdown list is not a dash aside', () => {
  assert.deepStrictEqual(check('- první bod;\n- druhý bod;\n- třetí bod.'), []);
  assert.ok(ids('Linka jede - když je PC zapnuté - celý den.').includes('dash-aside'));
});

test('a quoted phrase is cited, not said', () => {
  assert.deepStrictEqual(check('Bez korporátních frází („Rád pomohu“, „Skvělá otázka“).'), []);
  assert.deepStrictEqual(check('Never write "I hope this helps" in a document.'), []);
});
