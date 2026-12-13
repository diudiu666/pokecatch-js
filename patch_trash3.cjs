const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 1) 统一成一个 fightsFor，避免两处各写一遍
if (!t.includes('function fightsFor')) {
  const marker = '  // 正在打的那一场：优先用存档里的实时敌人';
  const fn = [
    '  // 首领 + 沿途训练家 的组合目标（首领权重 1，沿途 0.35）',
    '  function fightsFor(save, chIdx) {',
    '    const live = liveFight(save, chIdx);',
    '    const boss = live ? [live] : buildFights(chIdx);',
    '    const tf = trashFight(chIdx);',
    '    return tf ? boss.map(f => ({ ...f, w: 1 })).concat([tf]) : boss;',
    '  }',
    '',
    '',
  ].join('\n');
  if (t.includes(marker)) {
    t = t.replace(marker, fn + marker);
    console.log('已插入 fightsFor');
  } else {
    console.log('未找到插入点');
  }
}

// 2) 两处构造改为调用 fightsFor（兼容 CRLF）
const re = /const liveNow = liveFight\(save, chIdx\);\s*\r?\n\s*const fights = liveNow \? \[liveNow\] : buildFights\(chIdx\);/g;
const before = (t.match(re) || []).length;
t = t.replace(re, 'const liveNow = liveFight(save, chIdx);\n    const fights = fightsFor(save, chIdx);');
console.log('替换构造点:', before);

fs.writeFileSync(tp, t, 'utf8');
