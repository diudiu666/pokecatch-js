export function readLiteral(text, start) {
  const n = text.length;
  let depth = 1;
  let i = start + 1;
  const stack = [];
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
