const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const oldBlock = "    const liveNow = liveFight(save, chIdx);\n    const fights = liveNow ? [liveNow] : buildFights(chIdx);";
const newBlock = "    const liveNow = liveFight(save, chIdx);\n" +
  "    const bossFights = liveNow ? [liveNow] : buildFights(chIdx);\n" +
  "    // 首领权重 1；沿途训练家权重 0.35，避免只盯 boss 导致路上折损\n" +
  "    const tf = trashFight(chIdx);\n" +
  "    const fights = tf ? bossFights.map(f => ({ ...f, w: 1 })).concat([tf]) : bossFights;";

let n = 0;
while (t.includes(oldBlock)) { t = t.replace(oldBlock, newBlock); n++; }
fs.writeFileSync(tp, t, 'utf8');
console.log('替换次数:', n);
