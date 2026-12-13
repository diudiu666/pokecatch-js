const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

if (t.includes('maxHit')) { console.log('已修复'); process.exit(0); }

const oldDef = `        // 它打我
        let im = 0;
        for (const [t, p, isSpec] of foe.sp[2]) {
          const e = eff(t, myTypes);
          worst = Math.max(worst, e);
          if (e <= 0) continue;
          const stab = foe.sp[1].includes(t) ? 1.5 : 1;
          const atk = isSpec ? fst[3] : fst[1];
          const def = isSpec ? mine[4] : mine[2];
          const v = p * e * stab * (atk / Math.max(def, 30)) * (foe.lv / lv) / Math.max(mine[0], 30);
          if (v > im) im = v;
        }
        taken += im * 100;`;

const newDef = `        // 它打我（招式格式为 [key, type, power, isSpec, status, chance]）
        let im = 0;
        for (const mv of foe.sp[2]) {
          const t = mv[1], p = mv[2], isSpec = mv[3];
          if (!p) continue;
          const e = eff(t, myTypes);
          if (e >= 2) worst = Math.max(worst, e);
          if (e <= 0) continue;
          const stab = foe.sp[1].includes(t) ? 1.5 : 1;
          const atk = isSpec ? fst[3] : fst[1];
          const def = isSpec ? mine[4] : mine[2];
          const v = p * e * stab * (atk / Math.max(def, 30)) * (foe.lv / lv) / Math.max(mine[0], 30);
          if (v > im) im = v;
        }
        const bossDmg = (cfg && cfg.GYM_DAMAGE) || 1.3;   // 道馆/首领伤害倍率
        maxHit = Math.max(maxHit, im * bossDmg);
        taken += im * bossDmg * 100;`;

if (!t.includes(oldDef)) { console.log('未匹配防御段'); process.exit(1); }
t = t.replace(oldDef, newDef);

// 声明 maxHit
t = t.replace('let off = 0, taken = 0, se = 0, bestT = null, bestV = 0, worst = 0;',
              'let off = 0, taken = 0, se = 0, bestT = null, bestV = 0, worst = 0, maxHit = 0;');

// 一击秒杀降权
t = t.replace(`      const n = f.foes.length || 1;
      const s = off / n - 0.35 * (taken / n);
      return { s: +s.toFixed(1), se, t: bestT, worst: worst || 1 };`,
`      const n = f.foes.length || 1;
      let s = off / n - 0.35 * (taken / n);
      // 会被一击打死的，战力再高也不能用
      if (maxHit >= 1) s *= 0.15;
      else if (maxHit >= 0.6) s *= 0.6;
      return { s: +s.toFixed(1), se, t: bestT, worst: worst || 1, maxHit: +maxHit.toFixed(2) };`);

t = t.replace('// @version      5.3.5', '// @version      5.3.6').replace("const VERSION = '5.3.5';", "const VERSION = '5.3.6';");
fs.writeFileSync(p, t, 'utf8');
console.log('已修：招式格式 + 1.3倍伤害 + 秒杀降权');
