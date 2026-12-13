const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (t.includes('沿途训练家（权重')) {
  console.log('已有面板显示');
  process.exit(0);
}

const anchor = `    if (fights.length > 1) {
      s1.appendChild(el('div', 'pcs-note', '连战首领：' + fights.map(f => f.who).join(' → ')));
    }`;

const add = `    if (fights.length > 1) {
      s1.appendChild(el('div', 'pcs-note', '连战首领：' + fights.filter(f => !f.trash).map(f => f.who).join(' → ')));
    }
    const tf0 = fights.filter(f => f.trash)[0];
    if (tf0) {
      s1.appendChild(el('div', 'pcs-note',
        '沿途训练家（权重 35%）：' + tf0.foes.map(f => nameOf(f.id) + f.lv).join(' / ')));
    }`;

if (t.includes(anchor)) {
  t = t.replace(anchor, add);
  fs.writeFileSync(tp, t, 'utf8');
  console.log('已加面板显示');
} else {
  console.log('锚点未匹配');
}
