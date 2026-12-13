const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (t.includes('function liveTrashFight')) {
  console.log('已有 liveTrashFight');
  process.exit(0);
}

// 1) 正在打的非首领战斗 → 作为沿途目标（用真实敌人，不靠职业猜测）
const marker = '  // 首领 + 沿途训练家 的组合目标（首领权重 1，沿途 0.35）';
const fn = [
  '  // 正在打的非首领战斗：用真实敌人当沿途目标，避免职业表缺失导致漏掉某属性',
  '  function liveTrashFight(save, chIdx) {',
  '    const b = save && save.adv && save.adv.battle;',
  '    const en = b && Array.isArray(b.enemies) ? b.enemies.filter(e => e && e.hp > 0 && species[e.id]) : [];',
  '    if (!en.length) return null;',
  '    const ch = chapters[chIdx] || {};',
  '    const bossNames = buildFights(chIdx).map(f => f.who).filter(Boolean);',
  '    const trainer = b.trainer || \'\';',
  '    const isBoss = b.league === true || b.kind === \'league\' ||',
  '      bossNames.some(n => n && (trainer === n || trainer.indexOf(n) >= 0));',
  '    if (isBoss) return null;',
  '    const tw = trashWeight(save, chIdx);',
  '    return {',
  '      i: chIdx, name: trainer || \'当前对手\', who: trainer || \'\', cap: ch.cap || 100, r: ch.r,',
  '      foes: en.map(e => ({ id: e.id, lv: e.level, sp: species[e.id], hpMult: e.hpMult })),',
  '      w: tw.w, trash: true, live: true, why: \'正在打的\' + trainer + \'（\' + tw.why + \'）\',',
  '    };',
  '  }',
  '',
  '',
].join('\n');

if (!t.includes(marker)) { console.log('未找到插入点'); process.exit(1); }
t = t.replace(marker, fn + marker);

// 2) fightsFor 里加入实时沿途目标
const oldF = `  function fightsFor(save, chIdx) {
    const live = liveFight(save, chIdx);
    const boss = live ? [live] : buildFights(chIdx);
    const tf = trashFight(save, chIdx);
    return tf ? boss.map(f => ({ ...f, w: 1 })).concat([tf]) : boss;
  }`;

const newF = `  function fightsFor(save, chIdx) {
    const live = liveFight(save, chIdx);
    const boss = live ? [live] : buildFights(chIdx);
    const out = boss.map(f => ({ ...f, w: 1 }));
    const tf = trashFight(save, chIdx);
    if (tf) out.push(tf);
    const lt = liveTrashFight(save, chIdx);
    if (lt && (!tf || tf.foes.map(x => x.id).join() !== lt.foes.map(x => x.id).join())) out.push(lt);
    return out;
  }`;

if (t.includes(oldF)) {
  t = t.replace(oldF, newF);
  console.log('fightsFor 已并入实时沿途目标');
} else {
  console.log('fightsFor 未匹配');
}

t = t.replace('// @version      4.5.0', '// @version      4.6.0').replace("const VERSION = '4.5.0';", "const VERSION = '4.6.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('liveTrashFight:', t.includes('function liveTrashFight'), '| 并入:', t.includes('lt.foes.map'));
