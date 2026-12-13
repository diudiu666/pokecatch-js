const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (t.includes('survival: bestSurv')) {
  console.log('已接入');
  process.exit(0);
}

// 在 recommend 返回前插入续航优化
const oldRet = `    picked.sort((a, b) => b.per[0].s - a.per[0].s);
    return { picked, poolSize: scored.length, openAll, restricted: box !== all };`;

const newRet = `    picked.sort((a, b) => b.per[0].s - a.per[0].s);

    // 续航优化：等级到上限仍反复阵亡时，优先保证「两回复点之间能连打下来」
    const teamOf = sel => sel.map(c => ({ id: c.m.id, level: c.m.level }));
    const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);
    let best = picked;
    let bestScore = obj(picked);
    let surv = survivalOf(teamOf(picked), chIdx, need + 2).fought;
    if (surv < need) {
      for (let pass = 0; pass < 2 && surv < need; pass++) {
        for (let k = 0; k < best.length; k++) {
          for (const cand of scored) {
            if (best.some(p => p.m.uid === cand.m.uid)) continue;
            if (best.some(p => famOf(p.m.id) === famOf(cand.m.id))) continue;
            const trial = best.slice();
            trial[k] = cand;
            const sc = obj(trial);
            if (sc < bestScore * 0.85) continue;      // 首领战力不能掉太多
            const sv = survivalOf(teamOf(trial), chIdx, need + 2).fought;
            if (sv > surv) { best = trial; surv = sv; bestScore = sc; }
          }
        }
      }
      best.sort((a, b) => b.per[0].s - a.per[0].s);
    }

    return { picked: best, poolSize: scored.length, openAll, restricted: box !== all, survival: surv, need };`;

if (!t.includes(oldRet)) { console.log('未匹配 recommend 返回'); process.exit(1); }
t = t.replace(oldRet, newRet);

// 面板显示续航
const anchor = `    panel.appendChild(s2b);`;
const add = `    // 续航
    const sv = (typeof rec.survival === 'number') ? rec.survival : null;
    const nd = (typeof rec.need === 'number') ? rec.need : null;
    if (sv != null && nd != null) {
      const okSurv = sv >= nd;
      s2b.appendChild(el('div', 'pcs-note',
        '续航：无回复可连打 ' + sv + ' 场 / 本段需 ' + nd + ' 场' + (okSurv ? ' ✅' : ' ⚠ 可能撑不到下一个回复点')));
    }
    panel.appendChild(s2b);`;

if (!t.includes('无回复可连打')) t = t.replace(anchor, add);

t = t.replace('// @version      5.1.1', '// @version      5.2.0').replace("const VERSION = '5.1.1';", "const VERSION = '5.2.0';");
fs.writeFileSync(tp, t, 'utf8');
console.log('已接入续航优化:', t.includes('survival: surv'), '| 面板:', t.includes('无回复可连打'));
