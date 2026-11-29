// archiv.test.cjs — knowledge archive (shared/hooks/_lib/archiv.cjs).
//
// Contract: a Write/Edit of a research file rebuilds research/INDEX.md and commits; a Write/Edit of a
// memory file mirrors that project's memory into pamet/<projekt>/ and commits; the mirror never
// deletes; anything else is ignored. David 9. 11. 2026: "ať nikdy nic nepřijdeme".

'use strict';

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const archiv = require('../../../shared/hooks/_lib/archiv.cjs');
const maGit = spawnSync('git', ['--version']).status === 0;

describe('archiv', () => {
  let tmp, o;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'archiv-'));
    o = { cortex: path.join(tmp, 'cortex'), projects: path.join(tmp, 'projects') };
    fs.mkdirSync(path.join(o.cortex, 'research'), { recursive: true });
    fs.mkdirSync(path.join(o.projects, 'proj-a', 'memory'), { recursive: true });
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('druh: research, memory, index and anything else', () => {
    assert.deepEqual(archiv.druh(path.join(o.cortex, 'research', 'x-2026-11-09.md'), o).typ, 'reserse');
    assert.equal(archiv.druh(path.join(o.cortex, 'research', 'INDEX.md'), o), null);
    assert.deepEqual(archiv.druh(path.join(o.projects, 'proj-a', 'memory', 'MEMORY.md'), o), { typ: 'pamet', projekt: 'proj-a' });
    assert.equal(archiv.druh(path.join(o.projects, 'proj-a', 'abc.jsonl'), o), null);
    assert.equal(archiv.druh(path.join(tmp, 'jinde', 'PROGRESS.md'), o), null);
    assert.equal(archiv.druh('', o), null);
  });

  test('rejstrik: title from the first heading, date from the name, newest first', () => {
    fs.writeFileSync(path.join(o.cortex, 'research', 'kosik-2026-11-09.md'), '# Košík | checkout\n\ntext');
    fs.writeFileSync(path.join(o.cortex, 'research', 'stara-2026-10-01.md'), 'bez nadpisu');
    fs.mkdirSync(path.join(o.cortex, 'research', 'prepisy'));
    fs.writeFileSync(path.join(o.cortex, 'research', 'prepisy', 'a.txt'), 'a');
    assert.equal(archiv.rejstrik(o), 3);
    const idx = fs.readFileSync(path.join(o.cortex, 'research', 'INDEX.md'), 'utf8');
    assert.match(idx, /\| 2026-11-09 \| Košík \/ checkout \| \[kosik-2026-11-09\.md\]\(kosik-2026-11-09\.md\) \|/);
    assert.match(idx, /složka, 1 souborů/);
    assert.ok(idx.indexOf('kosik-2026-11-09') < idx.indexOf('stara-2026-10-01'), 'newest first');
  });

  test('zrcadli: copies new and changed files, never deletes in the archive', () => {
    const m = path.join(o.projects, 'proj-a', 'memory');
    fs.writeFileSync(path.join(m, 'a.md'), 'v1');
    assert.equal(archiv.zrcadli('proj-a', o), 1);
    assert.equal(archiv.zrcadli('proj-a', o), 0, 'unchanged file is not copied again');
    fs.rmSync(path.join(m, 'a.md'));
    archiv.zrcadli('proj-a', o);
    assert.equal(fs.readFileSync(path.join(o.cortex, 'pamet', 'proj-a', 'a.md'), 'utf8'), 'v1');
  });

  test('zaznamenej: commits research and memory, ignores other files', { skip: !maGit }, () => {
    const r = path.join(o.cortex, 'research', 'tema-2026-11-09.md');
    fs.writeFileSync(r, '# Téma\n');
    assert.equal(archiv.zaznamenej(r, o), true);
    const m = path.join(o.projects, 'proj-a', 'memory', 'b.md');
    fs.writeFileSync(m, 'pamet');
    assert.equal(archiv.zaznamenej(m, o), true);
    assert.equal(archiv.zaznamenej(path.join(tmp, 'jinde.md'), o), false);
    const log = spawnSync('git', ['-C', o.cortex, 'log', '--format=%s'], { encoding: 'utf8' }).stdout;
    assert.match(log, /reserse: tema-2026-11-09\.md/);
    assert.match(log, /pamet proj-a: b\.md/);
    const files = spawnSync('git', ['-C', o.cortex, 'ls-files'], { encoding: 'utf8' }).stdout;
    assert.match(files, /research\/INDEX\.md/);
    assert.match(files, /pamet\/proj-a\/b\.md/);
  });
});
