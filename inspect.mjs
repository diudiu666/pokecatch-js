import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/data.json', 'utf8'));
const S = d.STORY;
console.log('REGIONS:', JSON.stringify(S.REGIONS, null, 1).slice(0, 1500));
console.log('\nCHAPTERS count:', S.CHAPTERS.length);
console.log('\nCHAPTER[0] keys:', Object.keys(S.CHAPTERS[0]));
const c0 = S.CHAPTERS[0];
console.log('\nCHAPTER[0] (no steps):', JSON.stringify({ ...c0, steps: undefined }));
console.log('\nsteps count:', c0.steps.length);
for (const s of c0.steps.slice(0, 6)) console.log('\nSTEP:', JSON.stringify(s).slice(0, 700));

console.log('\n=== POKEDEX[0] ===');
console.log(JSON.stringify(d.POKEDEX[0], null, 1).slice(0, 1200));
console.log('\n=== POKEDEX keys ===', Object.keys(d.POKEDEX[0]).join(','));
