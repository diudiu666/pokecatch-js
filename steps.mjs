import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/data.json', 'utf8'));
const S = d.STORY;
const kinds = new Map();
for (const c of S.CHAPTERS) for (const s of c.steps) {
  kinds.set(s.kind, (kinds.get(s.kind) || 0) + 1);
}
console.log('step kinds:', [...kinds].map(([k, v]) => k + ':' + v).join(', '));
console.log('\nchapters per region:', JSON.stringify(S.CHAPTERS.reduce((a, c) => { const r = c.region; a[r] = (a[r] || 0) + 1; return a; }, {})));

const byKind = {};
for (const c of S.CHAPTERS) for (const s of c.steps) (byKind[s.kind] ||= []).push(s);
for (const [k, arr] of Object.entries(byKind)) {
  console.log('\n=== kind', k, 'n=', arr.length, 'keys=', Object.keys(arr[0]).join(','));
  console.log(JSON.stringify(arr[0]).slice(0, 400));
}
console.log('\n=== sample gym / boss / league steps ===');
for (const kind of ['gym', 'boss', 'league', 'elite', 'rival', 'static']) {
  const s = (byKind[kind] || [])[0];
  if (s) console.log(kind, '=>', JSON.stringify(s).slice(0, 500));
}
