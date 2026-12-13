import fs from 'node:fs';
const src = fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8');

function scan(text, start) {
  let i = start + 1;
  let depth = 1;
  const n = text.length;
  const stack = [];
  const log = [];
  while (i < n) {
    if (stack.length) {
      const top = stack[stack.length - 1];
      const c = text[i];
      if (top.kind === 'str') {
        if (c === '\\') { i += 2; continue; }
        if (c === top.q) { stack.pop(); i++; continue; }
        if (c === '\n') { return { err: 'newline in string', at: i, ctx: text.slice(i - 200, i + 100) }; }
        i++; continue;
      } else {
        if (c === '\\') { i += 2; continue; }
        if (c === '`') { stack.pop(); i++; continue; }
        if (c === '$' && text[i + 1] === '{') { depth++; stack.push({ kind: 'expr' }); i += 2; continue; }
        i++; continue;
      }
    }
    const c = text[i];
    if (c === '"' || c === "'") { stack.push({ kind: 'str', q: c }); i++; continue; }
    if (c === '`') { stack.push({ kind: 'tpl' }); i++; continue; }
    if (c === '/' && text[i + 1] === '/') { const e = text.indexOf('\n', i); i = e < 0 ? n : e + 1; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '/' ) {
      // possible regex literal: look back at previous non-space char
      let j = i - 1;
      while (j > start && /\s/.test(text[j])) j--;
      const prev = text[j];
      if ('(,=:[!&|?{};+-*%<>~^'.includes(prev)) {
        log.push({ regexAt: i, ctx: text.slice(i - 60, i + 60) });
        // skip regex
        i++;
        let inClass = false;
        while (i < n) {
          const d = text[i];
          if (d === '\\') { i += 2; continue; }
          if (d === '[') inClass = true;
          else if (d === ']') inClass = false;
          else if (d === '/' && !inClass) { i++; break; }
          else if (d === '\n') { return { err: 'newline in regex', at: i, ctx: text.slice(i - 200, i + 100), log }; }
          i++;
        }
        continue;
      }
    }
    if (c === '{' || c === '[' || c === '(') { depth++; i++; continue; }
    if (c === '}' || c === ']' || c === ')') {
      depth--;
      if (depth === 0) return { ok: true, end: i, len: i - start + 1, log };
      i++;
      continue;
    }
    i++;
  }
  return { err: 'eof', at: i, depth };
}

const at = src.indexOf('a.STORY=');
const start = at + 'a.STORY='.length;
const r = scan(src, start);
console.log(JSON.stringify({ start, ...r, log: r.log?.slice(0, 10) }, null, 1).slice(0, 3000));
if (r.ok) {
  const lit = src.slice(start, r.end + 1);
  try {
    const v = new Function('a', 'return (' + lit + ')')(new Proxy({}, { get: () => ({}) }));
    console.log('parsed STORY keys:', Object.keys(v).join(','));
    fs.writeFileSync('D:/workspaces/pokecatch/story.json', JSON.stringify(v));
    console.log('written story.json');
  } catch (e) { console.log('EVAL FAIL', e.message); }
}
