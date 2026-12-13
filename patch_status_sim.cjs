const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) bestMoveOf 适配新格式 [key, type, power, isSpec, status, chance]
const oldBM = `  function bestMoveOf(id, foeTypes) {
    const sp = species[id];
    if (!sp) return null;
    let best = null;
    for (const [t, power, isSpec] of sp[2]) {
      const e = eff(t, foeTypes);
      if (e <= 0) continue;
      const stab = sp[1].includes(t) ? 1.5 : 1;
      const v = power * e * stab;
      if (!best || v > best.v) best = { t, power, isSpec, e, v };
    }
    return best;
  }`;

const newBM = `  function bestMoveOf(id, foeTypes) {
    const sp = species[id];
    if (!sp) return null;
    let best = null;
    for (const mv of sp[2]) {
      const t = mv[1], power = mv[2], isSpec = mv[3];
      if (!power) continue;
      const e = eff(t, foeTypes);
      if (e <= 0) continue;
      const stab = sp[1].includes(t) ? 1.5 : 1;
      const v = power * e * stab;
      if (!best || v > best.v) best = { t, power, isSpec, e, v, status: mv[4], chance: mv[5] };
    }
    return best;
  }

  // 控制招的期望收益（状态机制来自游戏代码：睡眠 1-3 回合、麻痹 25%/3 回合、中毒灼伤 5 回合每回合 1/8）
  const STATUS_RANK = { sleep: 6, paralysis: 5, freeze: 4, confusion: 3, tri: 3, poison: 2, burn: 1 };
  function controlOf(id) {
    const sp = species[id];
    if (!sp) return null;
    let best = null;
    for (const mv of sp[2]) {
      const st = mv[4], ch = mv[5] || 0;
      if (!st || !ch) continue;
      const v = (STATUS_RANK[st] || 0) * 100 + ch;
      if (!best || v > best.v) best = { status: st, chance: ch, v };
    }
    return best;
  }

  // 换算成「敌方停手回合数」与「持续伤害占最大血量的比例」
  function statusEffect(id) {
    const c = controlOf(id);
    if (!c) return { skip: 0, dot: 0 };
    const pr = c.chance / 100;
    if (c.status === 'sleep') return { skip: 2 * pr, dot: 0 };
    if (c.status === 'freeze') return { skip: 2 * pr, dot: 0 };
    if (c.status === 'paralysis') return { skip: 0.75 * pr, dot: 0 };   // 3 回合 × 25%
    if (c.status === 'confusion') return { skip: 0.5 * pr, dot: 0 };
    if (c.status === 'poison' || c.status === 'burn') return { skip: 0, dot: 5 * 0.125 * pr }; // 5 回合 × 1/8
    return { skip: 0, dot: 0 };
  }`;

if (!t.includes('function controlOf')) {
  t = t.replace(oldBM, newBM);
  console.log('模板: bestMoveOf 已适配 + controlOf/statusEffect');
} else console.log('模板: 已有 controlOf');

// 2) 在 simulate 里应用状态效果
const oldSim = `      const first = statOf(spA[3][5], a.lv) >= statOf(spB[3][5], b.lv);
      const hitA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, a.mul, b.mul); };
      const hitB = () => { a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, foeDmg, b.mul, a.mul); };`;

const newSim = `      const first = statOf(spA[3][5], a.lv) >= statOf(spB[3][5], b.lv);
      const se = statusEffect(a.id);          // 我方控制招的期望收益
      const foeSe = statusEffect(b.id);       // 敌方也有控制
      let mySkip = foeSe.skip, foeSkip = se.skip;
      if (se.dot > 0) b.hp -= Math.min(b.hp - 1, Math.round(b.max * se.dot));
      if (foeSe.dot > 0) a.hp -= Math.min(a.hp - 1, Math.round(a.max * foeSe.dot));
      const hitA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, a.mul, b.mul); };
      const hitB = () => {
        if (foeSkip > 0) { foeSkip -= 1; return; }          // 对方被控，跳过这一回合
        a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, foeDmg, b.mul, a.mul);
      };`;

if (t.includes(oldSim) && !t.includes('对方被控')) {
  t = t.replace(oldSim, newSim);
  console.log('模板: simulate 已加入状态效果');
} else console.log('模板: simulate 未匹配或已改');

// b.max 在 B 里没有？补上
t = t.replace("const B = foes.map(f => {\n      const sp = species[f.id];", "const B = foes.map(f => {\n      const sp = species[f.id];");
t = t.replace("hp: Math.max(1, maxHpOf(sp[3][0], f.lv, 1, hm)) };", "hp: Math.max(1, maxHpOf(sp[3][0], f.lv, 1, hm)), max: maxHpOf(sp[3][0], f.lv, 1, hm) };");

t = t.replace('// @version      5.2.4', '// @version      5.3.0').replace("const VERSION = '5.2.4';", "const VERSION = '5.3.0';");
fs.writeFileSync(tp, t, 'utf8');
console.log('版本 -> 5.3.0');
