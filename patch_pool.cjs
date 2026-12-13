const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 数据解构
t = t.replace('const { species, chapters, chart, fam, trash, trashUnknown, repOfType } = DATA;',
              'const { species, chapters, chart, fam, trashPool, trashUnknown, cfg } = DATA;');

// 2) buildFights 等级缩放改用 ace（复刻 scaleTeam：最大等级 = ace）
t = t.replace('      const cap = c.cap || 100;', '      const cap = c.cap || 100;\n      const top = c.ace || cap;');
t = t.replace('        const lvl = Math.max(1, Math.round(lv * (cap / maxBase)));',
              '        const lvl = Math.max(1, Math.round(lv * (top / maxBase)));');

// 3) trashFight：用真实遭遇池
const oldTrash = t.match(/  \/\/ 沿途训练家：[\s\S]*?\n  \}\n/);
if (oldTrash) {
  const repl = `  // 沿途训练家：用该章区域的真实遇敌池（游戏 trainerFor 就是从这取池），按职业属性过滤
  function trashFight(save, chIdx) {
    const pool = (trashPool && trashPool[chIdx]) || null;
    const unk = (trashUnknown && trashUnknown[chIdx]) || [];
    const c = chapters[chIdx] || {};
    if (!pool || !pool.length) return null;
    const lv = Math.max(5, c.ace || c.cap || 50);
    const foes = pool.slice(0, 6).map(id => ({ id, lv, sp: species[id] })).filter(f => f.sp);
    if (!foes.length) return null;
    const tw = trashWeight(save, chIdx);
    return { i: chIdx, name: '沿途训练家', who: '', cap: c.cap || 100, r: c.r, foes,
      w: tw.w, trash: true, why: tw.why + (unk.length ? ('；' + unk.length + ' 个职业无属性数据，已按整池估计') : '') };
  }
`;
  t = t.replace(oldTrash[0], repl);
}

// 4) 胜率默认倍率改为从 CONFIG 推
t = t.replace('    let hpMult = 0.5, dmg = 1.15;',
              '    let hpMult = 1, dmg = (cfg && cfg.GYM_DAMAGE) || 1.3;');

t = t.replace('// @version      4.7.0', '// @version      5.0.0').replace("const VERSION = '4.7.0';", "const VERSION = '5.0.0';");

fs.writeFileSync(tp, t, 'utf8');
console.log('pool:', t.includes('trashPool && trashPool[chIdx]'), '| ace缩放:', t.includes('c.ace || cap'), '| cfg倍率:', t.includes('cfg.GYM_DAMAGE'));
