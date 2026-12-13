const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) A 侧补 max
t = t.replace(`      return { id: m.id, lv: m.level, mul: mu,
        hp: maxHpOf(species[m.id][3][0], m.level, mu, 1) };`,
`      const mx = maxHpOf(species[m.id][3][0], m.level, mu, 1);
      return { id: m.id, lv: m.level, mul: mu, hp: mx, max: mx };`);

// 2) 状态效果挪到每次对局开始时结算一次（不是每回合）
const oldBlock = `      const se = statusEffect(a.id);          // 我方控制招的期望收益
      const foeSe = statusEffect(b.id);       // 敌方也有控制
      let mySkip = foeSe.skip, foeSkip = se.skip;
      if (se.dot > 0) b.hp -= Math.min(b.hp - 1, Math.round(b.max * se.dot));
      if (foeSe.dot > 0) a.hp -= Math.min(a.hp - 1, Math.round(a.max * foeSe.dot));
      const hitA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, a.mul, b.mul); };
      const hitB = () => {
        if (foeSkip > 0) { foeSkip -= 1; return; }          // 对方被控，跳过这一回合
        a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, foeDmg, b.mul, a.mul);
      };`;

const newBlock = `      const hitA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, a.mul, b.mul); };
      const hitB = () => {
        if (b.skipLeft > 0) { b.skipLeft -= 1; return; }    // 被控制，跳过这一回合
        a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, foeDmg, b.mul, a.mul);
      };`;

if (!t.includes(oldBlock)) { console.log('未匹配状态块'); process.exit(1); }
t = t.replace(oldBlock, newBlock);

// 3) 每场对局开始时：结算一次控制效果
const anchor = `    let i = 0, j = 0, turns = 0;
    while (i < A.length && j < B.length && turns++ < 300) {
      const a = A[i], b = B[j];
      const spA = species[a.id], spB = species[b.id];`;

const withStatus = `    let i = 0, j = 0, turns = 0;
    while (i < A.length && j < B.length && turns++ < 300) {
      const a = A[i], b = B[j];
      const spA = species[a.id], spB = species[b.id];
      // 新上场的一对：结算一次控制招（停手回合数 + 持续伤害）
      if (a.fresh !== false) {
        const se = statusEffect(a.id), foeSe = statusEffect(b.id);
        b.skipLeft = (b.skipLeft || 0) + se.skip;
        a.skipLeft = (a.skipLeft || 0) + foeSe.skip;
        if (se.dot > 0) b.hp -= Math.min(b.hp - 1, Math.round(b.max * se.dot));
        if (foeSe.dot > 0) a.hp -= Math.min(a.hp - 1, Math.round(a.max * foeSe.dot));
        a.fresh = false;
      }`;

if (!t.includes('新上场的一对')) {
  t = t.replace(anchor, withStatus);
  console.log('状态改为每场结算一次');
}

fs.writeFileSync(tp, t, 'utf8');
console.log('done');
