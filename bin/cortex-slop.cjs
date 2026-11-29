#!/usr/bin/env node
/**
 * cortex-slop: finds AI-slop patterns in prose before anyone else reads it.
 *
 *   cortex-slop <file>...          check files (md, html, txt, locale json; anything else as plain text)
 *   echo "text" | cortex-slop -    check stdin (a Discord message, an e-mail draft, a reply)
 *
 * Exit 0 = clean, 1 = findings, 2 = usage. Rules and the why: standards/writing.md.
 */
'use strict';
const fs = require('fs');
const path = require('path');

function loadLib() {
  const candidates = [
    path.join(__dirname, '..', 'shared', 'hooks', '_lib', 'slop.cjs'), // source checkout
    path.join(__dirname, '..', 'hooks', '_lib', 'slop.cjs'), // installed: ~/.claude/shared/bin
  ];
  for (const c of candidates) if (fs.existsSync(c)) return require(c);
  throw new Error('slop.cjs not found next to cortex-slop');
}

function main(argv) {
  const { check, format } = loadLib();
  const args = argv.slice(2);
  const help = args.includes('-h') || args.includes('--help');
  if (!args.length || help) {
    process.stdout.write('cortex-slop <file>... | cortex-slop -  (stdin)\n');
    return help ? 0 : 2;
  }
  let found = 0;
  for (const a of args) {
    let text;
    try {
      text = a === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(a, 'utf8');
    } catch (e) {
      process.stderr.write(`cortex-slop: cannot read ${a}: ${e.code || e.message}\n`);
      return 2;
    }
    const hits = check(text);
    found += hits.length;
    if (hits.length) process.stdout.write(format(hits, a === '-' ? 'stdin' : a, 50) + '\n');
  }
  if (!found) process.stdout.write('bez nálezů\n');
  return found ? 1 : 0;
}

if (require.main === module) process.exit(main(process.argv));
module.exports = { main };
