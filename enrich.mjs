import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('D:/workspaces/pokecatch/data.json', 'utf8'));
const S = d.STORY;
const CH = S.CHAPTERS;
const reg = t => CH[t].reg || 'kanto';
const regionOf = t => S.REGIONS.find(r => r.key === reg(t));
const firstChapterOf = k => CH.findIndex((c, i) => (c.reg || 'kanto') === k);

// aceOf / bandOf / routeBand re-implemented from the game bundle
function aceOf(t) {
  const r = regionOf(t);
  if (!r || !r.ace) return null;
  if (CH[t].ace != null) return CH[t].ace;
  const n = CH.map((c, i) => i).filter(i => i < t && reg(i) === r.key && CH[i].ace == null).length;
  return r.ace[0] + r.ace[1] * n + (CH[t].aceUp || 0);
}
function bandOf(t) {
  if (CH[t].lv) return CH[t].lv;
  const i = aceOf(t);
  if (i == null) return null;
  const n = t > firstChapterOf(regionOf(t).key) ? aceOf(t - 1) : null;
  return [n == null ? ((regionOf(t).base || 0) + 2) : n, i - 1];
}
function routeBand(t, idx, n) {
  const b = bandOf(t);
  if (!b) return null;
  const [lo, hi] = b;
  const step = (hi - lo) / n;
  const a = Math.round(lo + step * idx);
  const c = Math.round(lo + step * (idx + 1));
  return [a, Math.max(a + 1, c)];
}

const chapters = [], steps = [];
CH.forEach((c, t) => {
  const routes = c.steps.filter(s => s.kind === 'route');
  const band = bandOf(t);
  const gym = c.steps.find(s => s.kind === 'gym') || null;
  chapters.push({
    idx: t + 1, inRegion: CH.slice(0, t + 1).filter((o, i) => reg(i) === reg(t)).length,
    region: reg(t), name: c.name, route: c.region || '', stepCount: c.steps.length,
    band, ace: aceOf(t), cap: aceOf(t) == null ? null : aceOf(t) + (c.capMargin ?? (c.league ? 3 : 0)),
    league: !!c.league, gym: gym && { name: gym.name, leader: gym.leader, badge: gym.badge, type: gym.type, ace: gym.ace, team: gym.team },
  });
  let ri = -1;
  c.steps.forEach((s, i) => {
    let lv = s.lv || null;
    if (s.kind === 'route' && !lv) { ri++; lv = routeBand(t, ri, routes.length); }
    steps.push({
      chapter: t + 1, region: reg(t), chapterName: c.name, pos: i + 1, kind: s.kind,
      name: s.name, lv, wild: s.wild ?? null, trainers: s.trainers ?? null,
      leader: s.leader || s.trainer || null, badge: s.badge || null,
      team: s.team || null, level: s.level ?? null, item: typeof s.item === 'string' ? s.item : null,
      gift: s.gift || null, text: s.text || null, areas: s.areas || null,
    });
  });
});

fs.writeFileSync('D:/workspaces/pokecatch/story_enriched.json', JSON.stringify({ chapters, steps }));
console.log('chapters', chapters.length, 'steps', steps.length);
console.log('sample chapters:');
for (const c of chapters.slice(0, 3)) console.log(JSON.stringify(c));
console.log('league sample:', JSON.stringify(chapters[9]));
console.log('last:', JSON.stringify(chapters.at(-1)));
