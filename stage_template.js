// ==UserScript==
// @name         PokeCatch 换阵建议
// @namespace    pokecatch.stage.panel
// @version      5.15.0
// @description  按当前关卡（联盟为五连战）用伤害模型从 box 里算最优六人：含招式威力、攻防、等级；只读，失败后才建议换阵
// @description  仅供学习交流，不得商用；数据版权归原作者，如有侵权请联系删除；运行依托篡改猴（Tampermonkey）
// 声明：本脚本仅用于个人学习与研究，不提供任何游戏内作弊服务，也不修改游戏本身的战绩。
//      所有数值规则均来自对公开前端代码的阅读，版权归 PokeCatch 原作者所有，如涉侵权请告知即删。
//      运行环境依托浏览器扩展「篡改猴」（Tampermonkey）。
// @author       -
// @match        https://pokecatch-online.app/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const DATA = /*__DATA__*/;
  const { species, chapters, chart, fam, trashPool, trashUnknown, needFights, cfg, routeMix, routeN, routeCls } = DATA;
  const MV = DATA.mv || {};            // 招式表：key -> [type, power, isSpec, status, chance]
  const LEARN = DATA.learn || {};      // 物种 -> [[等级, 招式key], ...]（游戏 POKEDEX.learn）


  const TYPE_CN = {
    normal: '一般', fire: '火', water: '水', electric: '电', grass: '草', ice: '冰',
    fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力',
    bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精',
  };
  const REGION_CN = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const tcn = t => TYPE_CN[t] || t;
  const eff = (atk, defs) => defs.reduce((m, t) => m * (chart[atk]?.[t] ?? 1), 1);

  // species[id] = [name, [types], [[type,power,isSpec],...], [hp,atk,def,spa,spd,spe]]
  const nameOf = id => (species[id] ? species[id][0] : String(id));
  const typesOf = id => (species[id] ? species[id][1] : []);

  function readSave() {
    try {
      const raw = localStorage.getItem('gachamon-save-v1');
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && typeof s === 'object' ? s : null;
    } catch (e) { return null; }
  }

  const el = (tag, cls, txt) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  };

  // ---------- 关卡 ----------
  const RMIX = routeMix || {};      // 章 → [[物种, 概率], ...]
  const RN = routeN || {};          // 章 → 沿途训练家场数
  const RCLS = routeCls || {};      // 章 → [[职业, 场数, [属性]], ...]
  // 这只精灵「此刻真正能用」的招式：等级门槛 + 存档 ban（复刻游戏 learnOf()）
  // 游戏规则：ban 过滤后若连一只「已学会且威力>0」的招都不剩，会整体回退 —— 禁用等于没生效。
  function movesFor(mon) {
    const sp = mon && species[mon.id];
    if (!sp) return [];
    const list = mon.id != null ? LEARN[mon.id] : null;
    if (!list || !list.length) return sp[2];
    const lv = mon.level || 1;
    const at = [];
    for (let i = 0; i < list.length; i++) if (list[i][0] <= lv) at.push(list[i][1]);
    if (!at.length) return sp[2];
    const ban = mon.ban || [];
    let keys = at;
    if (ban.length) {
      const un = at.filter(k => ban.indexOf(k) < 0);
      const hasPower = un.some(k => ((MV[k] || [])[1] || 0) > 0);
      keys = hasPower ? un : at;                  // 和游戏一致的回退：没有可用招就忽略 ban
    }
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      const m = MV[keys[i]];
      if (!m) continue;
      out.push([keys[i], m[0], m[1], m[2], m[3], m[4], m[5]]);
    }
    return out.length ? out : sp[2];
  }

  // 这只精灵给 boss 挂状态的能力（毒/灼伤）：只算威力>0 的招（0 威力变化招游戏根本不会用）
  // 游戏里中毒让 boss 特攻 −25%、灼伤让物攻 −25%，还能每回合掉血，打高血量传说很关键
  function strikeStatus(id, lv, ban) {
    let best = null;
    for (const mv of movesFor({ id: id, level: lv, ban: ban })) {
      const st = mv[4], ch = mv[5] || 0;
      if (!st || !ch || !(mv[2] > 0)) continue;
      if (st !== 'poison' && st !== 'burn' && st !== 'paralysis') continue;
      const v = (st === 'poison' || st === 'burn' ? 2 : 1) * ch;
      if (!best || v > best.v) best = { status: st, chance: ch, v };
    }
    return best;
  }

  // 自动禁用：同一属性 + 同一分类里，威力×命中严格更低的招（游戏按伤害选招，永远选不到它）。
  // 每类留最强的一招，所以绝不会出现「禁到没有攻击招」→ 游戏整体忽略禁用的回退。
  function autoBanFor(mon) {
    const list = movesFor({ id: mon.id, level: mon.level });
    const dmg = list.filter(m => m[2] > 0);
    const best = new Map();
    for (const m of dmg) {
      const k = m[1] + '|' + m[3];
      const sc = m[2] * ((m[6] == null ? 100 : m[6]) / 100);
      const cur = best.get(k);
      if (!cur || sc > cur.sc) best.set(k, { sc, key: m[0] });
    }
    const keep = new Set([...best.values()].map(x => x.key));
    const ban = [];
    for (const m of dmg) if (!keep.has(m[0])) ban.push(m[0]);
    return ban;
  }

  // 章节显示名：用游戏里的说法（地区名 + 地区内第几章）
  const chLabel = idx => {
    const c = chapters[idx];
    if (!c) return "第" + idx + "章";
    const reg = REGION_CN[c.r] || c.r || "";
    return reg + "第" + (c.ir != null ? c.ir : "?") + "章";
  };

  // 进化家族根（游戏 famHead 同义）
  const famOf = id => (fam && fam[id]) || id;
  // 该章节所属的联盟多连战（四天王+冠军）；非联盟章返回 null
  function leagueBlock(chIdx) {
    const c = chapters[chIdx];
    if (!c) return null;
    const same = Object.keys(chapters).map(Number)
      .filter(k => chapters[k].r === c.r && chapters[k].league)
      .sort((a, b) => a - b);
    if (!same.length || same.indexOf(chIdx) < 0) return null;
    return same;
  }

  function buildFights(chIdx) {
    const block = leagueBlock(chIdx);
    const idxs = block || [chIdx];
    return idxs.map(i => {
      const c = chapters[i];
      if (!c || !c.t || !c.t.length) return null;
      const cap = c.cap || 100;
      const top = c.ace || cap;
      const base = c.t.map(x => x[1]);
      const maxBase = Math.max(...base, 1);
      const foes = c.t.map(([id, lv]) => {
        const sp = species[id];
        if (!sp) return null;
        // 游戏内敌人等级按章节上限等比缩放
        const lvl = Math.max(1, Math.round(lv * (top / maxBase)));
        return { id, lv: lvl, sp };
      }).filter(Boolean);
      if (!foes.length) return null;
      return { i, name: c.cn || c.n, who: c.b ? c.b[0] : '', cap, r: c.r, foes };
    }).filter(Boolean);
  }

  // 沿途权重：等级已到上限却仍被沿途小怪打死多次 → 提高沿途占比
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

  // ---------- 沿途实测样本 ----------
  // 把最近 10 场普通战斗的对手记下来，用它们的平均构成当沿途目标：
  // 单场对手每场都不同（用它会让推荐来回跳），平均之后既贴合真实小怪又稳定
  const ROUTE_KEY = 'pcs-route';
  function routeSamples(chIdx) {
    try {
      const all = JSON.parse(localStorage.getItem(ROUTE_KEY) || '{}');
      const arr = all[chIdx];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function sampleRoute(save, chIdx) {
    const b = save && save.adv && save.adv.battle;
    if (!b || !Array.isArray(b.enemies) || !b.enemies.length) return;
    const kind = b.kind || '';
    if (kind === 'league' || kind === 'static' || kind === 'legend') return;   // 首领/传说不算沿途
    const ids = b.enemies.map(e => e && e.id).filter(id => id && species[id]);
    if (!ids.length) return;
    const sig = ids.slice().sort((x, y) => x - y).join(',');
    let all = {};
    try { all = JSON.parse(localStorage.getItem(ROUTE_KEY) || '{}'); } catch (e) {}
    const arr = Array.isArray(all[chIdx]) ? all[chIdx] : [];
    if (arr.length && arr[arr.length - 1].sig === sig) return;    // 同一场不重复记
    arr.push({ sig: sig, ids: ids });
    while (arr.length > 10) arr.shift();
    all[chIdx] = arr;
    try { localStorage.setItem(ROUTE_KEY, JSON.stringify(all)); } catch (e) {}
  }
  function routeFightFromSamples(save, chIdx) {
    const samples = routeSamples(chIdx);
    if (!samples.length) return null;
    const c = chapters[chIdx] || {};
    const lv = Math.max(5, c.ace || c.cap || 50);
    const seen = new Map();
    for (const s2 of samples) for (const id of s2.ids) if (species[id]) seen.set(id, (seen.get(id) || 0) + 1);
    const ranked = [...seen.entries()].sort((x, y) => y[1] - x[1]);
    const foes = ranked.slice(0, 6).map(e => ({ id: e[0], lv: lv, sp: species[e[0]] }));
    if (!foes.length) return null;
    const tw = trashWeight(save, chIdx);
    // 主流属性：按「出现次数」加权，认出这条路真正在打什么
    const total = ranked.reduce((x, e) => x + e[1], 0) || 1;
    const typeW = new Map();
    for (const [id, n] of ranked) for (const t of (species[id] ? species[id][1] : [])) typeW.set(t, (typeW.get(t) || 0) + n / total);
    let domType = null, domW = 0;
    for (const [t, w] of typeW) if (w > domW) { domW = w; domType = t; }
    return {
      i: chIdx, name: '沿途实测（最近 ' + samples.length + ' 场）', who: '',
      cap: c.cap || 100, r: c.r, foes: foes, w: tw.w, trash: true, why: tw.why,
      domType: domType, domShare: domW,
    };
  }

  // 沿途目标（完整模型）：每场训练家用哪个职业、该职业能出哪些属性、从哪个区域池按权重抽，
  // 全部来自游戏数据（STORY.CHAPTERS[].steps + CLASS_TYPES + 遇敌表），不是瞎平均
  // 沿途中和目标：60% 来自整章模型（12 场训练家的真实职业分布），40% 来自最近实测样本
  function routeFightMerged(save, chIdx) {
    const c = chapters[chIdx] || {};
    const mix = RMIX[chIdx] || [];
    const samples = routeSamples(chIdx);
    if (!mix.length && !samples.length) return null;
    const acc = new Map();
    for (const e of mix) acc.set(e[0], (acc.get(e[0]) || 0) + e[1] * 0.6);
    if (samples.length) {
      const cnt = new Map();
      let tot = 0;
      for (const s2 of samples) for (const id of s2.ids) if (species[id]) { cnt.set(id, (cnt.get(id) || 0) + 1); tot++; }
      if (tot) for (const [id, n] of cnt) acc.set(id, (acc.get(id) || 0) + (n / tot) * 0.4);
    }
    const ranked = [...acc.entries()].sort((x, y) => y[1] - x[1]);
    const lv = Math.max(5, c.ace || c.cap || 50);
    const foes = ranked.slice(0, 6).map(e => ({ id: e[0], lv: lv, sp: species[e[0]] })).filter(f => f.sp);
    if (!foes.length) return null;
    const total = ranked.reduce((x, e) => x + e[1], 0) || 1;
    const typeW = new Map();
    for (const [id, w] of ranked) for (const t of (species[id] ? species[id][1] : [])) typeW.set(t, (typeW.get(t) || 0) + w / total);
    let domType = null, domW = 0;
    for (const [t, w] of typeW) if (w > domW) { domW = w; domType = t; }
    const tw = trashWeight(save, chIdx);
    return {
      i: chIdx, name: '沿途（模型+实测 ' + (RN[chIdx] || '?') + ' 场）', who: '', cap: c.cap || 100, r: c.r,
      foes: foes, w: tw.w, trash: true, why: tw.why, model: true, domType: domType, domShare: domW,
    };
  }

  function routeModelFight(save, chIdx) {
    const mix = RMIX[chIdx];
    const c = chapters[chIdx] || {};
    if (!mix || !mix.length) return null;
    const lv = Math.max(5, c.ace || c.cap || 50);
    const foes = mix.slice(0, 6).map(e => ({ id: e[0], lv: lv, sp: species[e[0]] })).filter(f => f.sp);
    if (!foes.length) return null;
    const tw = trashWeight(save, chIdx);
    // 这一路「主流属性」：用来重罚被整条路线克制的精灵（比如水区带岩石/地面就是送）
    const typeW = new Map();
    for (const e of mix) {
      const p = e[1] || 0;
      for (const t of (species[e[0]] ? species[e[0]][1] : [])) typeW.set(t, (typeW.get(t) || 0) + p);
    }
    let domType = null, domW = 0;
    for (const [t, w] of typeW) if (w > domW) { domW = w; domType = t; }
    return {
      i: chIdx, name: '沿途模型（' + (RN[chIdx] || '?') + ' 场）', who: '', cap: c.cap || 100, r: c.r,
      foes: foes, w: tw.w, trash: true, why: tw.why, model: true,
      domType: domType, domShare: domW,
    };
  }

  // 沿途训练家：用该章区域的真实遇敌池（游戏 trainerFor 就是从这取池），按职业属性过滤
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

  // 正在打的非首领战斗：用真实敌人当沿途目标，避免职业表缺失导致漏掉某属性
  function liveTrashFight(save, chIdx) {
    const b = save && save.adv && save.adv.battle;
    const en = b && Array.isArray(b.enemies) ? b.enemies.filter(e => e && e.hp > 0 && species[e.id]) : [];
    if (!en.length) return null;
    const ch = chapters[chIdx] || {};
    const bossNames = buildFights(chIdx).map(f => f.who).filter(Boolean);
    const trainer = b.trainer || '';
    const isBoss = b.league === true || b.kind === 'league' ||
      bossNames.some(n => n && (trainer === n || trainer.indexOf(n) >= 0));
    if (isBoss) return null;
    const tw = trashWeight(save, chIdx);
    return {
      i: chIdx, name: trainer || '当前对手', who: trainer || '', cap: ch.cap || 100, r: ch.r,
      foes: en.map(e => ({ id: e.id, lv: e.level, sp: species[e.id], hpMult: e.hpMult })),
      w: tw.w, trash: true, live: true, why: '正在打的' + trainer + '（' + tw.why + '）',
    };
  }

  // 首领 + 沿途训练家 的组合目标（首领权重 1，沿途 0.35）
  function fightsFor(save, chIdx) {
    const live = liveFight(save, chIdx);
    if (live && live.legend) return [Object.assign({}, live, { w: 1 })];
    const boss = live ? [live] : buildFights(chIdx);
    const out = boss.map(f => ({ ...f, w: 1 }));
    // 沿途目标：整章模型 + 实测样本 融合（只按样本会偏早期路段；只按模型又忽略实际）
    const tf = routeFightMerged(save, chIdx) || routeModelFight(save, chIdx) ||
               routeFightFromSamples(save, chIdx) || trashFight(save, chIdx);
    if (tf) out.push(tf);
    const lt = liveTrashFight(save, chIdx);
    // 当前这一场只做展示：单场对手每场都不同，参与打分会让推荐来回跳
    if (lt && (!tf || tf.foes.map(x => x.id).join() !== lt.foes.map(x => x.id).join())) {
      out.push(Object.assign({}, lt, { w: 0 }));
    }
    return out;
  }

  // 游戏里不同战斗的敌方伤害系数（CONFIG.ENEMY_DAMAGE），道馆另有 GYM_DAMAGE
  const ENEMY_DAMAGE = { wild: 0.85, trainer: 0.9, static: 1, legend: 1 };

  // 正在打的那一场：优先用存档里的实时敌人（传说区、游走传说、活动 boss 都不在章节表里）
  function liveFight(save, chIdx) {
    const b = save && save.adv && save.adv.battle;
    const en = b && Array.isArray(b.enemies) ? b.enemies.filter(e => e && e.hp > 0 && species[e.id]) : [];
    if (!en.length) return null;
    // 只认首领战：小怪/普通训练家打不过说明等级不够，不该按它调阵容
    // 例外：传说区 / static 遭遇战（超梦、三鸟、卡比兽这类）本身就是主目标，按首领对待
    const bossNames = buildFights(chIdx).map(f => f.who).filter(Boolean);
    const trainer = b.trainer || '';
    const ch = chapters[chIdx] || {};
    const zone = (save.adv && save.adv.zone) || null;
    const kind = b.kind || '';
    // adv.zone 在离开传说区域后还会留在存档里，所以只认 battle.kind
    const isLegend = kind === 'legend' || kind === 'static';
    const isBoss = b.league === true || kind === 'league' ||
      bossNames.some(n => n && (trainer === n || trainer.indexOf(n) >= 0));
    if (!isBoss && !isLegend) return null;
    const foeDmg = ((ENEMY_DAMAGE[kind] != null ? ENEMY_DAMAGE[kind] : 1) * (b.power || 1));
    return {
      i: chIdx,
      name: isLegend ? ('传说 · ' + (b.trainer || species[en[0].id][0]) + ' Lv' + en[0].level) : (ch.cn || ch.n || '当前战斗'),
      who: b.trainer || (isLegend ? species[en[0].id][0] : ''),
      cap: ch.cap || 100, r: ch.r, live: true,
      legend: isLegend, kind,
      zoneId: zone && zone.id,
      foeDmg: kind === 'league' || b.league === true ? null : foeDmg,
      rage: (en[0] && en[0].rage) || 0,
      rageMax: (en[0] && en[0].rageMax) || 8,
      foes: en.map(e => ({ id: e.id, lv: e.level, sp: species[e.id], hpMult: e.hpMult })),
    };
  }
  // ---------- 伤害模型 ----------
  // 输出：s=综合分，se=能克制的敌人数，t=主力输出属性，worst=最坏承受倍率
  function scoreOf(id, lv, f, ban) {
    const sp = species[id];
    if (!sp) return { s: 0, se: 0, t: null, worst: 1 };
    const myMoves = movesFor({ id: id, level: lv, ban: ban });
    const mine = sp[3];                     // hp,atk,def,spa,spd,spe
    const myTypes = sp[1];
    const myMaxHp = Math.max(1, maxHpOf(sp[3][0], lv, 1, 1));
    let off = 0, taken = 0, se = 0, bestT = null, bestV = 0, worst = 0, maxHit = 0;

    for (const foe of f.foes) {
      const fst = foe.sp[3];
      // 我打它：每个属性只取最强招
      let bm = { v: 0, e: 0, t: null };
      for (const mv of myMoves) {
        const t = mv[1], p = mv[2], isSpec = mv[3];
        if (!p) continue;
        const e = eff(t, foe.sp[1]);
        if (e <= 0) continue;
        const stab = myTypes.includes(t) ? 1.5 : 1;
        const atk = isSpec ? mine[3] : mine[1];
        const def = isSpec ? fst[4] : fst[2];
        const v = p * e * stab * (atk / Math.max(def, 30)) * (lv / foe.lv);
        if (v > bm.v) bm = { v, e, t };
      }
      off += bm.v;
      if (bm.e >= 2) se++;
      if (bm.v > bestV) { bestV = bm.v; bestT = bm.t; }
      // 它打我
      let im = 0;
      for (const mv of movesFor({ id: foe.id, level: foe.lv })) {
        const t = mv[1], p = mv[2], isSpec = mv[3];
        if (!p) continue;
        const e = eff(t, myTypes);
        if (e >= 2) worst = Math.max(worst, e);
        if (e <= 0) continue;
        const stab = foe.sp[1].includes(t) ? 1.5 : 1;
        const atk = isSpec ? fst[3] : fst[1];
        const def = isSpec ? mine[4] : mine[2];
        const v = p * e * stab * (atk / Math.max(def, 30)) * (foe.lv / lv) / myMaxHp;
        if (v > im) im = v;
      }
      const bossDmg = (cfg && cfg.GYM_DAMAGE) || 1.3;   // 道馆/首领伤害倍率
      maxHit = Math.max(maxHit, im * bossDmg);
      taken += im * bossDmg * 100;
    }

    const n = f.foes.length || 1;
    const legendFight = !!f.legend;
    const trashFight = !!f.trash;
    // 沿途战：掉血就是失败（不能换人、不能回血），所以承伤权重比首领战高得多
    const takenWeight = legendFight ? 0.05 : (trashFight ? 0.75 : 0.35);
    if (legendFight) {
      const st = strikeStatus(id, lv, ban);
      if (st) {
        // 中毒/灼伤：boss -25% 输出 + 每回合掉血；按命中概率折算成输出加成
        const extra = (off / n) * (st.status === 'paralysis' ? 0.10 : 0.25) * (st.chance / 100);
        const sc = off / n + extra - 0.05 * (taken / n);
        return { s: +sc.toFixed(1), se, t: bestT, worst: worst || 1, maxHit: +maxHit.toFixed(2), strike: st.status };
      }
    }
    let s = off / n - takenWeight * (taken / n);
    // 被「这一路的主流属性」克制：直接重罚（水区带岩石/地面这种就是送人头）
    if (trashFight && f.domType) {
      const dm = eff(f.domType, myTypes);
      if (dm >= 4) s *= 0.15;
      else if (dm >= 2) s *= 0.5;
    }
    // 会被一击打死的，输出再高也不能上（传说战是 DPS 赛跑，不套这条）
    if (!legendFight) {
      if (maxHit >= 1) s *= 0.15;
      else if (maxHit >= 0.6) s *= 0.6;
    }
    return { s: +s.toFixed(1), se, t: bestT, worst: worst || 1, maxHit: +maxHit.toFixed(2) };
  }

  // 游戏规则：来自某地区的精灵只能在同地区上场；该地区联盟通关后，所有地区都能上场
  // （对应游戏内文案 "Vient de {reg} : combat à {reg}, ou partout après la Ligue de {to}"）
  // 复刻 Game.regionCleared(region)：
  //   (adv.unlocked || 0) > 该区最后一章  ||  持有该区最后一章的徽章
  // 存档 adv.unlocked 是 0 基章节号，所以用 lastId - 1 比较
  function leagueCleared(save, regionKey) {
    if (!regionKey) return false;
    let lastId = -1;
    for (const k of Object.keys(chapters)) {
      if (chapters[k].r === regionKey) lastId = Math.max(lastId, Number(k));
    }
    if (lastId < 0) return false;
    const adv = (save && save.adv) || {};
    if ((adv.unlocked || 0) > lastId - 1) return true;
    const badge = chapters[lastId] && chapters[lastId].badge;
    return !!(badge && Array.isArray(adv.badges) && adv.badges.indexOf(badge) >= 0);
  }

  function recommend(save, fights, chIdx) {
    const regKey = fights[0] && fights[0].r;
    const all = (save.mons || []).filter(m => m && species[m.id] && m.level >= 5);
    const openAll = (fights[0] && fights[0].legend) ? true : leagueCleared(save, regKey);
    // 严格跟随上阵界面的锁：未通关本区联盟前，只有本地区的精灵能上（不足 6 只就只推可用的那几只）
    const box = (regKey && !openAll) ? all.filter(m => !m.reg || m.reg === regKey) : all;
    const scored = box.map(m => ({
      m, per: fights.map(f => scoreOf(m.id, m.level, f, m.ban)),
    }));
    const obj = sel => {
      let sum = 0;
      for (let i = 0; i < fights.length; i++) {
        const ss = sel.map(x => x.per[i].s).sort((a, b) => b - a);
        const w = [1, 0.7, 0.5, 0.35, 0.22, 0.12];
        const fw = (typeof fights[i].w === 'number') ? fights[i].w : 1;   // 注意：w=0 也要生效（||1 会把它吃掉）
        for (let k = 0; k < w.length; k++) sum += (ss[k] || 0) * w[k] * fw;
      }
      return sum;
    };
    const picked = [];
    const usedId = new Set();
    const usedFam = new Set();
    const inTeam = new Set(save.team || []);
    while (picked.length < 6 && picked.length < scored.length) {
      let best = null, bestV = -Infinity;
      for (const cand of scored) {
        if (usedId.has(cand.m.uid)) continue;
        const fk = famOf(cand.m.id);
        if (usedFam.has(fk)) continue;            // 同一进化家族不能同队（游戏 holdsOne 规则）
        // 已在队里的略微加权，避免无谓换人
        // 注意：不按「当前血量」排——失败会 healTeam 全队回满，残血只是暂时的；
        // 血量只在续航里体现（满血续航 vs 当前血量续航 两个数）
        const v = obj([...picked, cand]) * (inTeam.has(cand.m.uid) ? 1.02 : 1);
        if (v > bestV) { bestV = v; best = cand; }
      }
      if (!best) break;
      picked.push(best); usedId.add(best.m.uid); usedFam.add(famOf(best.m.id));
    }
    picked.sort((a, b) => b.per[0].s - a.per[0].s);

    // 续航优化：等级到上限仍反复阵亡时，优先保证「两回复点之间能连打下来」
    const teamOf = sel => sel.map(c => ({ id: c.m.id, level: c.m.level, ban: c.m.ban, hpNow: c.m.hp }));
    const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);
    let best = picked;
    let bestScore = obj(picked);
    let surv = survivalOf(teamOf(picked), chIdx, need + 2).fought;
    if (surv < need + 1) {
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

    // 传说战：boss 吃「中毒（特攻−25%）」还是「灼伤（物攻−25%）」取决于它主要用特攻还是物攻，
    // 队里最好留一只会上这个状态的——这比多堆一点输出管用
    let wantStatus = null;
    if (fights[0] && fights[0].legend) {
      const foe = fights[0].foes[0];
      const bm = foe ? bestMoveOf(foe.id, foe.lv, []) : null;
      wantStatus = (bm && bm.isSpec) ? 'poison' : 'burn';
      const capOf = c => {
        const st = strikeStatus(c.m.id, c.m.level, c.m.ban);
        return st && (st.status === wantStatus || st.status === 'paralysis') ? st : null;
      };
      if (!best.some(capOf)) {
        let cand = null, candSt = null;
        for (const c of scored) {
          if (best.some(x => x.m.uid === c.m.uid)) continue;
          if (best.some(x => famOf(x.m.id) === famOf(c.m.id))) continue;
          const st = capOf(c);
          if (!st) continue;
          if (!cand || c.per[0].s > cand.per[0].s) { cand = c; candSt = st; }
        }
        if (cand && best.length === 6) {
          // 换掉输出最低、且不是唯一状态源的那只
          const weakest = best.slice().sort((x, y) => x.per[0].s - y.per[0].s)[0];
          best = best.filter(x => x.m.uid !== weakest.m.uid).concat([cand]);
          best.sort((a, b) => b.per[0].s - a.per[0].s);
        }
      }
    }
    // 顺序优化：暴鲤龙这类清早期小怪强但会被水克，放前面先死，后面的水系就没人管；
    // 用「交换两只位置，续航变好就采纳」的局部搜索找更稳的顺序
    if (best.length === 6) {
      const survOrd = arr => survivalOf(arr.map(c => ({ id: c.m.id, level: c.m.level, ban: c.m.ban })), chIdx, need + 2).fought;
      let cur = best.slice(), curV = survOrd(cur);
      for (let round = 0; round < 3; round++) {
        let improved = false;
        for (let i = 0; i < cur.length; i++) {
          for (let j = i + 1; j < cur.length; j++) {
            const t = cur.slice();
            const tmp = t[i]; t[i] = t[j]; t[j] = tmp;
            const v = survOrd(t);
            if (v > curV) { cur = t; curV = v; improved = true; }
          }
        }
        if (!improved) break;
      }
      best = cur; surv = curV;
    }

    // 续航优先重排：卡线或不够时，用「每加一只都让续航最大」的贪心再挑一遍，
    // 只要续航更好就采用（打不打得过沿途，比单纯伤害分重要）
    if (surv < need + 1) {
      const cands = scored.slice().sort((x, y) => y.per[0].s - x.per[0].s).slice(0, 140);
      // 用「满血」评估：失败会全队回满，阵容强度要按满血算，否则 0 血的强怪会被排掉
      const survOf = sel => survivalOf(sel.map(c => ({ id: c.m.id, level: c.m.level, ban: c.m.ban })), chIdx, need + 2).fought;
      const g = [];
      for (let k = 0; k < 6; k++) {
        let bp = null, bs = -1, bsc = -1e9;
        for (const c of cands) {
          if (g.some(x => x.m.uid === c.m.uid)) continue;
          if (g.some(x => famOf(x.m.id) === famOf(c.m.id))) continue;
          const sv2 = survOf([...g, c]);
          const sc2 = obj([...g, c]);
          if (sv2 > bs || (sv2 === bs && sc2 > bsc)) { bp = c; bs = sv2; bsc = sc2; }
        }
        if (!bp) break;
        g.push(bp);
      }
      if (g.length === 6) {
        const gs = survOf(g);
        if (gs > surv) { best = g; surv = gs; bestScore = obj(g); }
        best.sort((a, b) => b.per[0].s - a.per[0].s);
      }
    }
    // 和「当前队伍」比一比：没有实打实的提升就别动（换阵会刷新页面、打乱顺序，代价不小）
    let keptCurrent = false;
    try {
      const mobj = new Map((save.mons || []).map(m => [m.uid, m]));
      const curUids = (save.team || []).filter(u => mobj.has(u));
      if (curUids.length === 6) {
        const curSel = curUids.map(u => ({
          m: mobj.get(u),
          per: fights.map(f => scoreOf(mobj.get(u).id, mobj.get(u).level, f, mobj.get(u).ban)),
        }));
        const survCur = survivalOf(curSel.map(c => ({ id: c.m.id, level: c.m.level, ban: c.m.ban })), chIdx, need + 2).fought;
        const valCur = obj(curSel);
        // 续航不差于新方案就保持当前队伍（换阵要刷新页面，收益不明显就别动）
        if (survCur >= surv) {
          best = curSel; surv = survCur; bestScore = valCur; keptCurrent = true;
        }
      }
    } catch (e) {}

    return { picked: best, poolSize: scored.length, openAll, restricted: box !== all, survival: surv, need, wantStatus, keptCurrent };
  }

  // ---------- 方案锁定（粘性）----------
  // 只在「换章 / 锁定成员不在了 / 新方案明显更好(≥10%) / 锁定方案续航崩了」时才换，
  // 手动点「重新计算」可强制重算。目的：一套阵容定住，不再反反复复。
  const PIN_KEY = 'pcs-pin';
  const PIN_GAIN = 1.10;          // 新方案要比锁定方案好 10% 以上才换
  const PIN_HOLD = 600000;        // 定下方案后 10 分钟内不再改（给沿途样本攒够的时间）
  function teamValue(save, fights, uids) {
    const mons = new Map((save.mons || []).map(m => [m.uid, m]));
    const sel = uids.map(u => mons.get(u)).filter(Boolean)
      .map(m => ({ m, per: fights.map(f => scoreOf(m.id, m.level, f, m.ban)) }));
    let sum = 0;
    for (let i = 0; i < fights.length; i++) {
      const ss = sel.map(x => x.per[i].s).sort((a, b) => b - a);
      const w = [1, 0.7, 0.5, 0.35, 0.22, 0.12];
      const fw = (typeof fights[i].w === 'number') ? fights[i].w : 1;
      for (let k = 0; k < w.length; k++) sum += (ss[k] || 0) * w[k] * fw;
    }
    return sum;
  }
  function packPicked(save, fights, uids) {
    const mons = save.mons || [];
    return uids.map(u => mons.filter(m => m.uid === u)[0]).filter(Boolean)
      .map(m => ({ m, per: fights.map(f => scoreOf(m.id, m.level, f, m.ban)) }));
  }
  function readPin() {
    try {
      const p = JSON.parse(localStorage.getItem(PIN_KEY) || 'null');
      return p && Array.isArray(p.want) && p.want.length === 6 ? p : null;
    } catch (e) { return null; }
  }
  function writePin(uids, chIdx, val) {
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify({ v: VERSION, want: uids.slice(), ch: chIdx, at: Date.now(), val: val }));
    } catch (e) {}
  }
  function pinRec(save, fights, chIdx, pin, forceNote) {
    const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);
    let surv = 0;
    try {
      const mobj = new Map((save.mons || []).map(m => [m.uid, m]));
      surv = survivalOf(pin.want.map(u => ({ id: mobj.get(u).id, level: mobj.get(u).level, ban: mobj.get(u).ban, hpNow: mobj.get(u).hp })), chIdx, need + 2).fought;
    } catch (e) {}
    return {
      picked: packPicked(save, fights, pin.want), poolSize: 0, openAll: false, restricted: false,
      survival: surv, need: need, wantStatus: pin.wantStatus || null, cached: true,
      pinned: true, pinAt: pin.at || 0, pinNote: forceNote || '',
    };
  }
  function getRec(save, fights, chIdx, force) {
    const cand = recommend(save, fights, chIdx);
    const candUids = cand.picked.map(p => p.m.uid);
    const mons = new Map((save.mons || []).map(m => [m.uid, m]));
    const pin = readPin();
    const pinOk = pin && pin.want.every(u => mons.has(u));
    if (force || !pinOk || pin.ch !== chIdx) {
      const v = teamValue(save, fights, candUids);
      writePin(candUids, chIdx, v);
      cand.cached = false; cand.pinned = false;
      return cand;
    }
    // 刚定下的 10 分钟内不再改（否则沿途样本还在涨，会连着换几次）
    if (!force && (Date.now() - (pin.at || 0)) < PIN_HOLD) {
      return pinRec(save, fights, chIdx, pin,
        '锁定中（' + Math.max(0, Math.round((PIN_HOLD - (Date.now() - (pin.at || 0))) / 60000)) + ' 分钟后才考虑重算）');
    }
    // 锁定方案还在：只有明显更好、或锁定方案续航已经不达标时才换
    const pinVal = teamValue(save, fights, pin.want);
    const candVal = teamValue(save, fights, candUids);
    let why = '';
    let take = false;
    if (candVal > pinVal * PIN_GAIN) { take = true; why = '新方案好 ' + Math.round((candVal / Math.max(pinVal, 0.001) - 1) * 100) + '%'; }
    if (!take) {
      try {
        const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);
        const sv = survivalOf(pin.want.map(u => ({ id: mons.get(u).id, level: mons.get(u).level, ban: mons.get(u).ban })), chIdx, need + 2).fought;
        if (sv < need && typeof cand.survival === 'number' && cand.survival > sv) { take = true; why = '锁定方案续航 ' + sv + '/' + need + ' 不达标'; }
      } catch (e) {}
    }
    if (take) {
      writePin(candUids, chIdx, candVal);
      cand.cached = false; cand.pinned = false; cand.pinNote = why;
      return cand;
    }
    return pinRec(save, fights, chIdx, pin, '锁定中（新方案只高 ' + Math.round((candVal / Math.max(pinVal, 0.001) - 1) * 100) + '%，不够 ' + Math.round((PIN_GAIN - 1) * 100) + '%）');
  }

  // ---------- 续航：无回复连打，能撑过几场 ----------
  function survivalOf(team, chIdx, maxFights) {
    const c = chapters[chIdx] || {};
    const pool = (trashPool && trashPool[chIdx]) || [];
    if (!pool.length || !team.length) return { fought: 0, wiped: false, left: team.length, need: 1 };
    const lv = Math.max(5, c.ace || c.cap || 50);
    const need = Math.max(1, ((needFights && needFights[chIdx]) || {}).need || 1);
    const limit = maxFights || (need + 2);
    const mix = RMIX[chIdx];
    // 固定种子：同一章同一队伍每次算出来一样（可复现），但按真实概率抽对手
    let seed = 1234567 + chIdx * 7919;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const draw = () => {
      if (!mix || !mix.length) return pool[(Math.random() * pool.length) | 0];
      let r = rnd();
      for (const e of mix) { r -= e[1]; if (r <= 0) return e[0]; }
      return mix[0][0];
    };
    let A = team.map(m => {
      const mx = maxHpOf(species[m.id][3][0], m.level, statMult(m), 1);
      let hp = mx;
      if (m.hpNow != null) hp = Math.max(0, Math.min(mx, m.hpNow));   // 用当前血量起算（游戏没有主动回血）
      return { id: m.id, lv: m.level, hp: hp };
    }).filter(x => x.hp > 0);
    let fought = 0;
    for (let f = 0; f < limit; f++) {
      // 用池子里最强的几只（按种族值总和降序），避免鲤鱼王这类打不死人的把续航算虚高
      const foes = [];
      for (let k = 0; k < 3; k++) {
        const id = draw();
        if (!id || !species[id]) continue;
        foes.push({ id, lv, hp: maxHpOf(species[id][3][0], lv, 1, 1) });
      }
      if (!foes.length) break;
      let i = 0, j = 0, tn = 0;
      while (i < A.length && j < foes.length && tn++ < 400) {
        const a = A[i], b = foes[j];
        const pa = species[a.id], pb = species[b.id];
        const first = statOf(pa[3][5], a.lv, 1) >= statOf(pb[3][5], b.lv, 1);
        const hA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, 1, 1); };
        const hB = () => { a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, 1, 1, 1); };
        if (first) { hA(); if (b.hp > 0) hB(); } else { hB(); if (a.hp > 0) hA(); }
        if (a.hp <= 0) i++;
        if (b.hp <= 0) j++;
      }
      if (j < foes.length) return { fought, wiped: true, left: 0, need };
      A = A.slice(i);
      fought++;
    }
    return { fought, wiped: false, left: A.length, need };
  }

  // ---------- 用真实公式模拟胜率 ----------
  // 直接复刻 Game.statsOf / maxHp：
  //   statsOf: floor((floor(2*base*lv/100)+5) * mult)
  //   maxHp  : floor(statsOf.hp * min(2.5, 1+1.5*lv/100) * 1.1 * hpMult)
  const statMult = m => (1 + (m && m.shiny ? 0.1 : 0)) * ((m && m.statMult) || 1);
  const statOf = (base, lv, mult) => Math.floor((Math.floor(2 * base * lv / 100) + 5) * (mult || 1));
  const hpStatOf = (baseHp, lv, mult) => Math.floor((Math.floor(2 * baseHp * lv / 100) + lv + 10) * (mult || 1));
  const maxHpOf = (baseHp, lv, mult, hpMult) =>
    Math.floor(hpStatOf(baseHp, lv, mult) * Math.min(2.5, 1 + 1.5 * lv / 100) * 1.1 * (hpMult || 1));

  function bestMoveOf(id, lv, foeTypes, ban) {
    const sp = species[id];
    if (!sp) return null;
    let best = null;
    for (const mv of movesFor({ id: id, level: lv, ban: ban })) {
      const t = mv[1], power = mv[2], isSpec = mv[3];
      if (!power) continue;
      const e = eff(t, foeTypes);
      if (e <= 0) continue;
      const stab = sp[1].includes(t) ? 1.5 : 1;
      const v = power * e * stab;
      const acc = mv[6] == null ? 100 : mv[6];
      if (!best || v > best.v) best = { t, power, isSpec, e, v, status: mv[4], chance: mv[5], acc };
    }
    return best;
  }

  // 控制招的期望收益（状态机制来自游戏代码：睡眠 1-3 回合、麻痹 25%/3 回合、中毒灼伤 5 回合每回合 1/8）
  const STATUS_RANK = { sleep: 6, paralysis: 5, freeze: 4, confusion: 3, tri: 3, poison: 2, burn: 1 };
  function controlOf(id, lv, ban) {
    const sp = species[id];
    if (!sp) return null;
    let best = null;
    for (const mv of movesFor({ id: id, level: lv, ban: ban })) {
      const st = mv[4], ch = mv[5] || 0;
      if (!st || !ch) continue;
      const v = (STATUS_RANK[st] || 0) * 100 + ch;
      if (!best || v > best.v) best = { status: st, chance: ch, v };
    }
    return best;
  }

  // 换算成「敌方停手回合数」与「持续伤害占最大血量的比例」
  function statusEffect(id, lv, ban) {
    const c = controlOf(id, lv, ban);
    if (!c) return { skip: 0, dot: 0 };
    const pr = c.chance / 100;
    if (c.status === 'sleep') return { skip: 2 * pr, dot: 0 };
    if (c.status === 'freeze') return { skip: 2 * pr, dot: 0 };
    if (c.status === 'paralysis') return { skip: 0.75 * pr, dot: 0 };   // 3 回合 × 25%
    if (c.status === 'confusion') return { skip: 0.5 * pr, dot: 0 };
    if (c.status === 'poison' || c.status === 'burn') return { skip: 0, dot: 5 * 0.125 * pr }; // 5 回合 × 1/8
    return { skip: 0, dot: 0 };
  }

  // 固定种子的 mulberry32：同一场战斗每次模拟结果一致（可复现），但保留会心/命中/浮动
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dmgOf(atkId, atkLv, defId, defLv, mult, mulA, mulD, atkBan, rnd) {
    const A = species[atkId], D = species[defId];
    if (!A || !D) return 1;
    const mv = bestMoveOf(atkId, atkLv, D[1], atkBan);
    if (!mv) return 1;
    const a = statOf(mv.isSpec ? A[3][3] : A[3][1], atkLv, mulA);
    const dd = statOf(mv.isSpec ? D[3][4] : D[3][2], defLv, mulD);
    const acc = mv.acc == null ? 100 : mv.acc;
    if (rnd && rnd() * 100 > acc) return 0;                       // 未命中
    const raw = (2 * atkLv / 5 + 2) * mv.power * a / Math.max(1, dd) / 50 + 2;
    const stab = A[1].includes(mv.t) ? 1.5 : 1;
    let d = Math.floor(raw * stab * mv.e * Math.pow(1.06, atkLv - defLv) * (mult || 1));
    if (rnd) {
      if (rnd() < 1 / 16) d = Math.floor(d * 1.5);                // 会心
      d = Math.floor(d * (0.85 + rnd() * 0.15));                  // 伤害浮动 0.85~1.00
    }
    return Math.max(1, d);
  }

  // 简化 1v1 顺序战，返回是否胜利
  function simulate(mine, foes, foeHpMult, foeDmg, rnd) {
    const A = mine.map(m => {
      const mu = statMult(m);
      const mx = maxHpOf(species[m.id][3][0], m.level, mu, 1);
      return { id: m.id, lv: m.level, mul: mu, hp: mx, max: mx, ban: m.ban };
    });
    const B = foes.map(f => {
      const sp = species[f.id];
      const hm = (f.hpMult != null) ? f.hpMult : foeHpMult;
      return { id: f.id, lv: f.lv, mul: 1, hp: Math.max(1, maxHpOf(sp[3][0], f.lv, 1, hm)), max: maxHpOf(sp[3][0], f.lv, 1, hm) };
    });
    let i = 0, j = 0, turns = 0;
    while (i < A.length && j < B.length && turns++ < 300) {
      const a = A[i], b = B[j];
      const spA = species[a.id], spB = species[b.id];
      // 新上场的一对：结算一次控制招（停手回合数 + 持续伤害）
      if (a.fresh !== false) {
        const se = statusEffect(a.id, a.lv, a.ban), foeSe = statusEffect(b.id, b.lv);
        b.skipLeft = (b.skipLeft || 0) + se.skip;
        a.skipLeft = (a.skipLeft || 0) + foeSe.skip;
        if (se.dot > 0) b.hp -= Math.min(b.hp - 1, Math.round(b.max * se.dot));
        if (foeSe.dot > 0) a.hp -= Math.min(a.hp - 1, Math.round(a.max * foeSe.dot));
        a.fresh = false;
      }
      const sa = statOf(spA[3][5], a.lv), sb = statOf(spB[3][5], b.lv);
      const first = sa > sb || (sa === sb && (!rnd || rnd() < 0.5));
      const hitA = () => { b.hp -= dmgOf(a.id, a.lv, b.id, b.lv, 1, a.mul, b.mul, a.ban, rnd); };
      const hitB = () => {
        if (b.skipLeft > 0) { b.skipLeft -= 1; return; }    // 被控制，跳过这一回合
        a.hp -= dmgOf(b.id, b.lv, a.id, a.lv, foeDmg, b.mul, a.mul, null, rnd);
      };
      if (first) { hitA(); if (b.hp > 0) hitB(); } else { hitB(); if (a.hp > 0) hitA(); }
      if (a.hp <= 0) i++;
      if (b.hp <= 0) j++;
    }
    return j >= B.length && i < A.length;
  }

  // 传说区/团体战模型：6 只同时在场（游戏 battle.allies 6 格），每回合全体出手，对手每回合只打一只
  function simulateRaid(mine, foe, hpMult, foeDmg, rnd, rageMax, rageStart) {
    const A = mine.map(m => {
      const mu = statMult(m);
      const mx = maxHpOf(species[m.id][3][0], m.level, mu, 1);
      return { id: m.id, lv: m.level, mul: mu, hp: mx, max: mx, ban: m.ban };
    });
    const spF = species[foe.id];
    const fMax = Math.max(1, maxHpOf(spF[3][0], foe.lv, 1, hpMult));
    const B = { id: foe.id, lv: foe.lv, hp: fMax, max: fMax };
    // 游戏规则（battle 里看到的）：每回合怒气 +1；怒气满那一回合 boss 用 BURST 打全体，否则 COUNTER 打一只
    // LEGEND_ZONE: COUNTER=0.3, BURST=1 → 爆发伤害 ≈ 普通命中的 3.33 倍
    const RMAX = Math.max(1, rageMax || 8);
    const BURST_MULT = 1 / 0.3;
    let rage = Math.max(0, Math.min(RMAX - 1, rageStart || 0));
    let dealt = 0, turns = 0;
    while (turns++ < 200 && B.hp > 0) {
      for (const a of A) {
        if (a.hp <= 0) continue;
        const d = dmgOf(a.id, a.lv, B.id, B.lv, 1, a.mul, 1, a.ban, rnd);
        if (d > 0) { B.hp -= d; dealt += d; }
        if (B.hp <= 0) break;
      }
      if (B.hp <= 0) break;
      const alive = A.filter(x => x.hp > 0);
      if (!alive.length) break;
      rage = Math.min(RMAX, rage + 1);
      if (rage >= RMAX) {
        rage = 0;                                   // 怒气满：全体吃爆发
        for (const a of alive) a.hp -= dmgOf(B.id, B.lv, a.id, a.lv, foeDmg * BURST_MULT, 1, a.mul, null, rnd);
      } else {
        // 否则只打一只（简化为血量最多的那只）
        alive.sort((x, y) => y.hp - x.hp);
        const t = alive[0];
        t.hp -= dmgOf(B.id, B.lv, t.id, t.lv, foeDmg, 1, t.mul, null, rnd);
      }
    }
    const wiped = A.every(x => x.hp <= 0);
    return { win: B.hp <= 0, dealt: dealt, pct: dealt / fMax, hpLeft: Math.max(0, B.hp), max: fMax, wiped: wiped, turns: turns };
  }

  function winRate(mine, fight, save) {
    const isObj = fight && !Array.isArray(fight);
    const foes = isObj ? (fight.foes || []) : (fight || []);
    let hpMult = 1, dmg = (cfg && cfg.GYM_DAMAGE) || 1.3;
    if (isObj && typeof fight.foeDmg === 'number' && fight.foeDmg > 0) dmg = fight.foeDmg;
    if (isObj && typeof fight.hpMult === 'number') hpMult = fight.hpMult;
    const live = save && save.adv && save.adv.battle && save.adv.battle.enemies;
    if (Array.isArray(live) && live[0] && typeof live[0].hpMult === 'number') hpMult = live[0].hpMult;
    if (!mine.length || !foes.length) return 0;
    let w = 0;
    const base = (mine[0] && mine[0].id ? mine[0].id : 1) * 7919 + (foes[0] && foes[0].id ? foes[0].id : 1) * 104729
      + (mine.length ? mine.reduce((x, m) => x + (m.level || 0), 0) : 0) * 31;
    const RUNS = 120;
    const raid = isObj && fight.legend;
    let pctSum = 0, turnSum = 0, wipedN = 0;
    for (let k = 0; k < RUNS; k++) {
      const rnd = makeRng(base + k * 2654435761);
      if (raid) {
        const r = simulateRaid(mine, foes[0], hpMult, dmg, rnd, fight.rageMax, fight.rage);
        if (r.win) w++;
        pctSum += r.pct;
        turnSum += r.turns; wipedN += r.wiped ? 1 : 0;
      } else if (simulate(mine, foes, hpMult, dmg, rnd)) w++;
    }
    if (raid) {
      const pct = Math.round(Math.min(1, pctSum / RUNS) * 100);
      try {
        fight.chipPct = pct;
        fight.avgTurns = Math.round(turnSum / RUNS);
        fight.wipedRate = Math.round(wipedN / RUNS * 100);
      } catch (e) {}
    }
    return Math.round(w / RUNS * 100);
  }
  // ---------- 写入 / 自动 ----------
  const AUTO_KEY = 'pcs-auto2';
  const LAST_KEY = 'pcs-last-apply';
  const SWAP_AT_KEY = 'pcs-last-swap-at';      // 最近一次真正换阵的时间（不受其它分支覆盖）
  const SWAP_WANT_KEY = 'pcs-last-swap-want';  // 最近一次换上去的目标阵容
  const autoOn = () => {
    const v = localStorage.getItem(AUTO_KEY);
    return v === null ? true : v === '1';
  };
  let lastDecide = '尚未运行';

  function applyTeam(uids) {
    pcsTrace('applyTeam');
    try {
      var lg = JSON.parse(localStorage.getItem('pcs-swap-log') || '[]');
      var sv0 = readSave() || {};
      lg.push({ at: Date.now(), page: window.__pcsPageId || '?', ch: (sv0.adv && sv0.adv.chapter != null) ? sv0.adv.chapter + 1 : null, from: (sv0.team || []).slice(), to: uids.slice() });
      if (lg.length > 20) lg = lg.slice(-20);
      localStorage.setItem('pcs-swap-log', JSON.stringify(lg));
    } catch (e) {}
    const KEY = 'gachamon-save-v1';
    const raw = localStorage.getItem(KEY);
    if (!raw) { alert('没读到存档'); return; }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { alert('存档解析失败'); return; }
    const valid = new Set((parsed.mons || []).map(m => m.uid));
    const want = uids.slice(0, 6).filter(u => valid.has(u));
    if (want.length < 6) { alert('目标阵容里有存档中不存在的精灵，已取消'); return; }
    try { localStorage.setItem('gachamon-save-backup-v1', raw); } catch (e) {}
    const orig = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      if (k === KEY) { try { const o = JSON.parse(v); o.team = want; v = JSON.stringify(o); } catch (e) {} }
      return orig(k, v);
    };
    // 说明：不再自动写 ban。游戏的 learnAll 自己就有「同属性按等级只保留威力递增」的裁剪，
    // 我们要禁的「同属性弱招」在它的招式表里根本不存在，写进去也不会显示/生效。
    try {
      parsed.team = want;
      orig(KEY, JSON.stringify(parsed));
    } catch (e) { alert('写存档失败：' + e.message); return; }
    setTimeout(() => location.reload(), 150);
  }

  function restoreTeam() {
    pcsTrace('restoreTeam');
    const bak = localStorage.getItem('gachamon-save-backup-v1');
    if (!bak) { alert('没有备份'); return; }
    localStorage.setItem('gachamon-save-v1', bak);
    localStorage.removeItem('gachamon-save-backup-v1');
    setTimeout(() => location.reload(), 150);
  }

  function autoTick(dry) {
    pcsTrace('tick');
    const save = readSave();
    if (!save) { lastDecide = '读不到存档'; return; }
    const adv = save.adv || {};
    const chIdx = (adv.chapter ?? 0) + 1;
    const liveNow = liveFight(save, chIdx);
    try { sampleRoute(save, chIdx); } catch (e) {}
    const fights = fightsFor(save, chIdx);
    const g = (adv.gyms || {})[adv.chapter] || {};
    let gymLoss = 0;
    for (const k of Object.keys(g)) gymLoss += (g[k] && g[k].l) || 0;
    const deathLoss = (adv.deaths || {})[adv.chapter] || 0;
    const loss = Math.max(gymLoss, deathLoss);
    let st = null;
    try { st = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) {}
    const now = Date.now();
    const inLeague = !!(adv.battle && adv.battle.league);
    const info = `${chLabel(chIdx)} · 败场 ${loss}（阵亡 ${deathLoss}/道馆 ${gymLoss}）· ` +
      `${inLeague ? '联盟连战中' : adv.battle ? '普通战斗中' : '空闲'} · 记录 ${st ? `${chLabel(st.ch)}/败${st.loss}` : '无'}`;
    const saveState = extra => localStorage.setItem(LAST_KEY, JSON.stringify(
      Object.assign({ ch: chIdx, loss, at: now }, extra || {})));

    if (!autoOn()) { lastDecide = info + ' → 不换：自动已关闭'; return; }
    if (!fights.length) { lastDecide = info + ' → 不换：本章无首领'; return; }
    if (inLeague) { lastDecide = info + ' → 不换：联盟连战中'; return; }
    if (!st) {
      saveState();
      if (loss === 0) { lastDecide = info + ' → 记录基线，没输过不换'; return; }
    } else {
      if (st.ch !== chIdx) { saveState(); lastDecide = info + ' → 换章，重置基线'; return; }
      if (loss <= st.loss) { lastDecide = info + ' → 没有新失败，不换'; return; }
      if (now - st.at < 300000) { lastDecide = info + ' → 冷却中'; return; }
    }
    if (fights[0] && fights[0].legend) {
      lastDecide = info + ' → 传说战不自动换阵（看面板建议，手动点应用）';
      return;
    }
    const { picked } = getRec(save, fights, chIdx);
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
    const lastSwapWant = localStorage.getItem(SWAP_WANT_KEY) || '';
    if (st && st.want === setOf(want)) {
      saveState({ swapped: false, want: st.want });
      lastDecide = info + ' → 这套目标此前已换过，不再重复';
      return;
    }
    if (lastSwapWant && lastSwapWant === setOf(want)) {
      lastDecide = info + ' → 这套阵容上次已经换上了，不重复换';
      return;
    }
    // 两次换阵之间至少隔 10 分钟，防止刷新→新战斗→又换 的连环换阵
    let lastSwapAt = 0;
    try { lastSwapAt = parseInt(localStorage.getItem(SWAP_AT_KEY) || '0', 10) || 0; } catch (e) {}
    if (lastSwapAt && now - lastSwapAt < 600000) {
      lastDecide = info + ' → 刚换过阵（' + Math.round((now - lastSwapAt) / 60000) + ' 分钟前），间隔不足 10 分钟';
      return;
    }
    // 和当前队伍只差 1 只就别折腾了，收益抵不过刷新一次的风险
    let diffN = 0;
    for (const u of want) if ((save.team || []).indexOf(u) < 0) diffN++;
    // 至少新增 2 次阵亡才动，避免死一次就换一次
    if (st && loss - st.loss < 2) {
      lastDecide = info + ' → 新增阵亡不足 2 次，先不换';
      return;
    }
    if (Date.now() - lastUserAt < 15000) { lastDecide = info + ' → 你正在操作，稍后再换阵'; return; }
    if (dry) { lastDecide = info + ' → 条件满足，下次检查换阵'; return; }
    if (diffN < 2) { lastDecide = info + ' → 只差 ' + diffN + ' 只，不换'; return; }
    try {
      localStorage.setItem(SWAP_AT_KEY, String(now));
      localStorage.setItem(SWAP_WANT_KEY, setOf(want));
      writePin(want, chIdx, 0);
    } catch (e) {}
    try { localStorage.setItem('pcs-swaps', String((parseInt(localStorage.getItem('pcs-swaps') || '0', 10) || 0) + 1)); } catch (e) {}
    saveState({ swapped: true, want: setOf(want) });
    lastDecide = info + ' → 执行换阵';
    applyTeam(want);
  }

  // 用户最近一次操作（点/键/滚轮）：自动动作（点继续、换阵刷新）遇到用户操作时要让路
  let lastUserAt = 0;
  try {
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t =>
      window.addEventListener(t, () => { lastUserAt = Date.now(); }, { passive: true, capture: true }));
  } catch (e) {}

  // 自动点「继续」：每章结束/失败后需要点一下才会进下一章，这里长期驻留
  let contClicks = 0;
  let contLastAt = 0;
  const CONT_WORDS = ['继续', 'Continuer', '继续游戏'];

  function autoContinueOnce() {
    const now = Date.now();
    if (now - contLastAt < 800) return;              // 防连点
    if (now - lastUserAt < 8000) return;             // 你刚点过东西，别抢你的操作
    const btns = [...document.querySelectorAll('button')];
    const btn = btns.find(b => {
      const txt = (b.textContent || '').trim();
      if (!CONT_WORDS.includes(txt)) return false;
      if (b.disabled) return false;
      if (b.offsetParent === null) return false;     // 不可见
      // 进度/章节地图上的「继续」不是过场按钮，点了会把你从进度页踢回冒险
      if (b.hasAttribute('data-go') || b.classList.contains('mp-go')) return false;
      try { if (b.closest('.mp-act,.mp-list,.mp-wrap,#map,.map-panel')) return false; } catch (e) {}
      const r = b.getBoundingClientRect();
      return r.width > 40 && r.height > 16;          // 排除隐藏/占位
    });
    if (!btn) return;
    contLastAt = now;
    try { btn.click(); contClicks++; window.__pcsCont = contClicks; } catch (e) {}
  }

  function autoContinue() {
    autoContinueOnce();
    setInterval(autoContinueOnce, 1000);
  }

  // ---------- 进不去游戏就自动重载（网络问题） ----------
  let navReloads = 0;
  const LOAD_AT = Date.now();

  function gameLoaded() {
    // 已经进入游戏：主界面/侧栏/队伍栏任意一个存在
    if (document.querySelector('#topbar, #side, #team-rail')) return true;
    // 标题画面也算“加载成功”（等自动继续去点）
    const btns = [...document.querySelectorAll('button')];
    return btns.some(b => {
      const x = (b.textContent || '').trim();
      return (x === '继续' || x === 'Continuer') && b.offsetParent !== null;
    });
  }

  // 游戏自带的「重试」按钮（加载失败时出现）
  function retryButton() {
    const btns = [...document.querySelectorAll('button')];
    return btns.find(b => {
      const x = (b.textContent || '').trim();
      if (x !== '重试' && x !== 'Réessayer') return false;
      return b.offsetParent !== null && !b.disabled;
    });
  }

  let lastRetryAt = 0;
  let navRetries = 0;

  function navWatchdog() {
    // 后台标签/页面还在加载时不做判断，避免误判成“进不去游戏”
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    if (gameLoaded()) {
      try { sessionStorage.removeItem('pcs-nav-tries'); sessionStorage.removeItem('pcs-nav-at'); } catch (e) {}
      return;
    }
    const rb = retryButton();
    // 1) 游戏自己报了「加载失败」：点它的重试按钮（10 秒最多一次）
    if (rb) {
      if (Date.now() - lastRetryAt > 10000) {
        lastRetryAt = Date.now();
        try { rb.click(); navRetries++; window.__pcsRetries = navRetries; } catch (e) {}
      }
      return;
    }
    // 2) 页面都没加载完就再等等
    if (document.readyState !== 'complete') return;

    let tries = 0, lastAt = 0;
    try {
      tries = parseInt(sessionStorage.getItem('pcs-nav-tries') || '0', 10) || 0;
      lastAt = parseInt(sessionStorage.getItem('pcs-nav-at') || '0', 10) || 0;
    } catch (e) {}
    // 3) 兜底整页重载：首次 90 秒，之后指数退避，最多 10 分钟一次
    const wait = Math.min(600000, 90000 * Math.pow(2, tries));
    const since = Date.now() - Math.max(LOAD_AT, lastAt);
    if (since < wait) return;
    try {
      sessionStorage.setItem('pcs-nav-tries', String(tries + 1));
      sessionStorage.setItem('pcs-nav-at', String(Date.now()));
      localStorage.setItem('pcs-nav-reloads', String((parseInt(localStorage.getItem('pcs-nav-reloads') || '0', 10) || 0) + 1));
    } catch (e) {}
    navReloads++;
    try { location.reload(); } catch (e) {}
  }

  setInterval(navWatchdog, 5000);

  // ---------- 样式 ----------
  const style = document.createElement('style');
  style.textContent = `
  #pcs-btn{position:fixed;right:14px;bottom:96px;z-index:2147483000;padding:8px 14px;border-radius:20px;
    background:#1f3a5f;color:#fff;border:1px solid #3d6fa8;font:600 13px/1 system-ui,"Microsoft YaHei",sans-serif;
    cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45)}
  #pcs-btn:hover{background:#2a4f7d}
  #pcs-panel{position:fixed;right:14px;bottom:140px;width:308px;max-height:70vh;overflow:auto;z-index:2147483001;
    background:rgba(16,20,27,.97);color:#e8edf4;border:1px solid #2d3d52;border-radius:10px;
    box-shadow:0 10px 30px rgba(0,0,0,.6);font:12px/1.45 system-ui,"Microsoft YaHei",sans-serif;display:none}
  #pcs-panel.open{display:block}
  .pcs-h{display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-bottom:1px solid #253242}
  .pcs-h b{font-size:12.5px;letter-spacing:.5px;color:#9fd0ff}
  .pcs-x{cursor:pointer;color:#8fa3bd;font-size:12px}
  .pcs-top{display:flex;flex-wrap:wrap;gap:5px;align-items:baseline;padding:7px 10px 0}
  .pcs-ch{font-weight:700;color:#cfe3ff}
  .pcs-sub{color:#7f93ad;font-size:11px}
  .pcs-nums{display:flex;align-items:baseline;gap:5px;padding:5px 10px 2px}
  .pcs-num{font:700 19px/1.1 system-ui;font-variant-numeric:tabular-nums}
  .pcs-lab{color:#8aa0ba;font-size:10.5px;margin-right:8px}
  .pcs-team{display:flex;flex-wrap:wrap;gap:4px;padding:4px 10px 6px}
  .pcs-chip{background:#1b2a3c;border:1px solid #2c405a;border-radius:4px;padding:1px 5px;font-size:11px;white-space:nowrap}
  .pcs-chip i{font-style:normal;color:#7cd0ff;margin-left:2px;font-size:10px;vertical-align:1px}
  .pcs-chip.pcs-ban{border-color:#4a6b40}
  .pcs-swap{padding:0 10px 7px;font-size:11px;color:#ffc857}
  .pcs-bar{display:flex;gap:6px;padding:0 10px 9px}
  .pcs-apply{flex:1;background:#1f5a3a;color:#d9ffe6;border:1px solid #2f7d52;border-radius:6px;padding:6px;
    cursor:pointer;font:600 12px system-ui}
  .pcs-ask{background:#7a2b2b;border-color:#a33;color:#ffe0e0}
  .pcs-mini{background:#26374d;color:#cfe0f5;border:1px solid #3b5170;border-radius:6px;padding:6px 10px;
    cursor:pointer;font:12px system-ui}
  .pcs-sec{padding:6px 10px;border-top:1px solid #202b3a}
  .pcs-t{font-size:10.5px;color:#7f93ad;letter-spacing:.4px;margin-bottom:3px}
  .pcs-row{display:flex;gap:6px;font-size:11.5px;padding:2px 0;border-bottom:1px dashed #1c2532}
  .pcs-row:last-child{border-bottom:0}
  .pcs-pick{color:#7cd0ff;min-width:10px}
  .pcs-l{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pcs-m{color:#9fb2c9;white-space:nowrap;font-variant-numeric:tabular-nums}
  .pcs-ban{color:#8fd48a}
  .pcs-good{color:#66d98b}.pcs-bad{color:#ff7b7b}.pcs-warn{color:#ffc857}
  .pcs-note{color:#8aa0ba;font-size:11px}
  `;
  document.head.appendChild(style);

  // 若页面上已有旧实例（例如篡改猴里存着的旧版），先清掉，保证只留本版
  function killOld() {
    document.querySelectorAll('#pcs-btn,#pcs-panel').forEach(n => {
      if (n.dataset.pcsV !== '5.15.0') n.remove();
    });
  }
  killOld();
  setInterval(killOld, 2000);
  const btn = el('button', '', '换阵');
  btn.id = 'pcs-btn';
  btn.dataset.pcsV = '5.15.0';
  const panel = el('div', '');
  panel.id = 'pcs-panel';
  panel.dataset.pcsV = '5.15.0';
  document.body.appendChild(btn);
  document.body.appendChild(panel);


  let detailOpen = false;

  // 渲染兜底：任何异常都把面板展开 + 写明原因，避免「点了没反应」
  function safeRender() {
    try { render(); } catch (e) {
      window.__pcsErr = String(e && e.message || e);
      try {
        panel.textContent = '';
        const h = el('div', 'pcs-h');
        h.appendChild(el('b', '', '换阵'));
        panel.appendChild(h);
        panel.appendChild(el('div', 'pcs-sec pcs-bad', '面板出错：' + (e && e.message || e)));
      } catch (e2) {}
    }
  }

  function render() {
    const save = readSave();
    panel.textContent = '';
    const head = el('div', 'pcs-h');
    head.appendChild(el('b', '', '换阵 v' + VERSION));
    const x = el('span', 'pcs-x', '✕');
    x.onclick = () => panel.classList.remove('open');
    head.appendChild(x);
    panel.appendChild(head);

    if (!save) { panel.appendChild(el('div', 'pcs-sec pcs-note', '读不到存档')); return; }

    const adv = save.adv || {};
    const chIdx = (adv.chapter ?? 0) + 1;
    const ch = chapters[chIdx] || {};
    try { sampleRoute(save, chIdx); } catch (e) {}
    const fights = fightsFor(save, chIdx);
    const mons = new Map((save.mons || []).map(m => [m.uid, m]));

    const top = el('div', 'pcs-top');
    const legendFight = fights[0] && fights[0].legend ? fights[0] : null;
    top.appendChild(el('span', 'pcs-ch', legendFight ? legendFight.name : (chLabel(chIdx) + (ch.cn ? ' · ' + ch.cn : ''))));
    if (legendFight) {
      const hp = legendFight.foes[0] && legendFight.foes[0].hpMult;
      top.appendChild(el('span', 'pcs-sub', (legendFight.foes[0] ? tcn(legendFight.foes[0].sp[1][0]) : '') + (hp ? ' HP×' + hp : '')));
      const eSt = (((save.adv || {}).battle || {}).enemies || [])[0] || {};
      if (eSt.status) {
        const stCn = { poison: '中毒', burn: '灼伤', paralysis: '麻痹', sleep: '睡眠', freeze: '冰冻', confusion: '混乱' };
        top.appendChild(el('span', 'pcs-sub pcs-good', '已' + (stCn[eSt.status] || eSt.status)));
      }
    } else {
      if (ch.b) top.appendChild(el('span', 'pcs-sub', ch.b[0] + ' ' + tcn(ch.b[1])));
      if (ch.cap) top.appendChild(el('span', 'pcs-sub', 'Lv≤' + ch.cap));
    }
    panel.appendChild(top);

    if (!fights.length) { panel.appendChild(el('div', 'pcs-sec pcs-note', '路线关，无固定对手')); return; }

    const rec = getRec(save, fights, chIdx);
    const picked = rec.picked || [];
    const wr = winRate(picked.map(p => ({ id: p.m.id, level: p.m.level, ban: p.m.ban })), fights[0], save);
    const sv = typeof rec.survival === 'number' ? rec.survival : 0;
    const nd = typeof rec.need === 'number' ? rec.need : 1;
    // 满血续航（用来判断这套阵容行不行）与「按当前血量」的续航（用来判断现在能不能硬走）
    let svFull = sv, svNow = sv;
    if (!legendFight && picked.length) {
      const team = picked.map(p => ({ id: p.m.id, level: p.m.level, ban: p.m.ban, hpNow: p.m.hp }));
      try { svNow = survivalOf(team, chIdx, nd + 2).fought; } catch (e) {}
      try { svFull = survivalOf(picked.map(p => ({ id: p.m.id, level: p.m.level, ban: p.m.ban })), chIdx, nd + 2).fought; } catch (e) {}
    }

    // 传说战：把实时赛跑数据先算好（面板顶部和详情共用，避免作用域错）
    let legendRace = null;
    if (legendFight) {
      const b0 = (save.adv && save.adv.battle) || {};
      const e0 = (b0.enemies || [])[0] || {};
      const f0 = legendFight.foes[0];
      const sumv = o => Object.keys(o || {}).reduce((x, k) => x + (o[k] || 0), 0);
      const fMax = maxHpOf(species[f0.id][3][0], f0.lv, 1, (e0.hpMult || 1));
      const left = (typeof e0.hp === 'number' && e0.hp > 0) ? e0.hp : fMax;
      const turns = Math.max(1, b0.turn || 1);
      const meter = b0.meter || {};
      const dps = (sumv(meter.dealt) + sumv(meter.dot)) / turns;   // dealt + 状态掉血
      const inc = sumv(meter.taken) / turns;
      const allies = (b0.allies || []).filter(Boolean)
        .map(u => (save.mons || []).filter(m => m.uid === u)[0]).filter(Boolean);
      const allyHp = allies.reduce((x, m) => x + (m.hp || 0), 0);
      const allyMax = allies.reduce((x, m) => x + maxHpOf(species[m.id][3][0], m.level, statMult(m), 1), 0);
      const needTurns = dps > 0 ? Math.ceil(left / dps) : 0;
      const canTurns = inc > 0 ? Math.floor(allyHp / inc) : 99;
      legendRace = {
        left: left, fMax: fMax, turns: turns, dps: dps, inc: inc, allyHp: allyHp, allyMax: allyMax,
        needTurns: needTurns, canTurns: canTurns, ok: needTurns > 0 && needTurns <= canTurns,
        rage: e0.rage || 0, rageMax: e0.rageMax || 8,
      };
    }

    const nums = el('div', 'pcs-nums');
    if (legendFight && legendRace) {
      nums.appendChild(el('b', 'pcs-num ' + (legendRace.ok ? 'pcs-good' : 'pcs-bad'), '~' + legendRace.needTurns));
      nums.appendChild(el('span', 'pcs-lab', '回合打完'));
      nums.appendChild(el('b', 'pcs-num ' + (legendRace.ok ? 'pcs-good' : 'pcs-bad'), '~' + legendRace.canTurns));
      nums.appendChild(el('span', 'pcs-lab', legendRace.ok ? '回合能撑' : '回合就团灭'));
    } else {
      nums.appendChild(el('b', 'pcs-num ' + (wr >= 60 ? 'pcs-good' : wr >= 30 ? 'pcs-warn' : 'pcs-bad'), wr + '%'));
      nums.appendChild(el('span', 'pcs-lab', '首领'));
      nums.appendChild(el('b', 'pcs-num ' + (svFull >= nd ? 'pcs-good' : 'pcs-bad'), svFull + '/' + nd));
      nums.appendChild(el('span', 'pcs-lab', svFull >= nd ? '续航(满血)' : '续航不足'));
    }
    panel.appendChild(nums);

    const team = el('div', 'pcs-team');
    for (const p of picked) {
      const chip = el('span', 'pcs-chip', nameOf(p.m.id));
      chip.appendChild(el('i', '', String(p.m.level)));
      let ban = [];
      try { ban = autoBanFor(p.m); } catch (e) {}
      if (ban.length) { chip.classList.add('pcs-ban'); chip.title = '换阵时自动禁用 ' + ban.length + ' 招：' + ban.join('、'); }
      team.appendChild(chip);
    }
    panel.appendChild(team);

    const cur = (save.team || []).map(u => mons.get(u)).filter(Boolean);
    const curIds = new Set(cur.map(m => m.id));
    const pickIds = new Set(picked.map(p => p.m.id));
    const outList = cur.filter(m => !pickIds.has(m.id));
    const inList = picked.filter(p => !curIds.has(p.m.id)).map(p => p.m);
    const changed = !!(outList.length || inList.length);
    if (changed) {
      panel.appendChild(el('div', 'pcs-swap', '换下 ' + outList.map(m => nameOf(m.id)).join('、') +
        ' → 换上 ' + inList.map(m => nameOf(m.id)).join('、')));
    }

    // 游戏的 learnAll 自带「同属性只保留威力递增」的精简，用不着我们写 ban
    panel.appendChild(el('div', 'pcs-note', '招式无需禁用：游戏同属性只保留威力递增的招，已被它自己精简掉了'));

    // 队伍血量：血量是带进下一场的，残血就是打不过的直接原因
    let hpNow = 0, hpMax = 0, koN = 0;
    for (const p of picked) {
      const mx = maxHpOf(species[p.m.id][3][0], p.m.level, statMult(p.m), 1);
      hpMax += mx;
      const cur = (typeof p.m.hp === 'number') ? p.m.hp : mx;
      hpNow += Math.max(0, Math.min(mx, cur));
      if (cur <= 0) koN++;
    }
    if (hpMax > 0) {
      const pct = Math.round(hpNow / hpMax * 100);
      // 只有「按现在的血撑不到回复点」才值得报警；这游戏没有主动回血，失败就是回满
      const short = !legendFight && typeof svNow === 'number' && svNow < nd;
      const txt = '队伍血量 ' + pct + '%（' + hpNow + '/' + hpMax + '）' +
        (koN ? ' · 已倒下 ' + koN + ' 只' : '') +
        (short ? ' · 只够撑 ' + svNow + ' 场 < 需 ' + nd + ' 场：建议主动失败一次，失败会全队回满并退回上一个回复点' : '');
      panel.appendChild(el('div', short ? 'pcs-swap pcs-bad' : 'pcs-note', txt));
    }

    const bar = el('div', 'pcs-bar');
    if (picked.length === 6 && changed) {
      const apply = el('button', 'pcs-apply', '应用并刷新');
      let armed = false;
      apply.onclick = () => {
        if (!armed) { armed = true; apply.textContent = '再点确认'; apply.classList.add('pcs-ask'); return; }
        applyTeam(picked.map(p => p.m.uid));
      };
      bar.appendChild(apply);
    }
    const dt = el('button', 'pcs-mini', detailOpen ? '收起' : '详情');
    dt.onclick = () => { detailOpen = !detailOpen; safeRender(); };
    bar.appendChild(dt);
    panel.appendChild(bar);

    if (!detailOpen) return;

    const s0 = el('div', 'pcs-sec');
    s0.appendChild(el('div', 'pcs-t', '自动换阵'));
    s0.appendChild(el('div', 'pcs-note', lastDecide));
    const tg = el('span', 'pcs-note', '开关：自动换阵' + (autoOn() ? ' 开' : ' 关') + '（点此切换）');
    tg.style.cssText = 'cursor:pointer;text-decoration:underline dotted;display:inline-block;margin-top:3px';
    tg.onclick = () => { localStorage.setItem(AUTO_KEY, autoOn() ? '0' : '1'); safeRender(); };
    s0.appendChild(tg);
    s0.appendChild(el('div', 'pcs-note', '当前：' + (save.team || []).map(u => { const m = mons.get(u); return m ? nameOf(m.id) + m.level : '?'; }).join(' ')));
    panel.appendChild(s0);

    const s1 = el('div', 'pcs-sec');
    s1.appendChild(el('div', 'pcs-t', '出战顺序 / 主攻招'));
    picked.forEach((p, i) => {
      const row = el('div', 'pcs-row');
      row.appendChild(el('span', 'pcs-pick', String(i + 1)));
      row.appendChild(el('span', 'pcs-l', nameOf(p.m.id) + ' ' + p.m.level));
      const mvAll = movesFor(p.m);
      const dmgBest = mvAll.filter(m => m[2] > 0).sort((a, b) => b[2] - a[2])[0];
      row.appendChild(el('span', 'pcs-m', dmgBest ? tcn(dmgBest[1]) + dmgBest[2] : '—'));
      let ban = [];
      try { ban = autoBanFor(p.m); } catch (e) {}
      if (ban.length) row.appendChild(el('span', 'pcs-m pcs-ban', '禁' + ban.length));
      s1.appendChild(row);
    });
    panel.appendChild(s1);

    const s2 = el('div', 'pcs-sec');
    s2.appendChild(el('div', 'pcs-note', (rec.keptCurrent ? '保持当前阵容（另外挑的没有明显更好）' : (rec.pinned ? (rec.pinNote || '方案锁定中') : '新方案（刚重算）')) +
      ' · 换章 / 锁定成员不在 / 新方案好 10% 以上 / 续航不达标 才换 · 可点「重新计算」强制'));
    if (RMIX[chIdx] && RMIX[chIdx].length) {
      const clsTxt = (RCLS[chIdx] || []).slice(0, 4)
        .map(x => x[0] + (x[2] && x[2].length ? '(' + x[2].join('/') + ')' : '') + '×' + x[1]).join(' ');
      const mixTxt = RMIX[chIdx].slice(0, 5).map(e => nameOf(e[0]) + ' ' + Math.round(e[1] * 100) + '%').join(' / ');
      s2.appendChild(el('div', 'pcs-note', '沿途模型：' + (RN[chIdx] || '?') + ' 场 · ' + (clsTxt || '无职业数据')));
      s2.appendChild(el('div', 'pcs-note', '最可能遇到：' + mixTxt));
    }
    if (legendFight && legendRace) {
      s2.appendChild(el('div', 'pcs-note',
        '实测：输出 ' + Math.round(legendRace.dps) + '/回合，承伤 ' + Math.round(legendRace.inc) +
        '/回合，第 ' + legendRace.turns + ' 回合，首领剩 ' + Math.round(legendRace.left) + '/' + legendRace.fMax));
      s2.appendChild(el('div', 'pcs-note pcs-warn',
        '怒气 ' + legendRace.rage + '/' + legendRace.rageMax + '：满格那回合 boss 打全体爆发，堆肉没用，要拼输出'));
      if (legendRace.allyMax > 0 && legendRace.allyHp < legendRace.allyMax * 0.6) {
        s2.appendChild(el('div', 'pcs-note pcs-bad',
          '队伍残血：' + legendRace.allyHp + ' / ' + legendRace.allyMax + '（' +
          Math.round(legendRace.allyHp / legendRace.allyMax * 100) + '%），血量是带进传说的；这游戏没有主动回血，可以先故意失败一次回满再来'));
      }
    if (rec.wantStatus) {
        const wn = rec.wantStatus === 'poison' ? '中毒（boss 特攻 −25%）' : '灼伤（boss 物攻 −25%）';
        const hasExact = picked.some(p => {
          const st = strikeStatus(p.m.id, p.m.level, p.m.ban);
          return st && st.status === rec.wantStatus;
        });
        const hasPara = picked.some(p => {
          const st = strikeStatus(p.m.id, p.m.level, p.m.ban);
          return st && st.status === 'paralysis';
        });
        s2.appendChild(el('div', 'pcs-note ' + (hasExact ? 'pcs-good' : 'pcs-warn'),
          '这场建议带一只会' + wn + '的招 ' +
          (hasExact ? '✅ 队里已有' : hasPara ? '⚠ 队里只有麻痹（能减速，但不如中毒实在）' : '⚠ 队里没有，去换个带毒/火系副效果的')));
      }
      s2.appendChild(el('div', 'pcs-note', '传说战：6 只同时上场，这里不自动换阵（避免刷新打断战斗）'));
    }
    if (!legendFight && wr < 60) s2.appendChild(el('div', 'pcs-note pcs-warn', '首领打不过：换个属性克制的队伍'));
    if (!legendFight) {
      s2.appendChild(el('div', 'pcs-note',
        '续航：满血 ' + svFull + ' 场 / 当前血量 ' + svNow + ' 场（本段需 ' + nd + ' 场）'));
      if (svNow < nd) {
        s2.appendChild(el('div', 'pcs-note pcs-bad',
          '按现在的血量撑不到回复点：没有主动回血，建议主动失败一次——失败会全队回满并退回上一个回复点，比带着残血硬走划算'));
      }
    }
    const re = el('button', 'pcs-mini', '重新计算');
    re.onclick = () => { try { localStorage.removeItem(PIN_KEY); } catch (e) {} safeRender(); };
    s2.appendChild(re);
    panel.appendChild(s2);
  }

  btn.onclick = () => { try {
    if (panel.classList.contains('open')) { panel.classList.remove('open'); return; }
    // 扩展重新加载/被旧实例摘掉时，把节点挂回去，否则点了看起来没反应
    try {
      if (!document.body.contains(btn)) document.body.appendChild(btn);
      if (!document.body.contains(panel)) document.body.appendChild(panel);
    } catch (e) {}
    panel.classList.add('open');          // 先展开，后面算错也至少能看到东西
    try { autoTick(true); } catch (e) {}
    safeRender();
    } catch (e) { window.__pcsErr = String(e && e.message || e); } 
  };
  // 启动自检：静默跑一遍 render（不展开面板），任何渲染异常都会记录并回传
  setTimeout(function () {
    try {
      window.__pcsSelfTest = true;
      if (!panel.classList.contains('open')) { safeRender(); window.__pcsPanelOk = true; panel.classList.remove('open'); }
      else { window.__pcsPanelOk = true; }
    } catch (e) { window.__pcsErr = String(e && e.message || e); }
  }, 2500);

  // 调试：带 #pcsdebug 打开页面时自动展开面板
  if (location.hash.indexOf('pcsdebug') >= 0) {
    setTimeout(function () { try { btn.click(); } catch (e) {} }, 1500);
  }

  const VERSION = '5.15.0';
  // 痕迹：记录刷新前最后执行的动作，用于判断是谁触发了刷新
  function pcsTrace(msg) { try { localStorage.setItem('pcs-trace', msg + '@' + Date.now()); } catch (e) {} }
  try { if (!window.__pcsPageId) window.__pcsPageId = Math.random().toString(36).slice(2, 8); localStorage.setItem('pcs-pageid', window.__pcsPageId); } catch (e) {}
  // 篡改猴里可能残留旧版脚本，关掉它的开关，避免两个实例互相覆盖
  try { localStorage.setItem('pcs-auto-apply', '0'); window.__pcsSilenced = true; } catch (e) {}
  pcsTrace('boot');

  // 页面加载计数：用于外部判断是否在反复刷新
  try { localStorage.setItem('pcs-loads', String((parseInt(localStorage.getItem('pcs-loads') || '0', 10) || 0) + 1)); } catch (e) {}


  // ---------- 存档外发（只发到本机 127.0.0.1，便于外部自动读取） ----------
  const PLAYER_TAG = (() => {
    try { const s = readSave(); return s && s.trainer ? (s.trainer.name || '') : ''; } catch (e) { return ''; }
  })();
  let pcsSyncLast = 0;
  function pcsSync(force) {
    if (localStorage.getItem('pcs-sync') === '0') return;
    const now = Date.now();
    if (!force && now - pcsSyncLast < 20000) return;
    pcsSyncLast = now;
    try {
      const raw = localStorage.getItem('gachamon-save-v1');
      if (!raw) return;
      fetch('http://127.0.0.1:8766/save', {
        method: 'POST', mode: 'no-cors', body: raw,
        headers: { 'Content-Type': 'text/plain' },
      }).catch(function () {});
    } catch (e) {}
  }
  pcsSync(true);
  setInterval(function () { pcsSync(false); }, 20000);
  function pcsDebug() {
    if (localStorage.getItem('pcs-sync') === '0') return;
    try {
      const sv = readSave();
      const adv = (sv && sv.adv) || {};
      const payload = {
        ver: VERSION,
        navRetries: (function () { try { return window.__pcsRetries || 0; } catch (e) { return 0; } })(),
        navReloads: (function () { try { return parseInt(localStorage.getItem('pcs-nav-reloads') || '0', 10) || 0; } catch (e) { return 0; } })(),
        cont: (function () { try { return window.__pcsCont || 0; } catch (e) { return 0; } })(),
        panelOk: (function () { try { return !!window.__pcsPanelOk; } catch (e) { return false; } })(),
        panelErr: (function () { try { return window.__pcsErr || null; } catch (e) { return null; } })(),
        legacyFlag: (function () { try { return localStorage.getItem('pcs-auto-apply'); } catch (e) { return null; } })(),
        auto2: (function () { try { return localStorage.getItem('pcs-auto2'); } catch (e) { return null; } })(),
        pageId: (function () { try { return window.__pcsPageId || null; } catch (e) { return null; } })(),
        swapLog: (function () { try { return JSON.parse(localStorage.getItem('pcs-swap-log') || '[]'); } catch (e) { return null; } })(),
        trace: (function () { try { return localStorage.getItem('pcs-trace'); } catch (e) { return null; } })(),
        loads: (function () { return parseInt(localStorage.getItem('pcs-loads') || '0', 10) || 0; })(),
        swaps: (function () { return parseInt(localStorage.getItem('pcs-swaps') || '0', 10) || 0; })(),
        stRaw: (function () { try { return localStorage.getItem(LAST_KEY) || null; } catch (e) { return null; } })(),
        at: Date.now(),
        ch: (adv.chapter != null) ? adv.chapter + 1 : null,
        chLabel: (adv.chapter != null) ? chLabel(adv.chapter + 1) : null,
        team: (sv && sv.team) || [],
        deaths: (adv.deaths || {})[adv.chapter] || 0,
        battle: adv.battle ? { kind: adv.battle.kind, trainer: adv.battle.trainer } : null,
        last: (function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) { return null; } })(),
        pin: (function () { try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch (e) { return null; } })(),
        routeN: (function () { try { const a = JSON.parse(localStorage.getItem('pcs-route') || '{}'); const k = Object.keys(a)[0]; return k ? a[k].length : 0; } catch (e) { return 0; } })(),
        lastSwapAt: (function () { try { return parseInt(localStorage.getItem(SWAP_AT_KEY) || '0', 10) || 0; } catch (e) { return 0; } })(),
        decide: lastDecide || '',
        want: (function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}').want || ''; } catch (e) { return ''; } })(),
        auto: (function () { try { return localStorage.getItem('pcs-auto2'); } catch (e) { return null; } })(),
      };
      fetch('http://127.0.0.1:8766/debug', { method: 'POST', mode: 'no-cors', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
    } catch (e) {}
  }
  pcsDebug();
  setInterval(pcsDebug, 20000);

  window.addEventListener('pagehide', function () { pcsSync(true); });
  setTimeout(autoContinue, 800);
  setTimeout(autoTick, 6000);
  setInterval(autoTick, 12000);
})();































