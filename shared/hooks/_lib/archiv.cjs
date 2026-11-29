/**
 * Archive of knowledge that must never get lost.
 *
 * David 9. 11. 2026: "ať nikdy nic nepřijdeme, ty rešerše, a vždy je na co odkazovat a vracet se
 * ke všemu, to platí globálně v celém PC". Before this, 114 research files in ~/.cortex/research had
 * no history and no index, and per-project memory lived only in ~/.claude/projects/<p>/memory
 * (that folder is git-ignored by ~/.claude, so an overwrite or a dropped project folder was final).
 *
 * ~/.cortex is a local git repo. After every Write/Edit (post-tool-use hook):
 *   - a file in ~/.cortex/research/        -> research/INDEX.md is rebuilt (date, title, link);
 *   - a file in ~/.claude/projects/<p>/memory/ -> that memory folder is mirrored to ~/.cortex/pamet/<p>/;
 * and the change is committed. The mirror never deletes: a memory file removed at the source stays
 * in the archive and in git history. Nothing is pushed anywhere.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const SLEDOVANE = ['research', 'pamet', 'projects', 'insights', 'archive', 'r2-verdict'];
const GITIGNORE = [
  '# Archiv znalosti (cortex-x shared/hooks/_lib/archiv.cjs). Denik a stav se meni porad a nejsou znalost.',
  'journal/', 'self-invocations/', 'state.json', '*.jsonl', '*.lock', '',
].join('\n');

function vychozi() {
  return {
    cortex: process.env.CORTEX_DATA_HOME || path.join(os.homedir(), '.cortex'),
    projects: path.join(os.homedir(), '.claude', 'projects'),
  };
}

// Windows paths are case-insensitive and come with either slash.
function uvnitr(file, dir) {
  const rel = path.relative(path.resolve(dir), path.resolve(file));
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : null;
}

/** What kind of knowledge a written file is, or null. */
function druh(file, o = vychozi()) {
  if (!file) return null;
  const r = uvnitr(file, path.join(o.cortex, 'research'));
  if (r) return r.toLowerCase() === 'index.md' ? null : { typ: 'reserse', rel: r };
  const p = uvnitr(file, o.projects);
  if (p) {
    const casti = p.split(/[\\/]/);
    if (casti.length > 2 && casti[1] === 'memory') return { typ: 'pamet', projekt: casti[0] };
  }
  return null;
}

function git(cortex, args) {
  return spawnSync('git', ['-C', cortex, ...args], { encoding: 'utf8', timeout: 8000, windowsHide: true });
}

/** A git killed mid-commit leaves index.lock behind and every later commit fails; a lock older than a minute is stale. */
function odemkni(cortex) {
  const lock = path.join(cortex, '.git', 'index.lock');
  try { if (Date.now() - fs.statSync(lock).mtimeMs > 60000) fs.unlinkSync(lock); } catch { /* no lock */ }
}

function zajistiRepo(cortex) {
  if (!fs.existsSync(path.join(cortex, '.git'))) {
    fs.mkdirSync(cortex, { recursive: true });
    git(cortex, ['init', '-q']);
  }
  const gi = path.join(cortex, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, GITIGNORE);
}

/** Copy one project's memory folder into pamet/<projekt>/; only new or changed files, never deletes. */
function zrcadli(projekt, o = vychozi()) {
  const zdroj = path.join(o.projects, projekt, 'memory');
  const cil = path.join(o.cortex, 'pamet', projekt);
  let n = 0;
  const projdi = (z, c) => {
    let polozky = [];
    try { polozky = fs.readdirSync(z, { withFileTypes: true }); } catch { return; }
    for (const e of polozky) {
      const zs = path.join(z, e.name), cs = path.join(c, e.name);
      if (e.isDirectory()) { projdi(zs, cs); continue; }
      if (!e.isFile()) continue;
      let a;
      try { a = fs.statSync(zs); } catch { continue; } // deleted between readdir and stat
      let b = null; try { b = fs.statSync(cs); } catch { /* novy */ }
      if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) continue;
      fs.mkdirSync(c, { recursive: true });
      fs.copyFileSync(zs, cs);
      n++;
    }
  };
  projdi(zdroj, cil);
  return n;
}

function nadpis(file) {
  try {
    const hlava = fs.readFileSync(file, 'utf8').slice(0, 4000).split('\n');
    const h = hlava.find((l) => /^#\s+\S/.test(l));
    if (h) return h.replace(/^#\s+/, '').trim();
    const n = hlava.find((l) => /^name:\s*\S/.test(l));
    if (n) return n.replace(/^name:\s*/, '').trim();
  } catch { /* */ }
  return '';
}

/** Rebuild research/INDEX.md: one row per file or folder, newest first. */
function rejstrik(o = vychozi()) {
  const dir = path.join(o.cortex, 'research');
  let polozky = [];
  try { polozky = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  const radky = [];
  for (const e of polozky) {
    if (e.name.startsWith('.') || e.name.toLowerCase() === 'index.md') continue;
    const p = path.join(dir, e.name);
    let st;
    try { st = fs.statSync(p); } catch { continue; } // dangling link or deleted mid-scan
    const datum = (e.name.match(/\d{4}-\d{2}-\d{2}/) || [new Date(st.mtimeMs).toISOString().slice(0, 10)])[0];
    let tema;
    if (e.isDirectory()) {
      let n = 0; const pocitej = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) x.isDirectory() ? pocitej(path.join(d, x.name)) : n++; };
      try { pocitej(p); } catch { /* */ }
      tema = `složka, ${n} souborů`;
    } else {
      tema = /\.md$/i.test(e.name) ? nadpis(p) || e.name : e.name;
    }
    radky.push({ datum, tema: tema.replace(/\|/g, '/'), jmeno: e.name, odkaz: e.isDirectory() ? `${e.name}/` : e.name });
  }
  radky.sort((a, b) => (b.datum.localeCompare(a.datum) || a.jmeno.localeCompare(b.jmeno)));
  const out = [
    '# Rejstřík rešerší',
    '',
    'Generuje hook post-tool-use (cortex-x `shared/hooks/_lib/archiv.cjs`) po každém zápisu do této složky,',
    'ručně neupravovat. Historie změn: `git -C ~/.cortex log -- research/<soubor>`. Hledání v textu:',
    '`grep -ril "<pojem>" ~/.cortex/research`.',
    '',
    `Celkem ${radky.length} položek.`,
    '',
    '| Datum | Téma | Soubor |',
    '|---|---|---|',
    ...radky.map((r) => `| ${r.datum} | ${r.tema} | [${r.jmeno}](${encodeURI(r.odkaz)}) |`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'INDEX.md'), out);
  return radky.length;
}

function commit(cortex, zprava) {
  const existuji = SLEDOVANE.filter((d) => fs.existsSync(path.join(cortex, d)));
  odemkni(cortex);
  git(cortex, ['add', '-A', '--', '.gitignore', ...existuji]);
  const r = git(cortex, ['commit', '-q', '-m', zprava]);
  return r.status === 0;
}

/** Hook entry: called with the path Claude just wrote. Fail-silent. */
function zaznamenej(file, o = vychozi()) {
  const d = druh(file, o);
  if (!d) return false;
  zajistiRepo(o.cortex);
  if (d.typ === 'reserse') rejstrik(o);
  else zrcadli(d.projekt, o);
  const jmeno = path.basename(file);
  return commit(o.cortex, d.typ === 'reserse' ? `reserse: ${jmeno}` : `pamet ${d.projekt}: ${jmeno}`);
}

/** Full sync: every memory folder + index + commit. For setup and for a periodic catch-up. */
function vsechno(o = vychozi(), zprava = 'archiv: plna synchronizace') {
  zajistiRepo(o.cortex);
  let n = 0;
  let projekty = [];
  try { projekty = fs.readdirSync(o.projects, { withFileTypes: true }); } catch { /* */ }
  for (const p of projekty) {
    // one unreadable project must not stop the others
    try { if (p.isDirectory() && fs.existsSync(path.join(o.projects, p.name, 'memory'))) n += zrcadli(p.name, o); } catch { /* */ }
  }
  let r = 0;
  try { r = rejstrik(o); } catch { /* commit what was mirrored anyway */ }
  return { zkopirovano: n, rejstrik: r, commit: commit(o.cortex, zprava) };
}

module.exports = { druh, zaznamenej, vsechno, rejstrik, zrcadli };

// Run by post-tool-use in the background, so a slow git never holds up the hook:
//   node archiv.cjs --soubor <path>     one written file
//   node archiv.cjs --vse [message]     full catch-up after a shell edit
if (require.main === module) {
  const [mode, arg] = process.argv.slice(2);
  try {
    if (mode === '--soubor') zaznamenej(arg);
    else if (mode === '--vse') vsechno(undefined, arg || 'archiv: zmena pres shell');
  } catch { /* fail-silent like the hook */ }
}
