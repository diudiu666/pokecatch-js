const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (t.includes('function trashWeight')) {
  console.log('已有 trashWeight');
  process.exit(0);
}

const oldFn = `  // 沿途训练家：按本章路线职业的属性，构造一场加权战斗（权重低于首领）
  function trashFight(chIdx) {
    const types = (trash && trash[chIdx]) || null;`;

const newFn = `  // 沿途权重：等级已到上限却仍被沿途小怪打死多次 → 提高沿途占比
  function trashWeight(save, chIdx) {
    const ch = chapters[chIdx] || {};
    const cap = ch.cap || 100;
    const adv = (save && save.adv) || {};
    const mons = (save && save.mons) || [];
    const team = (save && save.team) || [];
    let maxLv = 0, sum = 0, n = 0;
    for (let i = 0; i < team.length; i++) {
      const m = mons.filter(x => x.uid === team[i])[0];
      if (!m) continue;
      const lv = m.level || 0;
      if (lv > maxLv) maxLv = lv;
      sum += lv; n++;
    }
    const avgLv = n ? sum / n : 0;
    const nearCap = cap > 0 && (maxLv >= cap - 2 || avgLv >= cap - 3);
    const deaths = (adv.deaths || {})[adv.chapter] || 0;
    const g = (adv.gyms || {})[adv.chapter] || {};
    let gymLoss = 0;
    for (const k of Object.keys(g)) gymLoss += (g[k] && g[k].l) || 0;
    const route = Math.max(0, deaths - gymLoss);
    if (!nearCap) return { w: 0.35, nearCap: nearCap, route: route, maxLv: maxLv, avgLv: Math.round(avgLv), why: '等级未到上限，按常规权重' };
    if (route >= 5) return { w: 1.0, nearCap: nearCap, route: route, maxLv: maxLv, avgLv: Math.round(avgLv), why: '已到上限仍掉 ' + route + ' 次，按沿途同权重优化' };
    if (route >= 3) return { w: 0.65, nearCap: nearCap, route: route, maxLv: maxLv, avgLv: Math.round(avgLv), why: '已到上限仍掉 ' + route + ' 次，提高沿途权重' };
    return { w: 0.35, nearCap: nearCap, route: route, maxLv: maxLv, avgLv: Math.round(avgLv), why: '等级到上限，沿途掉得不多' };
  }

  // 沿途训练家：按本章路线职业的属性，构造一场加权战斗（权重低于首领）
  function trashFight(save, chIdx) {
    const types = (trash && trash[chIdx]) || null;`;

if (!t.includes(oldFn)) { console.log('未匹配 trashFight 头'); process.exit(1); }
t = t.replace(oldFn, newFn);

// 使用动态权重并记录原因
t = t.replace("    return { i: chIdx, name: '沿途训练家', who: '', cap: c.cap || 100, r: c.r, foes, w: 0.35, trash: true };",
              "    const tw = trashWeight(save, chIdx);\n" +
              "    return { i: chIdx, name: '沿途训练家', who: '', cap: c.cap || 100, r: c.r, foes, w: tw.w, trash: true, why: tw.why };");

// fightsFor 传 save
t = t.replace('    const tf = trashFight(chIdx);', '    const tf = trashFight(save, chIdx);');

fs.writeFileSync(tp, t, 'utf8');
console.log('trashWeight 已加:', t.includes('function trashWeight'),
            '| 动态权重:', t.includes('w: tw.w'),
            '| 传 save:', t.includes('trashFight(save, chIdx)'));
