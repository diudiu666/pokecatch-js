/* 在页面里跑：读存档 + 我的数据表，对比「旧算法」和「伤害模型」的排序 */
(async function () {
  const DATA = await (await fetch('http://127.0.0.1:8766/data.json')).json();
  const ENR = await (await fetch('http://127.0.0.1:8766/story_enriched.json')).json();
  const save = JSON.parse(localStorage.getItem('gachamon-save-v1'));
  const DEX = new Map(DATA.POKEDEX.map(p => [p.id, p]));
  const MOVES = DATA.MOVES, CHART = DATA.TYPE_CHART;
  const eff = (a, defs) => defs.reduce((m, t) => m * (CHART[a]?.[t] ?? 1), 1);
  const st = p => p.stats;
  const bst = p => Object.values(p.stats).reduce((a, b) => a + b, 0);

  const ch = (save.adv.chapter ?? 0) + 1;
  const c = ENR.chapters.find(x => x.idx === ch);
  const boss = (c && c.gym && c.gym.team || []).map(([id, lv]) => ({ id, lv, p: DEX.get(id) }));
  const defs = boss.map(b => b.p.types);
  const bossAtk = [...new Set(boss.flatMap(b => b.p.types))];
  const avgBossLv = boss.reduce((a, b) => a + b.lv, 0) / (boss.length || 1);

  // 某只精灵对某敌人最强的物理/特殊招式
  function bestMove(p, enemyTypes) {
    let best = { k: null, power: 0, eff: 1, stab: 1, cat: 'phys' };
    for (const [, k] of p.learn || []) {
      const m = MOVES[k]; if (!m || m.cat === 'status' || !m.power) continue;
      const e = eff(m.type, enemyTypes);
      if (e <= 0) continue;
      const stab = p.types.includes(m.type) ? 1.5 : 1;
      const v = m.power * e * stab;
      if (v > best.power * best.eff * best.stab) best = { k, power: m.power, eff: e, stab, cat: m.cat, type: m.type };
    }
    return best;
  }

  function oldScore(p, lv) {           // 复刻当前插件
    let best = { se: 0, avg: 0, t: null };
    for (const t of new Set((p.learn || []).map(([, k]) => MOVES[k]).filter(m => m && m.cat !== 'status' && m.power > 0).map(m => m.type))) {
      const ms = defs.map(dd => eff(t, dd));
      const se = ms.filter(x => x >= 2).length;
      const avg = ms.reduce((a, b) => a + b) / ms.length;
      if (se > best.se || (se === best.se && avg > best.avg)) best = { se, avg, t };
    }
    const inc = bossAtk.map(t => eff(t, p.types));
    const worst = Math.max(...inc);
    const seR = best.se / (defs.length || 1);
    const off = best.avg * (0.45 + 0.55 * seR) * 1;  // 等级项在 cap 附近几乎无差别
    return off / (0.45 + worst * 0.55 + 0.3);
  }

  function dmgScore(p, lv) {           // 伤害模型
    let off = 0, taken = 0;
    for (const b of boss) {
      const mv = bestMove(p, b.p.types);
      const atkStat = mv.cat === 'spec' ? st(p).spa : st(p).atk;
      const defStat = mv.cat === 'spec' ? st(b.p).spd : st(b.p).def;
      const dmg = (mv.power || 1) * mv.eff * mv.stab * (lv / b.lv) * (atkStat / Math.max(defStat, 30));
      off += dmg;
      // 对方打我们
      const mvIn = bestMove(b.p, p.types);
      const inAtk = mvIn.cat === 'spec' ? st(b.p).spa : st(b.p).atk;
      const myDef = mvIn.cat === 'spec' ? st(p).spd : st(p).def;
      taken += (mvIn.power || 1) * mvIn.eff * (b.lv / lv) * (inAtk / Math.max(myDef, 30)) / Math.max(st(p).hp, 30);
    }
    return off / (boss.length || 1) - 0.35 * taken * 100;
  }

  const box = save.mons.filter(m => DEX.has(m.id));
  const rows = box.map(m => {
    const p = DEX.get(m.id);
    return {
      name: (p.name || '') + '', id: m.id, lv: m.level, reg: m.reg || '?',
      types: p.types.join('/'), bst: bst(p),
      old: +oldScore(p, m.level).toFixed(3),
      dmg: +dmgScore(p, m.level).toFixed(1),
      inTeam: save.team.includes(m.uid),
    };
  });

  const byOld = [...rows].sort((a, b) => b.old - a.old).slice(0, 8);
  const byDmg = [...rows].sort((a, b) => b.dmg - a.dmg).slice(0, 10);

  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:999999;background:#0d1117;color:#e6edf3;font:12px/1.45 Consolas,monospace;padding:14px;overflow:auto;white-space:pre';
  const bossLine = boss.map(b => `${b.p.name}${b.lv}`).join(' ');
  el.textContent =
    `第 ${ch} 章  ${c ? c.name : ''}  首领 ${c && c.gym ? c.gym.leader : ''}  上限 ${c ? c.cap : '?'}\n` +
    `对方：${bossLine}\n` +
    `我的 box：${rows.length} 只（关都 ${rows.filter(r => r.reg === 'kanto').length} / 城都 ${rows.filter(r => r.reg === 'johto').length}）\n` +
    `\n=== 旧算法 TOP8（当前插件就是按这个选）===\n` +
    byOld.map((r, i) => `${i + 1}. ${r.name.padEnd(10)} Lv.${String(r.lv).padEnd(3)} ${r.reg.padEnd(5)} ${r.types.padEnd(14)} 旧分${r.old}${r.inTeam ? ' ★在队' : ''}`).join('\n') +
    `\n\n=== 伤害模型 TOP10（含招式威力/攻防/等级）===\n` +
    byDmg.map((r, i) => `${i + 1}. ${r.name.padEnd(10)} Lv.${String(r.lv).padEnd(3)} ${r.reg.padEnd(5)} ${r.types.padEnd(14)} 伤害分${r.dmg}${r.inTeam ? ' ★在队' : ''}`).join('\n') +
    `\n\n点击任意处关闭`;
  el.onclick = () => el.remove();
  document.body.appendChild(el);
})();
