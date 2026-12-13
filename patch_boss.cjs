const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// ---------- 1. buildFights：按数据识别所有地区的联盟多连战 ----------
const oldHead = `  function buildFights(chIdx) {
    const isLeague = chIdx >= 9 && chIdx <= 14;
    const idxs = isLeague ? [10, 11, 12, 13, 14] : [chIdx];`;

const newHead = `  // 该章节所属的联盟多连战（四天王+冠军）；非联盟章返回 null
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
    const idxs = block || [chIdx];`;

if (!t.includes('function leagueBlock')) {
  t = t.replace(oldHead, newHead);
  console.log('buildFights: 联盟识别已改为按数据');
} else {
  console.log('buildFights: 已有 leagueBlock');
}

// ---------- 2. liveFight：只有打首领时才用实时敌人 ----------
const oldLive = `  function liveFight(save, chIdx) {
    const b = save && save.adv && save.adv.battle;
    const en = b && Array.isArray(b.enemies) ? b.enemies.filter(e => e && e.hp > 0 && species[e.id]) : [];
    if (!en.length) return null;
    const ch = chapters[chIdx] || {};`;

const newLive = `  function liveFight(save, chIdx) {
    const b = save && save.adv && save.adv.battle;
    const en = b && Array.isArray(b.enemies) ? b.enemies.filter(e => e && e.hp > 0 && species[e.id]) : [];
    if (!en.length) return null;
    // 只认首领战：小怪/普通训练家打不过说明等级不够，不该按它调阵容
    const bossNames = buildFights(chIdx).map(f => f.who).filter(Boolean);
    const trainer = b.trainer || '';
    const isBoss = b.league === true || b.kind === 'league' ||
      bossNames.some(n => n && (trainer === n || trainer.indexOf(n) >= 0));
    if (!isBoss) return null;
    const ch = chapters[chIdx] || {};`;

if (!t.includes('只认首领战')) {
  t = t.replace(oldLive, newLive);
  console.log('liveFight: 已加首领战过滤');
} else {
  console.log('liveFight: 已有过滤');
}

fs.writeFileSync(tp, t, 'utf8');
