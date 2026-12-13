import fs from 'node:fs';

const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');

// Balanced-JS-literal scanner handling strings, template literals (with ${} nesting),
// comments, and regex literals.
export function readLiteral(text, start) {
  const n = text.length;
  let depth = 1;
  let i = start + 1;
  const stack = []; // {type:'str',q} | {type:'tpl'} | {type:'code'}
  const prevSig = () => {
    let j = i - 1;
    while (j >= start && /\s/.test(text[j])) j--;
    return text[j];
  };
  const skipRegex = () => {
    i++;
    let inClass = false;
    while (i < n) {
      const d = text[i];
      if (d === '\\') { i += 2; continue; }
      if (d === '[') inClass = true;
      else if (d === ']') inClass = false;
      else if (d === '/' && !inClass) { i++; return; }
      else if (d === '\n') return;
      i++;
    }
  };
  while (i < n) {
    const top = stack[stack.length - 1];
    const c = text[i];
    if (top && top.type === 'str') {
      if (c === '\\') { i += 2; continue; }
      if (c === top.q) { stack.pop(); i++; continue; }
      i++; continue;
    }
    if (top && top.type === 'tpl') {
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { stack.pop(); i++; continue; }
      if (c === '$' && text[i + 1] === '{') { depth++; stack.push({ type: 'code' }); i += 2; continue; }
      i++; continue;
    }
    // code context
    if (c === '"' || c === "'") { stack.push({ type: 'str', q: c }); i++; continue; }
    if (c === '`') { stack.push({ type: 'tpl' }); i++; continue; }
    if (c === '/' && text[i + 1] === '/') { const e = text.indexOf('\n', i); i = e < 0 ? n : e + 1; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '/') {
      const p = prevSig();
      if ('(,=:[!&|?{};+-*%<>~^'.includes(p)) { skipRegex(); continue; }
    }
    if (c === '{' || c === '[' || c === '(') { depth++; i++; continue; }
    if (c === '}' || c === ']' || c === ')') {
      depth--;
      if (top && top.type === 'code' && c === '}') stack.pop();
      if (depth === 0) return text.slice(start, i + 1);
      i++; continue;
    }
    i++;
  }
  throw new Error('unbalanced from ' + start);
}

const proxy = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : proxy),
  apply: () => proxy,
});

const names = ['POKEDEX', 'BASE_EXP', 'TYPES', 'TYPE_CHART', 'MOVES', 'EVOLUTIONS',
  'ENCOUNTERS', 'HABITATS', 'STORY', 'LEAGUE_TEAMS', 'ITEM_NAMES', 'KALOS',
  'MEGA_GEMS', 'TASTES', 'ART_STILL', 'SPRITE_BOUNDS', 'RAID_SWAPS', 'CHANGELOG', 'CONFIG'];

const out = {};
for (const name of names) {
  const at = src.indexOf('a.' + name + '=');
  if (at < 0) { console.log('MISSING', name); continue; }
  let j = at + ('a.' + name + '=').length;
  while (/\s/.test(src[j])) j++;
  if (src[j] !== '[' && src[j] !== '{') { console.log('NOT LITERAL', name); continue; }
  try {
    const lit = readLiteral(src, j);
    const val = new Function('a', 'return (' + lit + ')')(proxy);
    out[name] = val;
    console.log('OK', name, 'bytes', lit.length);
  } catch (e) {
    console.log('FAIL', name, e.message);
  }
}

fs.writeFileSync('D:/workspaces/pokecatch/data.json', JSON.stringify(out));
console.log('--- summary ---');
for (const [k, v] of Object.entries(out)) {
  if (Array.isArray(v)) console.log(k, 'array', v.length);
  else console.log(k, 'object', Object.keys(v).length, '=>', Object.keys(v).slice(0, 10).join(','));
}
