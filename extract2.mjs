import fs from 'node:fs';
import { readLiteral } from './lib.mjs';

const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');
const proxy = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : proxy),
  apply: () => proxy,
});

function literalAfter(name) {
  const re = new RegExp('(?:^|[^\\w$.])' + name.replace(/\$/g, '\\$') + '=', 'g');
  let m, at = -1;
  while ((m = re.exec(src))) { at = m.index + m[0].length; }
  if (at < 0) return null;
  let j = at;
  while (/\s/.test(src[j])) j++;
  if (src[j] !== '[' && src[j] !== '{') return null;
  return readLiteral(src, j);
}

function evalTable(lit) {
  const scope = { a: proxy };
  const body = 'with(S){ return (' + lit + ') }';
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      return new Function('S', body)(scope);
    } catch (e) {
      const mm = /^([\w$]+) is not defined$/.exec(e.message);
      if (!mm) throw e;
      const name = mm[1];
      if (name in scope) throw e;
      const l2 = literalAfter(name);
      if (!l2) { scope[name] = proxy; continue; }
      scope[name] = new Function('S', 'with(S){ return (' + l2 + ') }')(scope);
      console.log('   resolved free var', name, 'bytes', l2.length);
    }
  }
  throw new Error('too many free vars');
}

const names = ['POKEDEX', 'BASE_EXP', 'TYPES', 'TYPE_CHART', 'MOVES', 'EVOLUTIONS',
  'ENCOUNTERS', 'HABITATS', 'STORY', 'LEAGUE_TEAMS', 'ITEM_NAMES', 'KALOS',
  'MEGA_GEMS', 'TASTES', 'SPRITE_BOUNDS', 'CHANGELOG', 'CONFIG'];

const out = {};
for (const name of names) {
  const at = src.indexOf('a.' + name + '=');
  if (at < 0) { console.log('MISSING', name); continue; }
  let j = at + ('a.' + name + '=').length;
  while (/\s/.test(src[j])) j++;
  if (src[j] !== '[' && src[j] !== '{') { console.log('NOT LITERAL', name); continue; }
  try {
    const lit = readLiteral(src, j);
    const val = evalTable(lit);
    out[name] = val;
    console.log('OK', name, Array.isArray(val) ? 'array ' + val.length : 'object ' + Object.keys(val).length);
  } catch (e) {
    console.log('FAIL', name, e.message);
  }
}

fs.writeFileSync('D:/workspaces/pokecatch/data.json', JSON.stringify(out));
fs.writeFileSync('D:/workspaces/pokecatch/story.json', JSON.stringify(out.STORY));
console.log('STORY keys:', out.STORY ? Object.keys(out.STORY).join(',') : 'none');

