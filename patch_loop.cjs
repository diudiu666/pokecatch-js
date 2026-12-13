const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const oldBlock = `    const { picked } = recommend(save, fights);
    const want = picked.map(p => p.m.uid);
    if (want.length < 6) { lastDecide = info + ' → 不足 6 只，不换'; return; }
    if (want.join(',') === (save.team || []).join(',')) { saveState({ swapped: false }); lastDecide = info + ' → 已是最优，不换'; return; }
    if (dry) { lastDecide = info + ' → 条件满足，下次检查换阵'; return; }
    saveState({ swapped: true });
    lastDecide = info + ' → 执行换阵';
    applyTeam(want);`;

const newBlock = `    const { picked } = recommend(save, fights);
    const want = picked.map(p => p.m.uid);
    if (want.length < 6) { lastDecide = info + ' → 不足 6 只，不换'; return; }

    // 只比「成员集合」，顺序不同不算需要换阵（顺序不影响胜负，却会造成反复刷新）
    const setOf = a => (a || []).slice().sort().join(',');
    const sameSet = setOf(want) === setOf(save.team || []);
    if (sameSet) {
      saveState({ swapped: false, want: setOf(want) });
      lastDecide = info + ' → 成员已一致（顺序不同不算），不换';
      return;
    }
    // 这套目标之前换过就不再换，避免同一套阵容反复刷新
    if (st && st.want === setOf(want)) {
      saveState({ swapped: false, want: st.want });
      lastDecide = info + ' → 这套目标此前已换过，不再重复';
      return;
    }
    // 至少新增 2 次阵亡才动，避免死一次就换一次
    if (st && loss - st.loss < 2) {
      lastDecide = info + ' → 新增阵亡不足 2 次，先不换';
      return;
    }
    if (dry) { lastDecide = info + ' → 条件满足，下次检查换阵'; return; }
    saveState({ swapped: true, want: setOf(want) });
    lastDecide = info + ' → 执行换阵';
    applyTeam(want);`;

if (t.includes('只比「成员集合」')) {
  console.log('已有集合比较');
} else if (t.includes(oldBlock)) {
  t = t.replace(oldBlock, newBlock);
  console.log('已修复：集合比较 + 记账 + 阈值');
} else {
  console.log('未匹配到旧逻辑');
}

// 冷却 120s -> 300s
t = t.replace('if (now - st.at < 120000)', 'if (now - st.at < 300000)');

// debug 里带上 want，便于外部核对
t = t.replace("        decide: lastDecide || '',",
              "        decide: lastDecide || '',\n        want: (function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}').want || ''; } catch (e) { return ''; } })(),");

fs.writeFileSync(tp, t, 'utf8');
console.log('冷却已改为 300s:', t.includes('300000'));
