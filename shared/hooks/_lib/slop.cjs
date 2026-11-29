/**
 * AI-slop detector for prose (Czech + English). SSOT of the machine check; the rules and the why live in
 * standards/writing.md. Used by the PostToolUse hook (text Claude just wrote into .md/.html/.txt and
 * locale JSON) and by bin/cortex-slop.cjs (any file or stdin: a Discord message, an e-mail draft, a reply).
 *
 * Patterns come from Wikipedia "Signs of AI writing", hardikpandya/stop-slop, nowork-ai/anti-ai-slop-cz and
 * realrossmanngroup/no_ai_slop_writing_rules (research: ~/.cortex/research/ai-slop-text-2026-10-31.md).
 * Each one names the fix, not just the sin. Kept narrow on purpose: a check that cries wolf gets ignored.
 *
 * A file opts out with "slop-check: off" in its first 5 lines (rule docs quote the patterns they ban).
 */
'use strict';

const PATTERNS = [
  // punctuation
  { id: 'em-dash', re: /—/g, msg: 'dlouhá pomlčka: rozděl větu, nebo dej čárku, dvojtečku či závorku' },
  { id: 'dash-aside', re: /(?<=\S)[ \t][–-][ \t][^.\n]{3,80}?[ \t][–-][ \t](?=\S)/g, msg: 'vsuvka mezi pomlčkami: přepiš jako samostatnou větu' },

  // contrast framing ("not X, but Y"): say Y directly
  { id: 'nejen-ale', re: /(?<!\p{L})nejen(?!\p{L})[^.\n]{0,80}(?<!\p{L})ale(?!\p{L})/giu, msg: '„nejen X, ale Y“: řekni rovnou, o co jde' },
  { id: 'nejde-jen-o', re: /(?<!\p{L})nejde\s+(?:jen|jenom|pouze)\s+o(?!\p{L})/giu, msg: '„nejde jen o X“: řekni rovnou Y' },
  { id: 'neni-to-je-to', re: /(?<!\p{L})není\s+to\s+(?:jen\s+)?[^.,\n]{1,40}[,.]\s*(?:je\s+to|ale\s+je)(?!\p{L})/giu, msg: '„není to X, je to Y“: řekni rovnou Y' },
  { id: 'zadne-jen', re: /(?<!\p{L})žádn[áéýí]\s[^.\n]{1,40},\s*(?:jen|prostě|ale)(?!\p{L})/giu, msg: '„žádné X, jen Y“: napiš, co tam je' },
  { id: 'not-just-but', re: /\bnot\s+(?:just|only|merely)\b[^.\n]{0,80}\bbut\b/gi, msg: '"not just X but Y": state Y directly' },
  { id: 'its-not-its', re: /\b(?:it|this|that)(?:'s| is|’s)\s+not\b[^.\n]{0,50}[,.;]\s*(?:it|this|that)(?:'s| is|’s)\b/gi, msg: '"it\'s not X, it\'s Y": state Y directly' },
  { id: 'no-no-just', re: /\bno\s+\w+,\s*no\s+\w+,\s*just\b/gi, msg: '"no X, no Y, just Z": say what it is' },

  // rhetorical Q&A copy trick: "Výsledek? Rychlost." / "The result? Speed."
  { id: 'qa-trick', re: /(?:^|[.!?]\s+)(?:\p{L}+\s){0,2}\p{L}+\?\s+(?:\p{L}+\s){0,4}\p{L}+[.!](?=\s|$)/gmu, msg: 'otázka a odpověď jako reklamní trik: napiš to jako jednu větu' },

  // stock openers, filler, fake conclusions
  { id: 'cz-filler', re: /(?<!\p{L})(?:v dnešní (?:době|rychle|dynamické)|stojí za zmínku|je (?:důležité|třeba) (?:poznamenat|zmínit|si uvědomit)|pojďme se (?:ponořit|podívat)|na konci dne|sečteno a podtrženo|celkově vzato|závěrem lze říci|ať už jste|neváhejte (?:nás |se )?(?:kontaktovat|ozvat))/giu, msg: 'výplňová fráze: začni rovnou věcí' },
  { id: 'cz-starter', re: /(?:^|[.!?]\s+)(?:Určitě|Samozřejmě|Jistě|Bezpochyby|Navíc|Kromě toho|Upřímně řečeno|Skvělá otázka|Dobrá otázka)[,!]/gmu, msg: 'věta začíná vatou: smaž první slovo a začni obsahem' },
  { id: 'cz-epiphany', re: /(?<!\p{L})(?:potvrdilo mi to|otevřelo mi to oči|pravda je taková|a tady je ta|a víte, co je na tom|dovolte mi|tohle je přesně|právě tady se)(?!\p{L})/giu, msg: 'falešné prozření nebo ukazování na vlastní text: dej konkrétní pozorování' },
  { id: 'cz-buzz', re: /(?<!\p{L})(?:posun\p{L}*\s+(?:\p{L}+\s+){0,3}na\s+(?:další|novou|vyšší)\s+úroveň|odemkn\p{L}*\s+(?:\p{L}+\s+){0,2}potenciál|game[- ]?changer|transformační|průlomov\p{L}+|bezprecedentní|špičkov\p{L}+|inovativní|komplexní řešení|přidan\p{L}+ hodnot\p{L}+|synergi\p{L}+|na jednom místě|bezproblémov\p{L}+|bez kompromisů|celý kruh|uzavřený kruh)/giu, msg: 'prázdné marketingové slovo: napiš, co přesně se stane nebo změní' },
  { id: 'cz-hedge', re: /(?<!\p{L})(?:pomáhá zajistit|může potenciálně|v rámci (?:možností|procesu))(?!\p{L})/giu, msg: 'mlžení: buď to platí, nebo ne' },
  { id: 'cz-chat', re: /(?<!\p{L})(?:doufám, že (?:vám|ti) to pomůže|dejte vědět, pokud|dej vědět, kdyby|rád(?:a)? pomohu|neváhej)(?!\p{L})/giu, msg: 'chatovací fráze: patří do chatu, ne do textu' },

  { id: 'en-filler', re: /\b(?:in today'?s (?:fast-paced |digital |modern )?(?:world|age|landscape)|it'?s (?:important|worth) (?:to note|noting)|at the end of the day|look no further|when it comes to|in the realm of|it goes without saying|here'?s (?:the thing|why|what|how)|let'?s (?:dive|break it down)|in summary|in conclusion|whether you'?re)\b/gi, msg: 'filler phrase: start with the point' },
  { id: 'en-transition', re: /(?:^|[.!?]\s+)(?:Furthermore|Moreover|Additionally|That being said|At its core|In essence|Notably|Ultimately),/gm, msg: 'AI transition: use and / but / also, or nothing' },
  { id: 'en-vocab', re: /\b(?:delv(?:e|es|ing)|tapestry|testament to|leverag(?:e|es|ing)|utiliz(?:e|es|ing)|seamless(?:ly)?|cutting-edge|game[- ]changer|unlock(?:s|ing)? (?:the |your )?(?:full )?potential|elevat(?:e|es|ing) your|empower(?:s|ing)?|pivotal|vibrant|bustling|nestled|meticulous(?:ly)?|multifaceted|ever-evolving|navigat(?:e|ing) the)\b/gi, msg: 'AI vocabulary: use the plain word' },
  { id: 'en-hedge', re: /\b(?:helps? (?:to )?ensure|can potentially|may potentially)\b/gi, msg: 'weasel words: it does or it does not' },
  { id: 'en-chat', re: /\b(?:I hope this helps|great question|let me know if|feel free to|happy to help)\b|(?:^|\s)(?:Certainly|Absolutely|Of course)!/gim, msg: 'chat phrase: not for a document' },

  // formatting tells
  { id: 'emoji-bullet', re: /^\s*(?:[-*]\s+)?[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]️?\s/gmu, msg: 'emoji jako odrážka: smaž ho' },
];

// "Hotovo." and "Ano." are fine once; a run of one-word sentences is a pose.
const ONE_WORD = /(?:^|[.!?]\s+)(\p{Lu}\p{Ll}{2,})\.(?=\s|$)/gmu;
const ONE_WORD_MIN = 2;

const PROSE_EXT = /\.(?:md|mdx|markdown|html?|txt)$/i;
const LOCALE_JSON = /(?:^|[\\/])(?:(?:cs|en|de|sk|pl)\.json|[^\\/]*\.(?:cs|en)\.json)$|[\\/](?:locales?|i18n|translations?)[\\/](?:[^\\/]+[\\/])?[^\\/]+\.json$/i;
// memory/MEMORY.md is a machine index whose line format the harness prescribes ("[Title](file.md), dash, hook")
const SKIP_PATH = /[\\/](?:node_modules|\.git|dist|build|\.next|coverage|vendor)[\\/]|CHANGELOG|ai-slop-text-[^\\/]*-zdroje|[\\/]memory[\\/]MEMORY\.md$/i;

function isProseFile(file) {
  if (!file || SKIP_PATH.test(file)) return false;
  return PROSE_EXT.test(file) || LOCALE_JSON.test(file);
}

function optedOut(text) {
  return /slop-check:\s*off/i.test(text.split('\n').slice(0, 5).join('\n'));
}

/** Drops what is not prose: fenced code, inline code, HTML tags, script and style blocks, URLs. Keeps line count. */
function proseOnly(text) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  return text
    .replace(/```[\s\S]*?```/g, blank)
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => (/<script/i.test(m) ? stringsOnly(m) : blank(m)))
    .replace(/`[^`\n]*`/g, blank)
    .replace(/<[^>\n]+>/g, (m) => ' '.repeat(m.length))
    .replace(/https?:\/\/\S+/g, blank)
    // a quoted phrase is cited, not said: rule docs quote what they ban (SOUL.md: Bez frází („Rád pomohu“))
    .replace(/„[^“\n]{1,120}“|“[^”\n]{1,120}”|"[^"\n]{1,120}"/g, blank);
}

/** In a <script>, only the quoted strings are prose (UI copy kept as data); the code is blanked. */
function stringsOnly(script) {
  let out = '';
  const re = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
  let last = 0;
  let m;
  while ((m = re.exec(script))) {
    // " | " keeps strings apart without inventing sentence ends ("Automaticky" is a label, not a one-word sentence)
    out += script.slice(last, m.index).replace(/[^\n]/g, ' ') + ' ' + m[2] + ' |' + ' '.repeat(Math.max(0, m[0].length - m[2].length - 3));
    last = m.index + m[0].length;
  }
  return out + script.slice(last).replace(/[^\n]/g, ' ');
}

function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

/**
 * @param {string} text
 * @returns {{id: string, line: number, match: string, msg: string}[]}
 */
function check(text) {
  if (!text || optedOut(text)) return [];
  const prose = proseOnly(text);
  const hits = [];
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    let m;
    while ((m = p.re.exec(prose))) {
      hits.push({ id: p.id, line: lineOf(prose, m.index), match: m[0].trim().replace(/\s+/g, ' ').slice(0, 60), msg: p.msg });
      if (m[0].length === 0) p.re.lastIndex++;
    }
  }
  const words = [...prose.matchAll(ONE_WORD)];
  if (words.length >= ONE_WORD_MIN) {
    for (const m of words) hits.push({ id: 'one-word', line: lineOf(prose, m.index), match: m[1] + '.', msg: 'jednoslovná věta pro drama: spoj ji se sousední větou' });
  }
  return hits.sort((a, b) => a.line - b.line);
}

function format(hits, file, max = 8) {
  if (!hits.length) return '';
  const head = `${hits.length} ${hits.length === 1 ? 'nález' : 'nálezů'} AI slopu${file ? ` v ${file}` : ''} (pravidla: ~/.claude/shared/standards/writing.md)`;
  const lines = hits.slice(0, max).map((h) => `  ${h.line}: „${h.match}“ → ${h.msg}`);
  if (hits.length > max) lines.push(`  … a ${hits.length - max} dalších (cortex-slop ${file || '<soubor>'})`);
  return [head, ...lines].join('\n');
}

module.exports = { check, format, isProseFile, PATTERNS };
