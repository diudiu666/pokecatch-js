const fs = require('fs');

// 1) verify_save：章节下标修正
const vp = 'D:/workspaces/pokecatch/verify_save.mjs';
let v = fs.readFileSync(vp, 'utf8');
if (v.includes('const ch = SAVE.adv.chapter;')) {
  v = v.replace('const ch = SAVE.adv.chapter;', 'const ch = SAVE.adv.chapter + 1;   // 存档里是 0 基');
  fs.writeFileSync(vp, v, 'utf8');
  console.log('verify_save: 章节下标已修正 (+1)');
} else console.log('verify_save: 未匹配');

// 2) 模板：续航模拟改用池子里最强的几只
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const oldFoes = `      const foes = [];
      for (let k = 0; k < 3; k++) {
        const id = pool[(f * 3 + k) % pool.length];
        if (!id || !species[id]) continue;
        foes.push({ id, lv, hp: maxHpOf(species[id][3][0], lv, 1, 1) });
      }`;

const newFoes = `      // 用池子里最强的几只（按种族值总和降序），避免鲤鱼王这类打不死人的把续航算虚高
      const ranked = pool.slice().sort((a, b) => {
        const sa = species[a] ? species[a][3].reduce((x, y) => x + y, 0) : 0;
        const sb = species[b] ? species[b][3].reduce((x, y) => x + y, 0) : 0;
        return sb - sa;
      });
      const foes = [];
      for (let k = 0; k < 3; k++) {
        const id = ranked[(f + k) % ranked.length];
        if (!id || !species[id]) continue;
        foes.push({ id, lv, hp: maxHpOf(species[id][3][0], lv, 1, 1) });
      }`;

if (t.includes(oldFoes)) {
  t = t.replace(oldFoes, newFoes);
  console.log('模板: 续航对手改为最强池成员');
} else console.log('模板: 未匹配 foes 生成');

fs.writeFileSync(tp, t, 'utf8');
